import { DEFAULT_CODE, PHONE_EXAMPLE, phoneDigits, normalizePhone } from './phone.js';

/* ───────── Маски: чистят значение прямо при вводе ───────── */

export const cleanName = (v) =>
  String(v ?? '')
    .replace(/[^\p{L}\p{M}\s.'’-]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^\s+/, '')
    .slice(0, 60);

// «анна-мария» → «Анна-Мария» (только если всё набрано строчными)
export function tidyName(v) {
  const s = cleanName(v).trim();
  if (s !== s.toLowerCase()) return s;
  return s.replace(/(^|[\s-])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase());
}

export const cleanEmail = (v) => String(v ?? '').toLowerCase().replace(/\s+/g, '').slice(0, 120);

export const cleanAddress = (v) =>
  String(v ?? '')
    .replace(/[\u0000-\u001F]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^\s+/, '')
    .slice(0, 200);

export const cleanPromo = (v) =>
  String(v ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 20);

/* ───────── Проверки: возвращают текст ошибки или пустую строку ───────── */

export function validateName(v) {
  const s = String(v ?? '').trim();
  if (s.length < 2) return 'Укажите имя';
  if (!/^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]*$/u.test(s)) return 'Только буквы, пробел и дефис';
  return '';
}

export function validatePhone(v) {
  const d = phoneDigits(v);
  if (!d || d === DEFAULT_CODE) return 'Укажите телефон';
  return normalizePhone(v) ? '' : `Проверьте номер. Нужен код страны, например ${PHONE_EXAMPLE}`;
}

const EMAIL_RE = /^[^\s@.][^\s@]*@[^\s@.][^\s@]*\.[^\s@.]{2,}$/;

export function validateEmail(v) {
  const s = String(v ?? '').trim();
  if (!s) return '';
  if (s.length > 120 || s.includes('..') || !EMAIL_RE.test(s)) return 'Проверьте e-mail';
  return '';
}

export function validateAddress(v) {
  const s = String(v ?? '').trim();
  if (s.length < 5) return 'Укажите адрес доставки';
  if (!/\p{L}/u.test(s) || !/\d/.test(s)) return 'Укажите улицу и номер дома';
  return '';
}

/* ───────── Подсказка при опечатке в домене ───────── */

const TYPOS = {
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.co': 'gmail.com',
  'mail.ry': 'mail.ru',
  'mial.ru': 'mail.ru',
  'yandex.ry': 'yandex.ru',
  'yadex.ru': 'yandex.ru',
  'hotmial.com': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'icloud.con': 'icloud.com',
  'inbox.ly': 'inbox.lv',
  'inbox.lb': 'inbox.lv',
  'tvnet.ly': 'tvnet.lv',
};

export function emailSuggestion(v) {
  const s = String(v ?? '').trim();
  const i = s.lastIndexOf('@');
  if (i < 1) return '';
  const fix = TYPOS[s.slice(i + 1)];
  return fix ? `${s.slice(0, i + 1)}${fix}` : '';
}