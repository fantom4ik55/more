import { useEffect, useRef, useState } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, EffectFade } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/effect-fade';
import { gsap, useGSAP } from '../lib/gsap.js';
import { useCatalog } from '../context/CatalogContext.jsx';
import { Plant } from './Art.jsx';
import { ArrowIcon } from './Icons.jsx';
import SmartLink from './SmartLink.jsx';
import InstallButton from './InstallButton.jsx';

const pad = (n) => String(n).padStart(2, '0');

export default function HeroSlider({ ready, onClose }) {
  const { banners: heroSlides } = useCatalog();
  const root = useRef(null);
  const bar = useRef(null);
  const num = useRef(null);
  const [swiper, setSwiper] = useState(null);
  const [index, setIndex] = useState(0);

  const { contextSafe } = useGSAP({ scope: root });

  // Интро активного слайда
  const playSlide = contextSafe((slide) => {
    if (!slide) return;
    const q = gsap.utils.selector(slide);
    const leaves = q('.leaf');

    gsap.killTweensOf(leaves);

    const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });

    const eyebrow = q('.hero__eyebrow');
    if (eyebrow.length) {
      tl.fromTo(eyebrow, { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 1 }, 0.25);
    }

    const lines = q('.line__inner');
    if (lines.length) {
      tl.fromTo(
        lines,
        { yPercent: 115, rotate: 3, transformOrigin: '0% 100%' },
        { yPercent: 0, rotate: 0, transformOrigin: '0% 100%', duration: 1.5, stagger: 0.12 },
        0.3
      );
    }

    const fades = q('.hero__fade');
    if (fades.length) {
      tl.fromTo(fades, { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 1.2, stagger: 0.12 }, 0.8);
    }

    const art = q('.hero__art .art');
    if (art.length) {
      tl.fromTo(
        art,
        { yPercent: 14, scale: 0.94, opacity: 0 },
        { yPercent: 0, scale: 1, opacity: 0.92, duration: 2.2, ease: 'power3.out' },
        0
      );
    }

    const img = q('.hero__img');
    if (img.length) {
      tl.fromTo(img, { scale: 1.18 }, { scale: 1, duration: 2.6, ease: 'power2.out' }, 0);
    }

    if (leaves.length) {
      gsap.to(leaves, {
        rotation: (i) => (i % 2 ? 1 : -1) * gsap.utils.random(1.5, 3.5),
        svgOrigin: '0 0',
        duration: () => gsap.utils.random(2.2, 3.6),
        ease: 'sine.inOut',
        yoyo: true,
        repeat: -1,
        stagger: { each: 0.15, from: 'random' },
      });
    }
  });

  // Автопрокрутка стоит, пока идёт прелоадер
  useEffect(() => {
    if (swiper) swiper.autoplay?.stop();
  }, [swiper]);

  useEffect(() => {
    if (!swiper || !ready) return;
    playSlide(swiper.slides[swiper.activeIndex]);
    swiper.autoplay?.start();
  }, [swiper, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // Номер слайда «выезжает»
  useEffect(() => {
    if (!ready || !num.current) return;
    gsap.fromTo(num.current, { yPercent: 100, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.8, ease: 'expo.out' });
  }, [index, ready]);

  // Параллакс от скролла
  useGSAP(
    () => {
      const trigger = { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true };
      gsap.to(root.current.querySelector('.swiper'), { yPercent: 22, ease: 'none', scrollTrigger: trigger });
      gsap.to(root.current.querySelector('.hero__dim'), { opacity: 0.85, ease: 'none', scrollTrigger: trigger });
      gsap.to(root.current.querySelector('.hero__controls'), {
        opacity: 0,
        y: 40,
        ease: 'none',
        scrollTrigger: { trigger: root.current, start: 'top top', end: '35% top', scrub: true },
      });
    },
    { scope: root }
  );

  // Параллакс от мыши
  useEffect(() => {
    if (!ready) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const el = root.current;

    const onMove = (e) => {
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      gsap.to(el.querySelectorAll('.hero__art .art'), {
        x: nx * -50,
        y: ny * -30,
        duration: 1.4,
        ease: 'power3.out',
        overwrite: 'auto',
      });
    };

    el.addEventListener('mousemove', onMove);
    return () => el.removeEventListener('mousemove', onMove);
  }, [ready]);

  return (
    <section className="hero" ref={root}>
      <Swiper
        modules={[Autoplay, EffectFade]}
        effect="fade"
        fadeEffect={{ crossFade: true }}
        loop
        speed={1200}
        autoplay={{ delay: 6500, disableOnInteraction: false }}
        onSwiper={setSwiper}
        onSlideChange={(s) => setIndex(s.realIndex)}
        onSlideChangeTransitionStart={(s) => {
          if (ready) playSlide(s.slides[s.activeIndex]);
        }}
        onAutoplayTimeLeft={(s, time, progress) => {
          if (bar.current) bar.current.style.transform = `scaleX(${1 - progress})`;
        }}
      >
        {heroSlides.map((s) => (
          <SwiperSlide key={s.id}>
            <div className="hero__slide" style={{ background: s.bg }}>
              {s.image && <img className="hero__img" src={s.image} alt="" />}
              <div className="hero__shade" />

              {!s.image && (
                <div className="hero__art">
                  <Plant variant={s.variant} color={s.color} pot="#DDE5D6" />
                </div>
              )}

              <div className="container hero__content">
                <span className="eyebrow hero__eyebrow">{s.eyebrow}</span>
                <h1 className="hero__title">
                  <span className="line"><span className="line__inner">{s.title}</span></span>
                  <span className="line"><span className="line__inner is-em">{s.em}</span></span>
                </h1>
                <p className="hero__fade">{s.text}</p>
                <div className='hero__link'>
                  {s.button && (
                    <SmartLink href={s.href} className="btn btn--light hero__fade" data-magnetic>
                      {s.button}
                      <ArrowIcon />
                    </SmartLink> 
                  )}
                  <InstallButton className="btn hero__fade pulse" onDone={onClose} data-magnetic/> 
                </div>
              </div>
            </div>
          </SwiperSlide>
        ))}
      </Swiper>
       
      <div className="hero__dim"></div>

      <div className="hero__controls">
        <div className="container hero__controls-inner">
          <div className="hero__counter">
            <span className="hero__numwrap">
              <span className="hero__num" ref={num}>{pad(index + 1)}</span>
            </span>
            <i className="hero__track"><b className="hero__progress" ref={bar} /></i>
            <span>{pad(heroSlides.length)}</span>
            
          </div>
          <div className="hero__arrows">
            <button onClick={() => swiper?.slidePrev()} aria-label="Назад" data-magnetic><ArrowIcon dir="left" /></button>
            <button onClick={() => swiper?.slideNext()} aria-label="Вперёд" data-magnetic><ArrowIcon /></button>
          </div> 
        </div>
      </div>
    </section>
  );
}