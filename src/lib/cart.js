import { gsap } from './gsap.js';
import { rub } from './currency.js';

const KIND = { plant: 'Растение', planter: 'Кашпо', care: 'Уход' };
export const kindLabel = (k) => KIND[k] || '';

export const fmtMoney = rub;

export const plural = (n, [a, b, c]) => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return a;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return b;
  return c;
};

// Приводит товар любого типа к единому виду для корзины
export function toCartItem(kind, p) {
  const base = {
    kind,
    key: `${kind}-${p.id}`,
    name: p.name,
    price: p.price,
    image: p.image || '',
    stock: typeof p.stock === 'number' ? p.stock : null,
    promo: Boolean(p.promoOk),
  };

  if (kind === 'plant') {
    return { ...base, sub: p.latin, art: 'plant', tone: p.tone, color: p.color, variant: p.variant };
  }
  if (kind === 'planter') {
    return { ...base, sub: `${p.material} · ${p.size}`, art: 'planter', tone: p.tone, color: p.color, variant: p.variant };
  }
  return { ...base, sub: `${p.note} · ${p.volume}`, art: 'bottle', tone: p.tone || '#E6ECE2', color: p.color || '#2E4638', variant: 0 };
}

// Точка «летит» от кнопки к иконке корзины
export function flyToCart(from) {
    // Берём значок корзины, который сейчас виден: в шапке или в нижнем меню приложения
  const target = [...document.querySelectorAll('[data-cart]')].find((el) => el.getClientRects().length > 0);
  if (!from || !target) return;

  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const dot = document.createElement('div');
  dot.className = 'fly-dot';
  document.body.appendChild(dot);

  gsap.set(dot, { x: a.left + a.width / 2, y: a.top + a.height / 2, xPercent: -50, yPercent: -50 });

  gsap
    .timeline({
      onComplete: () => {
        dot.remove();
        gsap.fromTo(target, { scale: 1 }, { scale: 1.25, duration: 0.18, yoyo: true, repeat: 1, ease: 'power2.out' });
      },
    })
    .to(dot, { x: b.left + b.width / 2, duration: 0.9, ease: 'power2.in' }, 0)
    .to(dot, { y: b.top + b.height / 2, duration: 0.9, ease: 'power1.out' }, 0)
    .to(dot, { scale: 0.4, duration: 0.9 }, 0);
}