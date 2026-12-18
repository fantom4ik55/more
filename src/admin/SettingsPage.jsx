import { useEffect, useState } from 'react';
import { api, ApiError } from './api.js';

const FIELDS = [
  { key: 'phone', label: 'Телефон', hint: 'Показывается в подвале сайта', max: 30, mode: 'tel' },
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

  const set = (k) => (e) => {
    setValues((v) => ({ ...v, [k]: e.target.value }));
    setOk(false);
    if (errors[k]) setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;

    const local = {};
    if (values.email.trim() && !/^\S+@\S+\.\S+$/.test(values.email.trim())) local.email = 'Проверьте e-mail';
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
              <input
                id={`s-${d.key}`}
                className="adm-input"
                inputMode={d.mode}
                maxLength={d.max}
                value={values[d.key] ?? ''}
                onChange={set(d.key)}
              />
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