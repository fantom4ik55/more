import { useEffect, useState } from 'react';
import { api, ApiError } from './api.js';
import { PAGE_SLUGS, PAGES, TOKENS } from '../data/pages.js';

export default function PagesPage({ onExpire }) {
  const [slug, setSlug] = useState(PAGE_SLUGS[0]);
  const [saved, setSaved] = useState(null); // { slug: текст } только для страниц с вашими правками
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');

  const fail = (e) => {
    if (e instanceof ApiError && e.status === 401) onExpire();
    else setError(e.message);
  };

  useEffect(() => {
    api
      .pages()
      .then((d) => {
        const m = {};
        Object.entries(d.pages || {}).forEach(([k, v]) => {
          m[k] = v.body;
        });
        setSaved(m);
      })
      .catch((e) => {
        fail(e);
        setLoadError(e.message);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = (s) => (saved && saved[s] != null ? saved[s] : PAGES[s].body);

  useEffect(() => {
    if (saved) setText(current(slug));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, saved]);

  const custom = Boolean(saved && saved[slug] != null);
  const dirty = Boolean(saved) && text.trim() !== current(slug).trim();

  const choose = (s) => {
    if (s === slug) return;
    if (dirty && !window.confirm('Есть несохранённые изменения. Перейти без сохранения?')) return;
    setNote('');
    setError('');
    setSlug(s);
  };

  const save = async () => {
    const body = text.trim();
    setBusy(true);
    setError('');
    setNote('');
    try {
      await api.pageSave(slug, body);
      setSaved((s) => {
        const n = { ...s };
        if (body) n[slug] = body;
        else delete n[slug];
        return n;
      });
      setNote(body ? 'Сохранено. Обновите страницу на сайте, чтобы увидеть изменения.' : 'Текст был пустым, возвращён исходный шаблон.');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    if (!window.confirm('Вернуть исходный шаблон? Ваши правки этой страницы будут удалены.')) return;
    setBusy(true);
    setError('');
    setNote('');
    try {
      await api.pageReset(slug);
      setSaved((s) => {
        const n = { ...s };
        delete n[slug];
        return n;
      });
      setNote('Возвращён исходный шаблон.');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <div className="adm-head">
        <div>
          <h1>Страницы</h1>
          <p className="adm-hint">Тексты страниц сайта. Реквизиты компании заполните на вкладке «Контакты».</p>
        </div>
      </div> 

      <div className="adm-subtabs">
        {PAGE_SLUGS.map((s) => (
          <button key={s} className={`adm-subtab ${s === slug ? 'is-on' : ''}`} onClick={() => choose(s)}>
            {PAGES[s].title}
          </button>
        ))}
      </div>

      {error && <div className="adm-alert" role="alert">{error}</div>}
      {!saved && !error && <p className="adm-hint">Загрузка…</p>}
      {!saved && loadError && <div className="adm-alert" role="alert">{loadError}</div>}
      {!saved && !loadError && <p className="adm-hint">Загрузка…</p>}  
      {saved && (
        <div className="adm-card">
          <div className="adm-badges">
            <span className={`adm-badge ${custom ? 'ok' : ''}`}>{custom ? 'Ваш текст' : 'Исходный шаблон'}</span>
            <a className="adm-link" href={`/${slug}`} target="_blank" rel="noreferrer">Открыть страницу на сайте</a>
          </div>

          <textarea
            className="adm-input adm-textarea"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setNote('');
            }}
            spellCheck
          />

          <p className="adm-hint">
            Заголовок: строка, начинающаяся с «## ». Список: строки, начинающиеся с «- ». Абзацы разделяйте пустой строкой.
            Подстановки из настроек: {TOKENS.map((t) => <code key={t}>{t} </code>)}. Строка, в которой значение не заполнено, на сайте скрывается.
          </p>

          {note && <div className="adm-ok">{note}</div>}

          <div className="adm-actionsrow">
            <button className="adm-btn" disabled={busy || !dirty} onClick={save}>{busy ? 'Сохраняем…' : 'Сохранить'}</button>
            {custom && (
              <button className="adm-btn adm-btn--ghost" disabled={busy} onClick={reset}>Вернуть исходный шаблон</button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}