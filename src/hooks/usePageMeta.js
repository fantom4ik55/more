import { useEffect } from 'react';

// Задаёт заголовок вкладки и описание страницы, а при уходе возвращает прежние
export default function usePageMeta(title, description) {
  useEffect(() => {
    const prevTitle = document.title;
    const meta = document.querySelector('meta[name="description"]');
    const prevDesc = meta ? meta.getAttribute('content') : null;

    if (title) document.title = title;
    if (description && meta) meta.setAttribute('content', description);

    return () => {
      document.title = prevTitle;
      if (meta && prevDesc !== null) meta.setAttribute('content', prevDesc);
    };
  }, [title, description]);
}