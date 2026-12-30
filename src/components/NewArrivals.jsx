import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import { useGSAP } from '../lib/gsap.js';
import { titleReveal, scrollFades } from '../lib/animations.js';
import { useCatalog } from '../context/CatalogContext.jsx';
import { normalizeCatalog } from '../lib/items.js';
import CatalogCard from './CatalogCard.jsx';
import Title from './Title.jsx';
import { ArrowIcon } from './Icons.jsx';

const LIMIT = 10; // сколько новинок показывать в блоке

// Блок «Новинки»: товары с галочкой «Новинка», самые свежие первыми. Нет новинок: блока нет
export default function NewArrivals() {
  const { products, planters, fertilizers } = useCatalog();
  const root = useRef(null);
  const [swiper, setSwiper] = useState(null);

  const list = useMemo(
    () =>
      normalizeCatalog({ products, planters, fertilizers })
        .filter((i) => i.raw.isNew)
        .sort((a, b) => (b.raw.newRank || 0) - (a.raw.newRank || 0)),
    [products, planters, fertilizers]
  );

  useGSAP(
    () => {
      if (!root.current) return;
      titleReveal(root.current);
      scrollFades(root.current);
    },
    { scope: root, dependencies: [list.length > 0] }
  );

  if (list.length === 0) return null;

  return (
    <section className="section new" id="new" ref={root}>
      <div className="container">
        <div className="section__head">
          <div>
            <span className="eyebrow js-fade">Только что поступили</span>
            <Title lines={['Новинки', { em: 'этой недели' }]} />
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
          {list.slice(0, LIMIT).map((it, i) => (
            <SwiperSlide key={it.key}>
              <CatalogCard item={it} index={i} />
            </SwiperSlide>
          ))}
        </Swiper>

        <div className="carousel__more">
          <Link to="/catalog?new=1" className="btn" data-magnetic>
            Все новинки <ArrowIcon />
          </Link>
        </div>
      </div>
    </section>
  );
}