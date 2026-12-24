export const FREE_FROM = 5000; // бесплатная доставка от этой суммы, ₽
export const DELIVERY_PRICE = 300; // стоимость доставки курьером, ₽
export const PROMOS = { GREEN10: 0.1 };

const r2 = (n) => Math.round(n * 100) / 100;

// delivery: 'courier' | 'pickup'
export function calcTotals(subtotal, promoCode, delivery = 'courier') {
  const rate = (promoCode && PROMOS[String(promoCode).toUpperCase()]) || 0;
  const discount = r2(subtotal * rate);
  const afterDiscount = r2(subtotal - discount);
  const shipping = delivery === 'pickup' || afterDiscount >= FREE_FROM ? 0 : DELIVERY_PRICE;

  return {
    subtotal: r2(subtotal),
    rate,
    discount,
    afterDiscount,
    delivery: shipping,
    total: r2(afterDiscount + shipping),
    left: Math.max(r2(FREE_FROM - afterDiscount), 0),
  };
}