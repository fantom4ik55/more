import { useLocation, useNavigate } from 'react-router-dom';
import { scrollToHash } from '../lib/scroll.js';

// Ссылка на раздел главной: на главной плавно скроллит, с других страниц переходит и скроллит
export default function HashLink({ to, children, onClick, ...rest }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const handle = (e) => {
    e.preventDefault();
    onClick?.(e);
    if (pathname === '/') scrollToHash(to);
    else navigate('/', { state: { scrollTo: to } });
  };

  return (
    <a href={`/${to}`} onClick={handle} {...rest}>
      {children}
    </a>
  );
}