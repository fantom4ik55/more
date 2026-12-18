import { lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import SiteApp from './SiteApp.jsx';

const AdminApp = lazy(() => import('./admin/AdminApp.jsx'));

export default function App() {
  const { pathname } = useLocation();

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return (
      <Suspense fallback={null}>
        <AdminApp />
      </Suspense>
    );
  }

  return <SiteApp />;
}