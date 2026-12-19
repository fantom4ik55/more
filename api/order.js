import { products, planters, fertilizers } from '../src/data/products.js';
import { calcTotals, PROMOS } from '../src/lib/pricing.js'; 

const CATALOG = {
  plant: new Map(products.map((p) => [String(p.id), p])),
  planter: new Map(planters.map((p) => [String(p.id), p])),
  care: new Map(fertilizers.map((p) => [String(p.id), p])),
};
const KIND = { plant: 'Растение', planter: 'Кашпо', care: 'Уход' };

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const money = (n) => `${n.toFixed(2).replace('.', ',')} ₽`;

// Убирает управляющие символы и режет длину
const clean = (v, max, multiline = false) =>
  String(v ?? '')
    .replace(multiline ? /[\u0000-\u0009\u000B-\u001F]+/g : /[\u0000-\u001F]+/g, ' ')
    .trim()
    .slice(0, max);

const fail = (res, code, error) => res.status(code).json({ ok: false, error });

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return fail(res, 405, 'Метод не поддерживается');
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return fail(res, 400, 'Некорректные данные');
    }
  }
  if (!body || typeof body !== 'object') return fail(res, 400, 'Некорректные данные');

  // Ловушка для ботов: человек это поле не видит и не заполняет
  if (body.website) return res.status(200).json({ ok: true, number: '000000', total: 0, count: 0 });

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    console.error('TELEGRAM_BOT_TOKEN или TELEGRAM_CHAT_ID не заданы');
    return fail(res, 500, 'Сервер заказов ещё не настроен.');
  }

  // ── Проверка данных ──
  const name = clean(body.name, 80);
  const phone = clean(body.phone, 25);
  const email = clean(body.email, 120);
  const address = clean(body.address, 200);
  const comment = clean(body.comment, 500, true);
  const delivery = body.delivery === 'pickup' ? 'pickup' : 'courier';
  const digits = phone.replace(/\D/g, '');

  if (name.length < 2) return fail(res, 400, 'Укажите имя');
  if (digits.length < 7 || digits.length > 15 || !/^[+\d\s()\-]+$/.test(phone)) {
    return fail(res, 400, 'Проверьте номер телефона');
  }
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return fail(res, 400, 'Проверьте e-mail');
  if (delivery === 'courier' && address.length < 5) return fail(res, 400, 'Укажите адрес доставки');
  if (body.consent !== true) return fail(res, 400, 'Нужно согласие на обработку данных');

  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 30) {
    return fail(res, 400, 'Корзина пуста или слишком большая');
  }

  // ── Состав заказа считаем по каталогу, цены клиента игнорируем ──
  const rows = [];
  for (const it of body.items) {
    const key = String(it?.key ?? '');
    const dash = key.indexOf('-');
    const kind = key.slice(0, dash);
    const id = key.slice(dash + 1);
    const product = CATALOG[kind]?.get(id);
    const qty = Math.floor(Number(it?.qty));

    if (!product || !(qty >= 1 && qty <= 99)) return fail(res, 400, 'Один из товаров недоступен');
    rows.push({ kind, name: product.name, price: product.price, qty });
  }

  const subtotal = rows.reduce((s, r) => s + r.price * r.qty, 0);
  const promoCode = body.promo && PROMOS[String(body.promo).toUpperCase()] ? String(body.promo).toUpperCase() : null;
  const t = calcTotals(subtotal, promoCode, delivery);
  const count = rows.reduce((s, r) => s + r.qty, 0);
  const number = String(Math.floor(100000 + Math.random() * 900000));

  // ── Сообщение в Telegram ──
  const text = [
    `🌿 <b>Новый заказ №${number}</b>`,
    '',
    `<b>Имя:</b> ${esc(name)}`,
    `<b>Телефон:</b> ${esc(phone)}`,
    email ? `<b>E-mail:</b> ${esc(email)}` : null,
    `<b>Доставка:</b> ${delivery === 'courier' ? 'Курьер' : 'Самовывоз'}`,
    delivery === 'courier' ? `<b>Адрес:</b> ${esc(address)}` : null,
    `<b>Оплата:</b> при получении`,
    comment ? `<b>Комментарий:</b> ${esc(comment)}` : null,
    '',
    '<b>Состав заказа:</b>',
    ...rows.map(
      (r, i) =>
        `${i + 1}. ${esc(r.name)} (${KIND[r.kind]}) — ${r.qty} × ${r.price} ₽ = ${money(r.qty * r.price)}`
    ),
    '',
    `Товары: ${money(t.subtotal)}`,
    t.discount ? `Скидка ${promoCode}: −${money(t.discount)}` : null,
    `Доставка: ${t.delivery ? money(t.delivery) : 'бесплатно'}`,
    `<b>Итого к оплате: ${money(t.total)}</b>`,
  ]
    .filter((l) => l !== null)
    .join('\n');

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);

  try {
    const tg = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: ctrl.signal,
    });

    if (!tg.ok) {
      console.error('Telegram error:', tg.status, await tg.text());
      return fail(res, 502, 'Не удалось передать заказ магазину. Попробуйте ещё раз или позвоните нам.');
    }
  } catch (err) {
    console.error('Telegram request failed:', err);
    return fail(res, 502, 'Не удалось передать заказ магазину. Попробуйте ещё раз или позвоните нам.');
  } finally {
    clearTimeout(timer);
  }

  return res.status(200).json({ ok: true, number, total: t.total, count });
}