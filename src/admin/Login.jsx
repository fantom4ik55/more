import { useState } from 'react';
import { api } from './api.js';

export default function Login({ onLogin }) {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!login.trim() || !password) {
      setError('Введите логин и пароль');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const d = await api.login(login.trim(), password);
      onLogin(d.csrf);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="adm adm-center">
      <form className="adm-login" onSubmit={submit} noValidate>
        <div className="adm-logo">Море цветов<span>админка</span></div>

        <div className="adm-field">
          <label htmlFor="adm-login">Логин</label>
          <input
            id="adm-login"
            className="adm-input"
            autoComplete="username"
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            autoFocus
          />
        </div>

        <div className="adm-field">
          <label htmlFor="adm-pass">Пароль</label>
          <input
            id="adm-pass"
            type="password"
            className="adm-input"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        {error && <div className="adm-alert" role="alert">{error}</div>}

        <button className="adm-btn adm-btn--block" disabled={busy}>
          {busy ? 'Проверяем…' : 'Войти'}
        </button>
      </form>
    </div>
  );
}