import { useRef } from 'react';
import { gsap, useGSAP } from '../lib/gsap.js';
import { titleReveal, scrollFades } from '../lib/animations.js';
import { useCatalog } from '../context/CatalogContext.jsx';
import useAddToCart from '../hooks/useAddToCart.js';
import useFocusTarget from '../hooks/useFocusTarget.js';
import { pulse } from '../lib/focus.js';
import { Bottle } from './Art.jsx';
import Title from './Title.jsx';
import { ArrowIcon, PlusIcon } from './Icons.jsx';

export default function FertilizersSection() {
  const { fertilizers } = useCatalog();
  const root = useRef(null);
  const addToCart = useAddToCart();

  // Переход из поиска: подсвечиваем средство
  useFocusTarget('care', (t) => {
    pulse(root.current?.querySelector(`[data-fid="${t.id}"]`));
  });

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
            el.textContent = String(o.v);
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
          <a href="#" className="btn btn--light js-fade" data-magnetic>
            Все средства <ArrowIcon />
          </a>
        </div>

        <div className="fert__grid">
          {fertilizers.map((f) => {
                const chip = f.volume ? <span className="chip">{f.volume}</span> : null;
                const title = f.name ? f.name : 'Нет заголовка';
                const notes = f.note ? f.name : 'Нет описания'; 
                return (
                  <article className="fcard" key={f.id} data-fid={f.id}>
                    <div className="fcard__media" style={{ background: f.tone }}>
                      <Bottle color={f.color} />
                    </div>

                    <div className="fcard__body">
                      {chip}
                      <h3>{title}</h3>
                      <p>{notes}</p>

                      <div className="fcard__foot">
                        <strong className="fcard__price">
                          <span data-count={f.price}>{f.price}</span> ₽
                        </strong>
                        <button
                          className="round-add"
                          onClick={(e) => addToCart('care', f, e)}
                          aria-label={`Добавить в корзину: ${f.name}`}
                        >
                          <PlusIcon />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
        </div>
      </div>
    </section>
  );
}