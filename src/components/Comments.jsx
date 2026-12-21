import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { accountApi } from '../lib/account.js';
import { useAccount } from '../context/AccountContext.jsx';
import { plural } from '../lib/cart.js';

const date = (s) => {
  const [y, m, d] = String(s).slice(0, 10).split('-');
  return `${d}.${m}.${y}`;
};

function Stars({ value }) {
  return (
    <span className="stars" role="img" aria-label={`Оценка ${value} из 5`}>
      {'★'.repeat(value)}
      <i>{'★'.repeat(5 - value)}</i>
    </span>
  );
}

export default function Comments({ kind, id }) {
  const { status } = useAccount();
  const { pathname } = useLocation();
  const [data, setData] = useState(null);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      accountApi
        .comments(kind, id)
        .then(setData)
        .catch(() => setData({ items: [], count: 0, rated: 0, avg: 0, posted: false })),
    [kind, id]
  );

  // Перезагружаем, когда меняется товар или человек входит и выходит
  useEffect(() => {
    load();
  }, [load, status]);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;

    const body = text.trim();
    const er = {};
    if (body.length < 3) er.body = 'Напишите хотя бы пару слов';
    else if (/https?:\/\/|www\.|t\.me\/|@[a-z0-9_]{4,}/i.test(body)) er.body = 'Ссылки и контакты в отзывах не разрешены';
    setErrors(er);
    setError('');
    if (Object.keys(er).length) return;

    setBusy(true);
    try {
      await accountApi.commentAdd({ kind, id, rating: rating || null, body });
      setText('');
      setRating(0);
      await load();
    } catch (err) {
      setErrors(err.fields || {});
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (c) => {
    if (!window.confirm('Удалить ваш отзыв?')) return;
    try {
      await accountApi.commentDelete(c.id);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (!data) return null;

  return (
    <div className="rev" id="reviews">
      <div className="rev__head">
        <h2>Отзывы{data.count > 0 ? ` · ${data.count}` : ''}</h2>
        {data.rated > 0 && (
          <div className="rev__avg">
            <Stars value={Math.round(data.avg)} />
            <b>{String(data.avg).replace('.', ',')}</b>
            <span>{data.rated} {plural(data.rated, ['оценка', 'оценки', 'оценок'])}</span>
          </div>
        )}
      </div>

      <div className="rev__layout">
        <div className="rev__list">
          {data.items.length === 0 && <p className="rev__empty">Пока нет отзывов. Будьте первым.</p>}

          {data.items.map((c) => (
            <article className="rev__item" key={c.id}>
              <div className="rev__meta">
                <strong>{c.author}</strong>
                <span>{date(c.created_at)}</span>
                {c.rating ? <Stars value={c.rating} /> : null}
              </div>
              <p>{c.body}</p>
              {c.mine && <button className="rev__del" onClick={() => remove(c)}>Удалить мой отзыв</button>}
            </article>
          ))}
        </div>

        <div className="rev__side">
          {status === 'user' && !data.posted && (
            <form className="rev__form" onSubmit={submit} noValidate>
              <h3>Ваш отзыв</h3>

              <div className="rstars" role="radiogroup" aria-label="Оценка">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    type="button"
                    key={n}
                    role="radio"
                    aria-checked={rating === n}
                    aria-label={`${n} из 5`}
                    className={n <= rating ? 'is-on' : ''}
                    onClick={() => setRating(rating === n ? 0 : n)}
                  >
                    ★
                  </button>
                ))}
              </div>

              <div className="field">
                <label htmlFor="rev-body">Текст</label>
                <textarea
                  id="rev-body"
                  maxLength={1000}
                  rows={5}
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    setErrors((er) => ({ ...er, body: undefined }));
                  }}
                  aria-invalid={!!errors.body}
                />
                {errors.body ? <span className="field__error">{errors.body}</span> : <span className="field__count">{text.length} / 1000</span>}
              </div>

              {error && <div className="form-error" role="alert">{error}</div>}
              <button className="btn" disabled={busy}>{busy ? 'Отправляем…' : 'Опубликовать'}</button>
            </form>
          )}

          {status === 'user' && data.posted && <p className="rev__note">Спасибо, вы уже оставили отзыв к этому товару.</p>}

          {status === 'guest' && (
            <div className="rev__login">
              <h3>Хотите оставить отзыв?</h3>
              <p>Войдите через Telegram: это бесплатно и занимает полминуты.</p>
              <Link className="btn" to={`/account/login?next=${encodeURIComponent(pathname)}`}>Войти</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}