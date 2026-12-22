import { Link } from 'react-router-dom';
import { BRAND } from '../lib/brand.js';
import usePageMeta from '../hooks/usePageMeta.js';
import { ArrowIcon } from '../components/Icons.jsx';

export default function NotFoundPage() {
  usePageMeta(`Страница не найдена · ${BRAND}`);

  return (
    <section className="pview">
      <div className="container pnf">
        <span className="eyebrow">Ошибка 404</span>
        <h1>Страница не найдена</h1>
        <p>Возможно, ссылка устарела или в адресе опечатка. Начните с каталога.</p>
        <Link className="btn" to="/catalog">Перейти в каталог <ArrowIcon /></Link>
      </div>
    </section>
  );
}