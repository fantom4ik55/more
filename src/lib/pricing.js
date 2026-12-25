// Доставка и итог заказа. Цены доставки меняйте здесь
export const FREE_FROM = 5000; // бесплатная доставка от этой суммы, ₽
export const DELIVERY_PRICE = 300; // стоимость доставки курьером, ₽

// Оставлено для совместимости: промокоды теперь хранятся в базе (админка, вкладка «Промокоды»)
export const PROMOS = {};

const r2 = (n) => Math.round(n * 100) / 100;

// promo: { code, type: 'percent' | 'fixed', value, min_total } или null
// eligible: сумма товаров, на которые промокод действует (по умолчанию вся сумма)
export function calcTotals(subtotal, promo, delivery = 'courier', eligible = subtotal) {
  const p = promo && typeof promo === 'object' ? promo : null;

  let discount = 0;
  if (p && eligible > 0 && subtotal >= Number(p.min_total || 0)) {
    discount =
      p.type === 'fixed'
        ? Math.min(Number(p.value), eligible)
        : (eligible * Math.min(Number(p.value), 100)) / 100;
  }
  discount = r2(Math.max(discount, 0));

  const afterDiscount = r2(subtotal - discount);
  const shipping = delivery === 'pickup' || afterDiscount >= FREE_FROM ? 0 : DELIVERY_PRICE;

  return {
    subtotal: r2(subtotal),
    discount,
    afterDiscount,
    delivery: shipping,
    total: r2(afterDiscount + shipping),
    left: Math.max(r2(FREE_FROM - afterDiscount), 0),
  };
}