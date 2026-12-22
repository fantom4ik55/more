import { useEffect, useState } from 'react';
import { api, ApiError } from './api.js';
import PhoneInput from '../components/PhoneInput.jsx';
import { cleanEmail, validateEmail, validatePhone } from '../lib/validate.js';

const FIELDS = [
  { key: 'company', label: 'Название компании или ИП', hint: 'Показывается в политике конфиденциальности', max: 120 },
  { key: 'reg_no', label: 'Регистрационный номер', hint: 'Если есть. Показывается в политике конфиденциальности', max: 60 },
  { key: 'phone', label: 'Телефон', hint: 'С кодом страны. Показывается в подвале сайта', max: 30 },
  { key: 'email', label: 'E-mail', hint: 'Адрес для связи с покупателями', max: 120, mode: 'email' },
  { key: 'address', label: 'Адрес магазина', max: 200 },
  { key: 'hours', label: 'Часы работы', hint: 'Например: Пн–Сб 10:00–19:00. Можно оставить пустым', max: 80 },
];

export default function SettingsPage({ onExpire }) {
  const [values, setValues] = useState(null);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [ok, setOk] = useState(false);
  const [saving, setSaving] = useState(false);

  const fail = (e) => {
    if (e instanceof ApiError && e.status === 401) onExpire();
    else {
      setErrors(e.fields || {});
      setError(e.message);
    }
  };

  useEffect(() => {
    api
      .getSettings()
      .then((d) => setValues(d.settings))
      .catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setField = (k, v) => {
    setValues((s) => ({ ...s, [k]: v }));
    setOk(false);
    if (errors[k]) setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;

    const local = {};
    const phone = (values.phone || '').trim();
    if (phone) {
      const m = validatePhone(phone);
      if (m) local.phone = m;
    }
    const mail = validateEmail(values.email);
    if (mail) local.email = mail;

    setErrors(local);
    setError('');
    if (Object.keys(local).length) return;

    setSaving(true);
    try {
      await api.saveSettings(values);
      setOk(true);
    } catch (err) {
      fail(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section>
      <div className="adm-head">
        <div>
          <h1>Контакты</h1>
          <p className="adm-hint">Показываются в подвале сайта. Пустое поле на сайте скрывается.</p>
        </div>
      </div>

      {!values && !error && <p className="adm-hint">Загрузка…</p>}

      {values && (
        <form className="adm-settings" onSubmit={submit} noValidate>
          {FIELDS.map((d) => (
            <div className="adm-field" key={d.key}>
              <label htmlFor={`s-${d.key}`}>{d.label}</label>

              {d.key === 'phone' ? (
                <PhoneInput
                  id="s-phone"
                  className="adm-input"
                  value={values.phone ?? ''}
                  onChange={(v) => setField('phone', v)}
                />
              ) : (
                <input
                  id={`s-${d.key}`}
                  className="adm-input"
                  inputMode={d.mode}
                  maxLength={d.max}
                  value={values[d.key] ?? ''}
                  onChange={(e) =>
                    setField(d.key, d.key === 'email' ? cleanEmail(e.target.value) : e.target.value)
                  }
                />
              )}

              {d.hint && !errors[d.key] && <span className="adm-hint">{d.hint}</span>}
              {errors[d.key] && <span className="adm-field__err">{errors[d.key]}</span>}
            </div>
          ))}

          {error && <div className="adm-alert" role="alert">{error}</div>}
          {ok && <div className="adm-ok">Сохранено. Обновите сайт, чтобы увидеть изменения.</div>}

          <div>
            <button className="adm-btn" disabled={saving}>{saving ? 'Сохраняем…' : 'Сохранить'}</button>
          </div>
        </form>
      )}
    </section>
  );
}