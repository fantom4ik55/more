// Страна по умолчанию. Чтобы поменять, измените оба значения (код и пример).
export const DEFAULT_CODE = '7';
export const PHONE_EXAMPLE = '+7999 999 99 99';

// len: сколько цифр должно быть после кода страны, groups: как делить номер пробелами.
// Правила дублируются в public/api/_lib.php (phone_rules), меняйте в обоих местах.
const RULES = {
  371: { len: [8, 8], groups: [2, 3, 3] },
  370: { len: [8, 8], groups: [3, 5] },
  372: { len: [7, 8], groups: [4, 4] },
  380: { len: [9, 9], groups: [2, 3, 2, 2] },
  375: { len: [9, 9], groups: [2, 3, 2, 2] },
  48: { len: [9, 9], groups: [3, 3, 3] },
  7: { len: [10, 10], groups: [3, 3, 2, 2] },
};

function detect(d) {
  for (const n of [3, 2, 1]) {
    const code = d.slice(0, n);
    if (code.length === n && RULES[code]) return { code, ...RULES[code] };
  }
  return null;
}

// Только цифры. Без «+»: 00… отбрасываем, 8… считаем российским 7…
export function phoneDigits(raw) {
  const s = String(raw ?? '');
  const plus = /^\s*\+/.test(s);
  let d = s.replace(/\D+/g, '');
  if (!plus) {
    if (d.startsWith('00')) d = d.slice(2);
    else if (d.startsWith('8')) d = `7${d.slice(1)}`;
  }
  return d.slice(0, 15);
}

// Маска при вводе: «+37120123456» → «+371 20 123 456»
export function formatPhone(raw) {
  const d = phoneDigits(raw);
  if (!d) return '';

  const c = detect(d);
  if (!c) {
    // Неизвестная страна: код из двух цифр, дальше группы по три
    const rest = d.slice(2).match(/.{1,3}/g) || [];
    return [`+${d.slice(0, 2)}`, ...rest].join(' ');
  }

  const national = d.slice(c.code.length, c.code.length + c.len[1]);
  const parts = [];
  let i = 0;
  for (const g of c.groups) {
    if (i >= national.length) break;
    parts.push(national.slice(i, i + g));
    i += g;
  }
  return [`+${c.code}`, ...parts].join(' ');
}

// Для вставки и автозаполнения: номер без кода страны получает код по умолчанию
export function smartFormat(raw) {
  if (/^\s*\+/.test(raw)) return formatPhone(raw);

  const d = phoneDigits(raw);
  if (!d) return '';

  const c = detect(d);
  if (c) {
    const n = d.length - c.code.length;
    if (n >= c.len[0] && n <= c.len[1]) return formatPhone(`+${d}`);
  }
  return formatPhone(`+${DEFAULT_CODE}${d}`);
}

// Полная проверка. Возвращает «+37120123456» или null (те же правила, что на сервере)
export function normalizePhone(raw) {
  const s = String(raw ?? '').trim();
  if (!s || s.length > 30 || !/^[+\d\s()\-.]+$/.test(s)) return null;

  const plus = s[0] === '+';
  let d = s.replace(/\D+/g, '');
  if (!plus && d.startsWith('00')) d = d.slice(2);
  else if (!plus && d.length === 11 && d[0] === '8') d = `7${d.slice(1)}`;
  if (!d || d.length > 15) return null;

  const c = detect(d);
  if (c) {
    const n = d.length - c.code.length;
    return n >= c.len[0] && n <= c.len[1] ? `+${d}` : null;
  }
  return d.length >= 9 ? `+${d}` : null;
}

// Позиция курсора после N-й цифры (нужна, чтобы курсор не прыгал при вводе)
export function caretAfterDigits(str, n) {
  if (n <= 0) return str.startsWith('+') ? 1 : 0;
  let seen = 0;
  for (let i = 0; i < str.length; i += 1) {
    if (/\d/.test(str[i])) {
      seen += 1;
      if (seen === n) return i + 1;
    }
  }
  return str.length;
}