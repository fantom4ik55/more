import { useNavigate } from 'react-router-dom';
import { scrollToHash } from '../lib/scroll.js';

// delay: пауза в мс перед переходом (чтобы успело закрыться меню)
export default function HashLink({ to, children, onClick, delay = 0, ...rest }) {
  const navigate = useNavigate();

  const go = () => {
    if (document.querySelector(to)) scrollToHash(to);
    else navigate('/', { state: { scrollTo: to } });
  };

  const handle = (e) => {
    e.preventDefault();
    onClick?.(e);
    if (delay > 0) setTimeout(go, delay);
    else go();
  };

  return (
    <a href={`/${to}`} onClick={handle} {...rest}>
      {children}
    </a>
  );
}