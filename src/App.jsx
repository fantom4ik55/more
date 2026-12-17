import { useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ScrollTrigger } from './lib/gsap.js';
import { initScroll, getLenis } from './lib/scroll.js';
import Preloader from './components/Preloader.jsx'; 
import ScrollProgress from './components/ScrollProgress.jsx';
import ScrollManager from './components/ScrollManager.jsx';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import Home from './pages/Home.jsx';
import CartPage from './pages/CartPage.jsx';

const reduce =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function App() {
  const { pathname } = useLocation();
  const [loading, setLoading] = useState(!reduce);
  const [ready, setReady] = useState(reduce);

  // Плавный скролл
  useEffect(() => {
    if (reduce) return;
    return initScroll();
  }, []);

  // Пока идёт прелоадер, скролл заблокирован
  useEffect(() => {
    const lenis = getLenis();
    if (!lenis) return;
    if (ready) lenis.start();
    else lenis.stop();
  }, [ready]);

  // Пересчёт триггеров после загрузки шрифтов
  useEffect(() => {
    if (!ready) return;
    const refresh = () => ScrollTrigger.refresh();
    const t = setTimeout(refresh, 400);
    document.fonts?.ready.then(refresh);
    return () => clearTimeout(t);
  }, [ready]);

  return (
    <>
      {loading && <Preloader onReveal={() => setReady(true)} onDone={() => setLoading(false)} />} 
      <ScrollProgress />
      <ScrollManager />

      <Header ready={ready} />

      <Routes>
        <Route path="/" element={<Home ready={ready} />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <Footer key={pathname} />
    </>
  );
}