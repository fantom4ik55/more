import { useEffect, useState } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { ScrollTrigger } from './lib/gsap.js';
import { initScroll, getLenis } from './lib/scroll.js';
import { useCatalog } from './context/CatalogContext.jsx';
import { AccountProvider } from './context/AccountContext.jsx';
import { FavProvider } from './context/FavContext.jsx';
import { ReserveProvider } from './context/ReserveContext.jsx';
import Preloader from './components/Preloader.jsx';
// import Cursor from './components/Cursor.jsx';
import ScrollProgress from './components/ScrollProgress.jsx';
import ScrollManager from './components/ScrollManager.jsx';
import SearchOverlay from './components/SearchOverlay.jsx';
import ReserveModal from './components/ReserveModal.jsx';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import Home from './pages/Home.jsx';
import CartPage from './pages/CartPage.jsx';
import InfoPage from './pages/InfoPage.jsx';
import CatalogPage from './pages/CatalogPage.jsx';
import ProductPage from './pages/ProductPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import AccountPage from './pages/AccountPage.jsx';
import { PAGE_SLUGS } from './data/pages.js';
import NotFoundPage from './pages/NotFoundPage.jsx';
import FairPage from './pages/FairPage.jsx';
import CookieBanner from './components/CookieBanner.jsx';
import TabBar from './components/TabBar.jsx';

const reduce =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function SiteApp() {
  const { pathname } = useLocation();
  const { loaded } = useCatalog();
  const [loading, setLoading] = useState(!reduce && pathname === '/');
  const [ready, setReady] = useState(reduce || pathname !== '/');
  const [searchOpen, setSearchOpen] = useState(false);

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

  // Пересчёт триггеров после загрузки шрифтов и данных
  useEffect(() => {
    if (!ready || !loaded) return;
    const refresh = () => ScrollTrigger.refresh();
    const t = setTimeout(refresh, 400);
    document.fonts?.ready.then(refresh);
    return () => clearTimeout(t);
  }, [ready, loaded]);

  // Быстрые клавиши поиска: «/» и Ctrl+K (работают при любой раскладке)
  useEffect(() => {
    if (!ready) return;

    const onKey = (e) => {
      const el = e.target;
      const tag = (el?.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || el?.isContentEditable;

      const slash = e.code === 'Slash' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey;
      const ctrlK = (e.ctrlKey || e.metaKey) && e.code === 'KeyK';

      if (slash || ctrlK) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ready]);

  return (
    <AccountProvider>
      <FavProvider>
        <ReserveProvider>
          {loading && <Preloader onReveal={() => setReady(true)} onDone={() => setLoading(false)} />}
          {/* <Cursor /> */}
          <ScrollProgress />
          <ScrollManager />

          <Header ready={ready} onSearch={() => setSearchOpen(true)} />
          <TabBar ready={ready} onSearch={() => setSearchOpen(true)} />
          <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
          <ReserveModal />
          <CookieBanner ready={ready} />
          <Routes>
            <Route path="/" element={loaded ? <Home ready={ready} /> : null} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/catalog" element={loaded ? <CatalogPage /> : null} />
            <Route path="/plant/:id" element={loaded ? <ProductPage kind="plant" /> : null} />
            <Route path="/planter/:id" element={loaded ? <ProductPage kind="planter" /> : null} />
            <Route path="/fertilizer/:id" element={loaded ? <ProductPage kind="care" /> : null} />
            <Route path="/account/login" element={<LoginPage />} />
            <Route path="/account" element={loaded ? <AccountPage /> : null} />
             <Route path="/fair" element={loaded ? <FairPage /> : null} />
            {PAGE_SLUGS.map((s) => (
              <Route key={s} path={`/${s}`} element={loaded ? <InfoPage key={s} slug={s} /> : null} />
            ))}
              <Route path="*" element={<NotFoundPage />} />
          </Routes>

          <Footer key={pathname} />
        </ReserveProvider>
      </FavProvider>
    </AccountProvider>
  );
}