// Валюта магазина. Чтобы поменять символ, измените его здесь и в PHP (поиск по проекту: ₽)
export const CURRENCY = '₽';

// 12500 → «12 500 ₽», 99.5 → «99,50 ₽»
export const rub = (n) => {
  const v = Number(n);
  if (!Number.isFinite(v)) return `0\u00A0${CURRENCY}`;
  const whole = Math.abs(v - Math.round(v)) < 0.005;
  return `${v.toLocaleString('ru-RU', {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  })}\u00A0${CURRENCY}`;
};