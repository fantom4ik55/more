import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useInstall } from '../lib/pwa.js';
import { CloseIcon } from './Icons.jsx';

// Кнопка «Установить приложение». Если установить уже нельзя или не на чем, ничего не рисует
export default function InstallButton({ className = '', children = 'Установить приложение', onDone }) {
  const { mode, install } = useInstall();
  const [help, setHelp] = useState(false);

  useEffect(() => {
    if (!help) return undefined;
    const onKey = (e) => e.key === 'Escape' && setHelp(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [help]);

  if (mode === 'none') return null;

  const click = async () => {
    if (mode === 'prompt') {
      await install();
      onDone?.();
    } else {
      setHelp(true);
    }
  };

  return (
    <>
      <button type="button" className={className} onClick={click}>{children}</button>

      {help &&
        createPortal(
          <div
            className="pwa-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Как установить приложение"
            onClick={(e) => e.target === e.currentTarget && setHelp(false)}
          >
            <div className="pwa-modal__box">
              <button className="pwa-modal__close" onClick={() => setHelp(false)} aria-label="Закрыть"><CloseIcon /></button>
              <h3>Установка на iPhone</h3>
              <ol>
                <li>Откройте наш сайт в браузере <b>Safari</b>.</li>
                <li>Нажмите кнопку <b>«Поделиться»</b> (квадрат со стрелкой вверх).</li>
                <li>Выберите <b>«На экран «Домой»»</b>.</li>
                <li>Нажмите <b>«Добавить»</b>. Значок появится на экране.</li>
              </ol>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}