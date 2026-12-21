import { useEffect, useState } from 'react';
import { useReserve } from '../context/ReserveContext.jsx';

const calc = (target) => Math.max(0, Math.ceil((target - Date.now()) / 1000));

export const fmtLeft = (s) =>
  `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

// Тикает сама раз в секунду, когда время выходит, сообщает об этом
export default function ReserveTimer({ k }) {
  const { until, expire } = useReserve();
  const target = until[k] || 0;
  const [left, setLeft] = useState(() => calc(target));

  useEffect(() => {
    if (!target) return undefined;

    const tick = () => {
      const l = calc(target);
      setLeft(l);
      if (l <= 0) expire(k);
    };
    tick();

    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [target, k, expire]);

  return <time className="rsv__time">{fmtLeft(left)}</time>;
}