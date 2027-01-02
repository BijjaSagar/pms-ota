import { Suspense, lazy, useCallback, useEffect } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { Header, Footer } from './components/Layout.jsx';
import MobileNav from './components/MobileNav.jsx';
import { MonitoringTrackerBridge } from './components/analytics/MonitoringTrackerBridge.jsx';
import { PARTNER_PATH, partnerApi, travellerApi } from './lib/context/AuthProvider.jsx';
import { readAdminToken } from './lib/api/adminTokenSlot.js';
import { useLiveRefresh } from './lib/live/useLiveRefresh.js';
import { RequireAuth } from './components/auth/RequireAuth.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { RouteLoading } from './components/AppStatus.jsx';

// Route-level code splitting keeps Traveller, Partner Hub, and Super Admin bundles isolated:
// guests never download Partner Hub or Super Admin Monitoring code, and /admin/login never
// downloads the Monitoring Console views until after authentication.
const Home = lazy(() => import('./pages/Home.jsx'));
const HotelsPage = lazy(() => import('./pages/HotelsPage.jsx'));
const HotelDetailsPage = lazy(() => import('./pages/HotelDetailsPage.jsx'));
const HotelGalleryPage = lazy(() => import('./pages/HotelGalleryPage.jsx'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage.jsx'));
const PaymentPage = lazy(() => import('./pages/PaymentPage.jsx'));
const ConfirmationPage = lazy(() => import('./pages/ConfirmationPage.jsx'));
const MyTripsPage = lazy(() => import('./pages/MyTripsPage.jsx'));
const WishlistPage = lazy(() => import('./pages/WishlistPage.jsx'));
const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx'));
const MakeAPaymentPage = lazy(() => import('./pages/MakeAPaymentPage.jsx'));
const ListPropertyPage = lazy(() => import('./pages/ListPropertyPage.jsx'));
const PartnerPropertiesPage = lazy(() => import('./pages/PartnerPropertiesPage.jsx'));
const PartnerPropertyPage = lazy(() => import('./pages/PartnerPropertyPage.jsx'));
const PartnerNewPropertyPage = lazy(() => import('./pages/PartnerNewPropertyPage.jsx'));
const PartnerPaymentsPage = lazy(() => import('./pages/PartnerPaymentsPage.jsx'));
const PartnerMarginOffersPage = lazy(() => import('./pages/PartnerMarginOffersPage.jsx'));
const PartnerReportsPage = lazy(() => import('./pages/PartnerReportsPage.jsx'));
const PartnerActionCenterPage = lazy(() => import('./pages/PartnerActionCenterPage.jsx'));
const PartnerModuleSoonPage = lazy(() => import('./pages/PartnerModuleSoonPage.jsx'));
const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage.jsx'));
const AdminMonitoringPage = lazy(() => import('./pages/admin/AdminMonitoringPage.jsx'));
const SuperAdminLoginPage = lazy(() => import('./pages/super-admin/SuperAdminLoginPage.jsx'));
const RmDomain = lazy(() => import('./pages/rm/RmDomain.jsx'));
const RmLoginPage = lazy(() => import('./pages/rm/RmLoginPage.jsx'));
const RmHomePage = lazy(() => import('./pages/rm/RmHomePage.jsx'));
const RmPasswordPage = lazy(() => import('./pages/rm/RmPasswordPage.jsx'));
const RmPartnersPage = lazy(() => import('./pages/rm/RmPartnersPage.jsx'));
const RmPartnerPage = lazy(() => import('./pages/rm/RmPartnerPage.jsx'));
const RmPropertyPage = lazy(() => import('./pages/rm/RmPropertyPage.jsx'));
const RmAlertsPage = lazy(() => import('./pages/rm/RmAlertsPage.jsx'));
const RmTasksPage = lazy(() => import('./pages/rm/RmTasksPage.jsx'));
const RmNotesPage = lazy(() => import('./pages/rm/RmNotesPage.jsx'));
const RmOnboardingPage = lazy(() => import('./pages/rm/RmOnboardingPage.jsx'));
const RmReportsPage = lazy(() => import('./pages/rm/RmReportsPage.jsx'));
const RmApprovalsPage = lazy(() => import('./pages/rm/RmApprovalsPage.jsx'));
const RmChangeRequestsPage = lazy(() => import('./pages/rm/RmChangeRequestsPage.jsx'));
const RmActivityPage = lazy(() => import('./pages/rm/RmActivityPage.jsx'));
const PartnerInvitePage = lazy(() => import('./pages/PartnerInvitePage.jsx'));
const SuperAdminDashboardPage = lazy(() => import('./pages/super-admin/SuperAdminDashboardPage.jsx'));
const SuperAdminPropertyApprovalsPage = lazy(() => import('./pages/super-admin/PropertyApprovalsPage.jsx'));
const SuperAdminChangeRequestsPage = lazy(() => import('./pages/super-admin/ChangeRequestsPage.jsx'));
const SuperAdminRmsPage = lazy(() => import('./pages/super-admin/RelationshipManagersPage.jsx'));
const SuperAdminPartnersPage = lazy(() => import('./pages/super-admin/SuperAdminPartnersPage.jsx'));
const SuperAdminPartnerDetailsPage = lazy(() => import('./pages/super-admin/SuperAdminPartnerDetailsPage.jsx'));
const SuperAdminPropertiesPage = lazy(() => import('./pages/super-admin/SuperAdminPropertiesPage.jsx'));
const SuperAdminPropertyDetailsPage = lazy(() => import('./pages/super-admin/SuperAdminPropertyDetailsPage.jsx'));
const SuperAdminSecondApprovalsPage = lazy(() => import('./pages/super-admin/SuperAdminSecondApprovalsPage.jsx'));
const SuperAdminFirstSignInPage = lazy(() => import('./pages/super-admin/SuperAdminFirstSignInPage.jsx'));
const SuperAdminAccountPage = lazy(() => import('./pages/super-admin/SuperAdminAccountPage.jsx'));
const SuperAdminBookingsPage = lazy(() => import('./pages/super-admin/SuperAdminBookingsPage.jsx'));
const SuperAdminBookingDetailsPage = lazy(() => import('./pages/super-admin/SuperAdminBookingDetailsPage.jsx'));
const SuperAdminCommissionPage = lazy(() => import('./pages/super-admin/SuperAdminCommissionPage.jsx'));
const SuperAdminPromotionsPage = lazy(() => import('./pages/super-admin/SuperAdminPromotionsPage.jsx'));
const SuperAdminLoyaltyPage = lazy(() => import('./pages/super-admin/SuperAdminLoyaltyPage.jsx'));
const SuperAdminRegionalEventsPage = lazy(() => import('./pages/super-admin/SuperAdminRegionalEventsPage.jsx'));
const SuperAdminReviewsModerationPage = lazy(() => import('./pages/super-admin/SuperAdminReviewsModerationPage.jsx'));
const SuperAdminMastersPage = lazy(() => import('./pages/super-admin/SuperAdminMastersPage.jsx'));
const SuperAdminSiteContentPage = lazy(() => import('./pages/super-admin/SuperAdminSiteContentPage.jsx'));
const SuperAdminSettingsPage = lazy(() => import('./pages/super-admin/SuperAdminSettingsPage.jsx'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'));

const ADMIN_PATH = '/admin';
const SUPER_ADMIN_PATH = '/super-admin';
const isAdminPath = (pathname = '') => pathname === ADMIN_PATH || pathname.startsWith(`${ADMIN_PATH}/`);
const isSuperAdminPath = (pathname = '') => pathname === SUPER_ADMIN_PATH || pathname.startsWith(`${SUPER_ADMIN_PATH}/`);
// Relationship Manager console: its own sign-in system and pages (separate from the Super Admin portal).
const RM_PATH = '/rm';
const isRmPath = (pathname = '') => pathname === RM_PATH || pathname.startsWith(`${RM_PATH}/`);

// The admin auth provider + client load only when an /admin page is opened (own chunk).
const AdminDomain = lazy(() => import('./pages/admin/AdminDomain.jsx'));
const SuperAdminDomain = lazy(() => import('./pages/super-admin/SuperAdminDomain.jsx'));

// Booking and personal pages need an account; signed-out visitors see a sign-in card (no auto popup).
function Protected() {
  return (
    <RequireAuth>
      <Outlet />
    </RequireAuth>
  );
}

// Scroll to a #section when the link has one, otherwise to the top (from pms-ota).
// Query params that switch to a different screen on the same path (Partner Hub tabs:
// ?view=overview|bookings|rates-inventory…, and &section= inside Rates / Property Information).
// Other params (search filters, sort, dates) only refine the current screen and keep the scroll.
const SCREEN_PARAMS = ['view', 'section'];

function screenKeyOf(search) {
  const params = new URLSearchParams(search);
  return SCREEN_PARAMS.map((name) => params.get(name) ?? '').join('|');
}

function ScrollToTop() {
  const { pathname, search, hash, key } = useLocation();
  const screenKey = screenKeyOf(search);
  // New page or new tab/section: start at the top (unless the link points at a section).
  useEffect(() => {
    if (!hash) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname, screenKey, hash]);
  // Section links (/#offers): scroll every time they are clicked, even if the hash is unchanged.
  useEffect(() => {
    if (!hash) return;
    // getElementById, not querySelector: a hash like "#1" or "#a%20b" is not a valid CSS selector.
    let target = null;
    try {
      target = document.getElementById(decodeURIComponent(hash.slice(1)));
    } catch {
      target = null; // malformed %-escape
    }
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [hash, key]);
  return null;
}

// Home draws its own overlay navbar and footer (one-screen sections); every other page uses these.
function AppLayout() {
  const { pathname } = useLocation();
  const isHome = pathname === '/';
  // Partner Hub and Super Admin Console are standalone experiences with their own shells.
  const isPartner = pathname.startsWith(PARTNER_PATH);
  const isAdmin = isAdminPath(pathname);
  const isSuperAdmin = isSuperAdminPath(pathname);
  const isRm = isRmPath(pathname);
  const siteChrome = !isHome && !isPartner && !isAdmin && !isSuperAdmin && !isRm;
  // Live refresh on every signed-in Partner Hub / Super Admin page (not their sign-in pages).
  const liveArea = isPartner && pathname !== PARTNER_PATH ? 'partner'
    : isSuperAdmin && !pathname.startsWith(`${SUPER_ADMIN_PATH}/login`) ? 'super-admin' : null;
  const liveVersion = useLiveRefresh(liveArea);
  const resolveAccessToken = useCallback(() => {
    const path = typeof window !== 'undefined' ? window.location.pathname : pathname;
    if (isAdminPath(path) || isSuperAdminPath(path)) return readAdminToken();
    if (path === PARTNER_PATH || path.startsWith(`${PARTNER_PATH}/`)) return partnerApi.getToken();
    return travellerApi.getToken();
  }, [pathname]);
  return (
    <div className="page">
      <ScrollToTop />
      <MonitoringTrackerBridge tokenProvider={resolveAccessToken} />
      {siteChrome && <Header />}
      <main key={`${pathname}#${liveVersion}`} className="page-main">
        {/* One boundary per page: main is keyed by pathname, so a crash resets when the visitor moves on. */}
        <ErrorBoundary>
          <Suspense fallback={<RouteLoading />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      {siteChrome && <Footer />}
      {!isPartner && !isAdmin && !isSuperAdmin && !isRm && <MobileNav />}
    </div>
  );
}

// Old TriponX URLs keep working.
function LegacySearch() {
  const [params] = useSearchParams();
  const where = params.get('where');
  return <Navigate replace to={where ? `/hotels/hotel-listing?searchText=${encodeURIComponent(where)}` : '/hotels/hotel-listing'} />;
}
function LegacyHotels() {
  const { search } = useLocation();
  return <Navigate replace to={`/hotels/hotel-listing${search}`} />;
}
function LegacyHotelDetails() {
  const { slug } = useParams();
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  if (slug) params.set('hotelId', slug);
  return <Navigate replace to={`/hotels/hotel-details?${params.toString()}`} />;
}
function LegacyStay() {
  const { id } = useParams();
  return <Navigate replace to={`/hotels/hotel-details?hotelId=${encodeURIComponent(id ?? '')}`} />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Home />} />
        {/* Browsing is open to everyone — no sign-in prompt just for visiting */}
        <Route path="hotels" element={<LegacyHotels />} />
        <Route path="hotels/hotel-listing" element={<HotelsPage />} />
        <Route path="hotels/hotel-details" element={<HotelDetailsPage />} />
        <Route path="hotels/:slug" element={<LegacyHotelDetails />} />
        <Route path="hotels/:slug/photos" element={<HotelGalleryPage />} />
        <Route path="wishlist" element={<WishlistPage />} />
        <Route path="make-a-payment" element={<MakeAPaymentPage />} />
        {/* Booking + personal pages need an account (reached by clicking Reserve / account links) */}
        <Route element={<Protected />}>
          <Route path="hotels/hotel-review" element={<CheckoutPage />} />
          <Route path="checkout" element={<Navigate replace to="/hotels/hotel-review" />} />
          <Route path="payment" element={<PaymentPage />} />
          <Route path="payment/:reference" element={<PaymentPage />} />
          <Route path="confirmation/:bookingId" element={<ConfirmationPage />} />
          <Route path="trips" element={<MyTripsPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>
        {/* Partner Hub: public page with its own inline sign-in */}
        <Route path="list-property" element={<ListPropertyPage />} />
        {/* Partner Hub signed-in pages (PartnerShell checks sign-in and sends visitors back to /list-property) */}
        <Route path="list-property/properties" element={<PartnerPropertiesPage />} />
        <Route path="list-property/properties/:propertyId" element={<PartnerPropertyPage />} />
        <Route path="list-property/new" element={<PartnerNewPropertyPage />} />
        <Route path="list-property/payments" element={<PartnerPaymentsPage />} />
        <Route path="list-property/margin-offers" element={<PartnerMarginOffersPage />} />
        <Route path="list-property/reports" element={<PartnerReportsPage />} />
        <Route path="list-property/action-center" element={<PartnerActionCenterPage />} />
        {/* RM05: the owner opens the e-mailed invitation and sets a password */}
        <Route path="list-property/invite/:token" element={<PartnerInvitePage />} />
        {/* Modules not built yet show "Coming soon" */}
        <Route path="list-property/module/:moduleId" element={<PartnerModuleSoonPage />} />
        <Route path="list-property/dashboard" element={<Navigate replace to="/list-property/properties" />} />
        {/* Isolated Super Admin Console (separate auth, sessions, and monitoring dashboard) */}
        <Route path="admin" element={<Suspense fallback={<RouteLoading />}><AdminDomain /></Suspense>}>
          <Route index element={<Navigate replace to="/admin/monitoring/overview" />} />
          <Route path="login" element={<AdminLoginPage />} />
          <Route path="monitoring" element={<AdminMonitoringPage />} />
          <Route path="monitoring/:view" element={<AdminMonitoringPage />} />
        </Route>
        {/* Standalone Super Admin Modules (protected by SuperAdminAuthProvider: in-memory JWT + HttpOnly refresh cookie via /api/v1/super-admin/auth/*) */}
        <Route path="super-admin" element={<Suspense fallback={<RouteLoading />}><SuperAdminDomain /></Suspense>}>
          <Route index element={<Navigate replace to="/super-admin/dashboard" />} />
          <Route path="login" element={<SuperAdminLoginPage />} />
          <Route path="first-signin" element={<SuperAdminFirstSignInPage />} />
          <Route path="account" element={<SuperAdminAccountPage />} />
          <Route path="dashboard" element={<SuperAdminDashboardPage />} />
          <Route path="property-approvals" element={<SuperAdminPropertyApprovalsPage />} />
          <Route path="second-approvals" element={<SuperAdminSecondApprovalsPage />} />
          <Route path="change-requests" element={<SuperAdminChangeRequestsPage />} />
          <Route path="rms" element={<SuperAdminRmsPage />} />
          <Route path="partners" element={<SuperAdminPartnersPage />} />
          <Route path="partners/:partnerId" element={<SuperAdminPartnerDetailsPage />} />
          <Route path="properties" element={<SuperAdminPropertiesPage />} />
          <Route path="properties/:propertyId" element={<SuperAdminPropertyDetailsPage />} />
          <Route path="bookings" element={<SuperAdminBookingsPage />} />
          <Route path="bookings/:reference" element={<SuperAdminBookingDetailsPage />} />
          <Route path="commission" element={<SuperAdminCommissionPage />} />
          <Route path="promotions" element={<SuperAdminPromotionsPage />} />
          <Route path="loyalty" element={<SuperAdminLoyaltyPage />} />
          <Route path="events" element={<SuperAdminRegionalEventsPage />} />
          <Route path="reviews" element={<SuperAdminReviewsModerationPage />} />
          <Route path="masters" element={<SuperAdminMastersPage />} />
          <Route path="content" element={<SuperAdminSiteContentPage />} />
          <Route path="settings" element={<SuperAdminSettingsPage />} />
        </Route>
        {/* Relationship Manager console: its own sign-in system (not the Super Admin one), first sign-in password change, then /rm */}
        <Route path="rm" element={<Suspense fallback={<RouteLoading />}><RmDomain /></Suspense>}>
          <Route index element={<RmHomePage />} />
          <Route path="login" element={<RmLoginPage />} />
          <Route path="first-sign-in" element={<RmPasswordPage />} />
          <Route path="change-password" element={<RmPasswordPage />} />
          <Route path="partners" element={<RmPartnersPage />} />
          <Route path="partners/:partnerId" element={<RmPartnerPage />} />
          <Route path="properties/:propertyId" element={<RmPropertyPage />} />
          <Route path="alerts" element={<RmAlertsPage />} />
          <Route path="tasks" element={<RmTasksPage />} />
          <Route path="notes" element={<RmNotesPage />} />
          <Route path="onboarding" element={<RmOnboardingPage />} />
          <Route path="reports" element={<RmReportsPage />} />
          <Route path="approvals" element={<RmApprovalsPage />} />
          <Route path="change-requests" element={<RmChangeRequestsPage />} />
          <Route path="activity" element={<RmActivityPage />} />
        </Route>
        <Route path="search" element={<LegacySearch />} />
        <Route path="stay/:id" element={<LegacyStay />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
