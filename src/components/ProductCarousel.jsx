import { useRef, useState } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import { gsap, useGSAP } from '../lib/gsap.js';
import { titleReveal, scrollFades } from '../lib/animations.js';
import { useCatalog } from '../context/CatalogContext.jsx';
import useFocusTarget from '../hooks/useFocusTarget.js';
import { pulse } from '../lib/focus.js';
import ProductCard from './ProductCard.jsx';
import Title from './Title.jsx';
import { Link } from 'react-router-dom';
import { ArrowIcon } from './Icons.jsx';

export default function ProductCarousel() {
  const CAROUSEL_LIMIT = 8; // сколько карточек в карусели, остальные в каталоге
  const { products } = useCatalog();
  const root = useRef(null);
  const [swiper, setSwiper] = useState(null);

  // Переход из поиска: листаем карусель до карточки и подсвечиваем её
  useFocusTarget('plant', (t) => {
    const i = products.findIndex((p) => p.id === t.id);
    if (i === -1) return;
    swiper?.slideTo(i, 400);
    setTimeout(() => pulse(root.current?.querySelector(`[data-pid="${t.id}"]`)), 450);
  });

  useGSAP(
    () => {
      titleReveal(root.current);
      scrollFades(root.current);

      const trigger = {
        trigger: root.current.querySelector('.product-swiper'),
        start: 'top 85%',
        once: true,
      };

      // Карточки: подъём + открытие «шторкой»
      gsap.from(root.current.querySelectorAll('.card'), {
        y: 90,
        opacity: 0,
        duration: 1.3,
        ease: 'expo.out',
        stagger: 0.1,
        scrollTrigger: trigger,
      });
      gsap.fromTo(
        root.current.querySelectorAll('.card__media'),
        { clipPath: 'inset(100% 0% 0% 0%)' },
        {
          clipPath: 'inset(0% 0% 0% 0%)',
          duration: 1.5,
          ease: 'expo.inOut',
          stagger: 0.1,
          scrollTrigger: trigger,
        }
      );
    },
    { scope: root }
  );

  return (
    <section className="section" id="plants" ref={root}>
      <div className="container">
        <div className="section__head">
          <div>
            <span className="eyebrow js-fade">Избранное</span>
            <Title lines={['Растения, которые', { em: 'меняют пространство' }]} />
          </div>
          <div className="nav-btns js-fade">
            <button onClick={() => swiper?.slidePrev()} aria-label="Назад" data-magnetic><ArrowIcon dir="left" /></button>
            <button onClick={() => swiper?.slideNext()} aria-label="Вперёд" data-magnetic><ArrowIcon /></button>
          </div>
        </div>

        <Swiper
          className="product-swiper"
          data-cursor="Тяни"
          onSwiper={setSwiper}
          grabCursor
          spaceBetween={24}
          slidesPerView={1.25}
          breakpoints={{
            560: { slidesPerView: 2.1 },
            900: { slidesPerView: 3.1 },
            1200: { slidesPerView: 4 },
          }}
        >
          {products.slice(0, CAROUSEL_LIMIT).map((p) => (
            <SwiperSlide key={p.id}>
              <ProductCard item={p} />
            </SwiperSlide>
          ))}
        </Swiper>
          <div className="carousel__more">
          <Link to="/catalog" className="btn" data-magnetic>
            Вся коллекция <ArrowIcon />
          </Link>
        </div>
      </div>
    </section>
  );
}