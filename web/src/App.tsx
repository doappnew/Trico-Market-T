import { Route, Routes, useLocation } from 'react-router-dom';
import { useEffect, lazy, Suspense } from 'react';
import Layout, { RequireAuth } from './components/Layout';
import { Spinner } from './components/ui';
import Welcome from './pages/Welcome';
import { useApp } from './state/app';
import Home from './pages/Home';
import { LearnList, CourseDetail } from './pages/Learn';
import { ShopList, ProductDetail, Cart } from './pages/Shop';
import Checkout from './pages/Checkout';
import Marketing from './pages/Marketing';
import { ServicesList, ServiceDetail, QuoteForm } from './pages/Services';
import { Activities, QuoteDetail, OrderDetail } from './pages/Account';
import { Profile, Notifications } from './pages/Profile';
import { Privacy, Terms } from './pages/Legal';

const Admin = lazy(() => import('./admin/Admin'));

function ScrollTop() { const { pathname } = useLocation(); useEffect(() => { window.scrollTo(0, 0); }, [pathname]); return null; }

// Pages visibles sans connexion (exigées pour la validation de l'app par Pi)
const PUBLIC_PATHS = ['/confidentialite', '/conditions'];

export default function App() {
  const { user, ready } = useApp();
  const { pathname } = useLocation();
  if (!user && !PUBLIC_PATHS.includes(pathname)) return ready ? <Welcome /> : <div className="grid min-h-screen place-items-center bg-linen-100"><Spinner /></div>;
  return (
    <>
      <ScrollTop />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="learn" element={<LearnList />} />
          <Route path="learn/:ref" element={<CourseDetail />} />
          <Route path="shop" element={<ShopList />} />
          <Route path="shop/:ref" element={<ProductDetail />} />
          <Route path="cart" element={<Cart />} />
          <Route path="checkout" element={<RequireAuth><Checkout /></RequireAuth>} />
          <Route path="confidentialite" element={<Privacy />} />
          <Route path="conditions" element={<Terms />} />
          <Route path="marketing" element={<Marketing />} />
          <Route path="services" element={<ServicesList />} />
          <Route path="services/:ref" element={<ServiceDetail />} />
          <Route path="quote" element={<RequireAuth><QuoteForm /></RequireAuth>} />
          <Route path="activities" element={<RequireAuth><Activities /></RequireAuth>} />
          <Route path="quotes/:id" element={<RequireAuth><QuoteDetail /></RequireAuth>} />
          <Route path="orders/:id" element={<RequireAuth><OrderDetail /></RequireAuth>} />
          <Route path="profile" element={<RequireAuth><Profile /></RequireAuth>} />
          <Route path="notifications" element={<RequireAuth><Notifications /></RequireAuth>} />
          <Route path="admin/*" element={<RequireAuth><Suspense fallback={<Spinner />}><Admin /></Suspense></RequireAuth>} />
          <Route path="*" element={<div className="container-x py-20 text-center"><h1 className="font-display text-3xl">Page introuvable</h1></div>} />
        </Route>
      </Routes>
    </>
  );
}
