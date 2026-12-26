import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { gsap, useGSAP } from '../lib/gsap.js';
import { titleReveal, scrollFades } from '../lib/animations.js';
import { useCatalog } from '../context/CatalogContext.jsx';
import { useReservedKey } from '../context/ReserveContext.jsx';
import useAddToCart from '../hooks/useAddToCart.js';
import { Bottle } from './Art.jsx';
import Title from './Title.jsx';
import FavButton from './FavButton.jsx';
import ReserveButton, { ReserveRibbon } from './ReserveButton.jsx';
import { StockRibbon, StockNote, isSoldOut } from './StockBadge.jsx';
import { ArrowIcon, PlusIcon } from './Icons.jsx';

const HOME_LIMIT = 6; // сколько карточек показывать на главной, остальные в каталоге
function FertCard({ f, onAdd }) {
  const key = `care-${f.id}`;
  const to = `/fertilizer/${f.id}`;
  const reserved = useReservedKey(key, f.reservable);
  const out = isSoldOut(f.stock);

  return (
    <article className={`fcard ${reserved ? 'is-reserved' : ''} ${out ? 'is-soldout' : ''}`}>
      <FavButton k={key} name={f.name} />
      <Link to={to} className="fcard__media" style={{ background: f.tone }} tabIndex={-1} aria-hidden="true">
        {f.image ? <img src={f.image} alt={f.name} /> : <Bottle color={f.color} />}
        <ReserveRibbon k={key} on={f.reservable} />
        <StockRibbon stock={f.stock} hide={reserved} />
      </Link>
      <span className="chip">{f.volume}</span>
      <div className="fcard__body">
        
        <h3><Link to={to}>{f.name}</Link></h3>
        <p>{f.note}</p>
        <StockNote stock={f.stock} />
        </div>
        <div className="fcard__foot">
          <strong className="fcard__price">
            <span data-count={f.price}>{Number(f.price).toLocaleString('ru-RU')}</span> ₽
          </strong>
          {f.reservable ? (
            <ReserveButton kind="care" item={f} />
          ) : (
            <button
              className="round-add"
              disabled={out}
              onClick={(e) => onAdd('care', f, e)}
              aria-label={out ? `Нет в наличии: ${f.name}` : `Добавить в корзину: ${f.name}`}
            >
              <PlusIcon />
            </button>
          )}
        </div>
     
    </article>
  );
}

export default function FertilizersSection() {
  const { fertilizers } = useCatalog();
  const root = useRef(null);
  const addToCart = useAddToCart();

  useGSAP(
    () => {
      titleReveal(root.current);
      scrollFades(root.current);

      const trigger = {
        trigger: root.current.querySelector('.fert__grid'),
        start: 'top 85%',
        once: true,
      };

      // Карточки поднимаются каскадом
      gsap.from(root.current.querySelectorAll('.fcard'), {
        y: 70,
        opacity: 0,
        duration: 1.3,
        ease: 'expo.out',
        stagger: 0.1,
        scrollTrigger: trigger,
      });

      // Цены считаются от нуля
      root.current.querySelectorAll('[data-count]').forEach((el) => {
        const end = Number(el.dataset.count);
        const o = { v: 0 };
        el.textContent = '0';
        gsap.to(o, {
          v: end,
          duration: 1.8,
          ease: 'power2.out',
          snap: { v: 1 },
          onUpdate: () => {
            el.textContent = o.v.toLocaleString('ru-RU');
          },
          scrollTrigger: trigger,
        });
      });
    },
    { scope: root }
  );

  return (
    <section className="section section--dark" id="fertilizers" ref={root}>
      <div className="container fert">
        <div className="fert__intro">
          <span className="eyebrow js-fade">Уход</span>
          <Title lines={['Питание, которое', { em: 'видно по листьям' }]} />
          <p className="js-fade">
            Профессиональные составы без резкого запаха. Безопасны для
            домашних животных и просты в дозировке.
          </p> 
        </div>

        <div className="fert__grid">
          {fertilizers.slice(0, HOME_LIMIT).map((f) => (
            <FertCard key={f.id} f={f} onAdd={addToCart} />
          ))}
        </div>
        <div className='fert__all'>
          <Link to="/catalog?type=care" className="btn btn--light js-fade" data-magnetic>
              Все средства <ArrowIcon />
            </Link>
        </div>
      </div>
    </section>
  );
}