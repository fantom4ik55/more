import { useEffect, useRef, useState } from 'react';
import { gsap, useGSAP } from '../lib/gsap.js';
import { useCatalog } from '../context/CatalogContext.jsx';
import { fetchPage } from '../lib/api.js';
import { PAGES } from '../data/pages.js';
import { FREE_FROM, DELIVERY_PRICE } from '../lib/pricing.js';
import { fillTokens, parseBlocks, inline } from '../lib/markup.jsx';
import { BRAND } from '../lib/brand.js';
import usePageMeta from '../hooks/usePageMeta.js';
import Title from '../components/Title.jsx';

export default function InfoPage({ slug }) {
  const def = PAGES[slug];
  const { settings } = useCatalog();
  const root = useRef(null);
  // undefined = грузится, null = своих правок нет, строка = текст из админки
  const [override, setOverride] = useState(undefined);

  usePageMeta(`${def.title} · ${BRAND}`, def.description);

  useEffect(() => {
    let alive = true;
    setOverride(undefined);
    fetchPage(slug).then((b) => {
      if (alive) setOverride(b);
    });
    return () => {
      alive = false;
    };
  }, [slug]);

  useGSAP(
    () => {
      gsap.from('.line__inner', {
        yPercent: 115,
        rotate: 3,
        transformOrigin: '0% 100%',
        duration: 1.3,
        ease: 'expo.out',
        stagger: 0.1,
      });
      gsap.from('.js-in', { y: 20, opacity: 0, duration: 1, ease: 'expo.out', delay: 0.2 });
    },
    { scope: root }
  );

  useGSAP(
    () => {
      if (override === undefined) return;
      gsap.from('.info__body > *', {
        y: 24,
        opacity: 0,
        duration: 0.9,
        ease: 'expo.out',
        stagger: 0.04,
        delay: 0.1,
        clearProps: 'all',
      });
    },
    { scope: root, dependencies: [override] }
  );

  const values = {
    company: settings.company || BRAND,
    regno: settings.reg_no,
    address: settings.address,
    hours: settings.hours,
    email: settings.email,
    phone: settings.phone,
    freeFrom: FREE_FROM.toLocaleString('ru-RU'),
    delivery: DELIVERY_PRICE.toLocaleString('ru-RU'),
  };
  const blocks = override === undefined ? [] : parseBlocks(fillTokens(override ?? def.body, values));

  return (
    <section className="infopage" ref={root}>
      <div className="container">
        <span className="eyebrow js-in">{BRAND}</span>
        <Title as="h1" className="info__title" lines={[def.title]} />

        {override !== undefined && (
          <div className="info__body">
            {blocks.map((b, i) => {
              if (b.type === 'h2') return <h2 key={i}>{b.text}</h2>;
              if (b.type === 'ul') {
                return (
                  <ul key={i}>
                    {b.items.map((t, j) => <li key={j}>{inline(t)}</li>)}
                  </ul>
                );
              }
              return (
                <p key={i}>
                  {b.lines.map((l, j) => (
                    <span key={j}>
                      {j > 0 && <br />}
                      {inline(l)}
                    </span>
                  ))}
                </p>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}