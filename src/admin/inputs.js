// Маски для полей админки

// Деньги: цифры, одна точка, не больше двух знаков после неё («38,5» превратится в «38.5»)
export function cleanMoney(v) {
  const s = String(v ?? '').replace(/[^\d.,]/g, '').replace(/,/g, '.');
  const dot = s.indexOf('.');
  let int = dot === -1 ? s : s.slice(0, dot);
  const frac = dot === -1 ? null : s.slice(dot + 1).replace(/\./g, '').slice(0, 2);

  int = int.replace(/^0+(?=\d)/, '').slice(0, 8);
  if (frac !== null && int === '') int = '0';
  return frac === null ? int : `${int}.${frac}`;
}

// Целое число (минус разрешён только в начале)
export function cleanInt(v) {
  return String(v ?? '')
    .replace(/[^\d-]/g, '')
    .replace(/(?!^)-/g, '')
    .slice(0, 7);
}

// Цвет: всегда «#» и до шести символов 0–9, A–F
export function cleanHex(v) {
  return `#${String(v ?? '').replace(/[^0-9a-fA-F]/g, '').slice(0, 6).toUpperCase()}`;
}

// Только цифры (для остатка на складе)
export const cleanDigits = (v) => String(v ?? '').replace(/\D/g, '').slice(0, 6);