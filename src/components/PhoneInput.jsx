import { DEFAULT_CODE, PHONE_EXAMPLE, formatPhone, smartFormat, caretAfterDigits } from '../lib/phone.js';

const TYPING = ['insertText', 'deleteContentBackward', 'deleteContentForward', 'deleteByCut', 'historyUndo', 'historyRedo'];

export default function PhoneInput({ value, onChange, onFocus, onBlur, ...rest }) {
  const handle = (e) => {
    const el = e.target;
    const raw = el.value;
    const hasPlus = /^\s*\+/.test(raw);
    const typed = TYPING.includes(e.nativeEvent?.inputType);

    // Вставка или автозаполнение без «+»: добавляем код страны по умолчанию
    const next = !hasPlus && !typed ? smartFormat(raw) : formatPhone(raw);

    const pos = el.selectionStart ?? raw.length;
    const digitsBefore = raw.slice(0, pos).replace(/\D/g, '').length;
    const caret = !hasPlus && !typed ? next.length : caretAfterDigits(next, digitsBefore);

    onChange(next);
    requestAnimationFrame(() => {
      if (document.activeElement === el) el.setSelectionRange(caret, caret);
    });
  };

  const focus = (e) => {
    if (!value) {
      const el = e.target;
      onChange(`+${DEFAULT_CODE}`);
      requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length));
    }
    onFocus?.(e);
  };

  const blur = (e) => {
    if (value === `+${DEFAULT_CODE}`) onChange('');
    onBlur?.(e);
  };

  return (
    <input
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      maxLength={24}
      placeholder={PHONE_EXAMPLE}
      {...rest}
      value={value}
      onChange={handle}
      onFocus={focus}
      onBlur={blur}
    />
  );
}