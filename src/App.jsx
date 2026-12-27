import { lazy, Suspense, useEffect, useState } from "react";
import { BrowserRouter as Router, Navigate, Route, Routes, useLocation } from "react-router-dom";
import "./lib/install"; // start listening for the browser's install offer early
import AuthProvider from "./auth/AuthProvider";
import AppStateProvider from "./state/AppStateProvider";
import AlertsProvider from "./state/AlertsProvider";
import AppStatus from "./components/AppStatus";
import ErrorBoundary from "./components/ErrorBoundary";
import BottomNav from "./components/shell/BottomNav";
import ScrollManager from "./components/shell/ScrollManager";
import SideNav from "./components/shell/SideNav";
import { PageSkeleton } from "./components/Skeleton";
import HomePage from "./pages/HomePage";
import { useAuth } from "./auth/authContext";
import { useAppState } from "./state/appState";
import { noteLanguage, recordActivity } from "./lib/activity";
import { currentLanguage, onLanguageChange, setLanguage } from "./i18n";
import { PREFS_EVENT } from "./lib/cloudPrefs";
import { followLanguageSettings } from "./lib/languageSettings";
import { useFollowSeasons } from "./lib/seasonSettings";

// Loaded when first visited, so the home screen opens fast on slow networks.
const loadNearby = () => import("./pages/NearbyPage");
const loadAlerts = () => import("./pages/AlertsPage");
const loadSafety = () => import("./pages/SafetyPage");
const loadReport = () => import("./pages/ReportDetailPage");
const NearbyPage = lazy(loadNearby);
const AllReportsPage = lazy(() => import("./pages/AllReportsPage"));
const AlertsPage = lazy(loadAlerts);
const AreaPage = lazy(() => import("./pages/AreaPage"));
const SafetyPage = lazy(loadSafety);
const ReportFlow = lazy(() => import("./pages/report/ReportFlow"));
const QuickReportPage = lazy(() => import("./pages/report/QuickReportPage"));
const ReportSentPage = lazy(() => import("./pages/report/ReportSentPage"));
const ReportDetailPage = lazy(loadReport);
const AccountPage = lazy(() => import("./pages/AccountPage"));
const SignInPage = lazy(() => import("./pages/SignInPage"));
const MissingPage = lazy(() => import("./pages/MissingPage"));
const MissingFormPage = lazy(() => import("./pages/MissingFormPage"));
const MissingPersonPage = lazy(() => import("./pages/MissingPersonPage"));
const RoadsPage = lazy(() => import("./pages/RoadsPage"));
const GroupsPage = lazy(() => import("./pages/GroupsPage"));
const GroupFormPage = lazy(() => import("./pages/GroupFormPage"));
const GroupPage = lazy(() => import("./pages/GroupPage"));
const PrivacyPage = lazy(() => import("./pages/PrivacyPage"));
const PlacePage = lazy(() => import("./pages/PlacePage"));
const AdminDashboard = lazy(() => import("./components/AdminDashboard"));

// The tab bar shows on the four tabs and the all-reports list, nowhere else.
const NAV_PATHS = ["/", "/nearby", "/alerts", "/safety", "/reports"];

// Today's visit, for the admin stats (once a day per person; see lib/activity.js).
function ActivityRecorder() {
  const { user } = useAuth();
  const { area } = useAppState();
  const uid = user?.uid;
  const anon = user?.isAnonymous;
  const areaKey = area ? `${area.kind}:${area.label}` : "";
  const lang = currentLanguage();
  useEffect(() => {
    if (uid) noteLanguage(uid);
  }, [uid, lang]);
  useEffect(() => {
    if (uid) recordActivity({ uid, isAnonymous: anon }, area);
    // area is read once per day; areaKey just lets a first-time visitor's choice count.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, anon, areaKey]);
  return null;
}

function Shell() {
  useFollowSeasons();
  const { pathname } = useLocation();
  // Once the first screen is up, get the other tabs ready so switching doesn't flash "Loading…".
  useEffect(() => {
    const t = setTimeout(() => [loadNearby, loadAlerts, loadSafety, loadReport].forEach((load) => load().catch(() => {})), 2500);
    return () => clearTimeout(t);
  }, []);
  const showNav = NAV_PATHS.includes(pathname.replace(/\/+$/, "") || "/");
  return (
    // Wide screens: a sidebar on the left (SideNav) and the page beside it; phones: the tab bar.
    <div className="min-h-screen bg-canvas text-ink font-sans lg:pl-[264px]">
      <ScrollManager />
      <SideNav />
      <AppStatus />
      <ActivityRecorder />
      <ErrorBoundary page={pathname}>
        <Suspense fallback={<PageSkeleton />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/nearby" element={<NearbyPage />} />
            <Route path="/reports" element={<AllReportsPage />} />
            <Route path="/alerts" element={<AlertsPage />} />
            <Route path="/area" element={<AreaPage />} />
            <Route path="/safety" element={<SafetyPage />} />
            <Route path="/new" element={<ReportFlow />} />
            <Route path="/quick" element={<QuickReportPage />} />
            <Route path="/sent/:id" element={<ReportSentPage />} />
            <Route path="/report/:id" element={<ReportDetailPage />} />
            <Route path="/missing" element={<MissingPage />} />
            <Route path="/missing/new" element={<MissingFormPage />} />
            <Route path="/missing/:id" element={<MissingPersonPage />} />
            <Route path="/roads" element={<RoadsPage />} />
            <Route path="/roads/:id" element={<RoadsPage />} />
            <Route path="/groups" element={<GroupsPage />} />
            <Route path="/groups/new" element={<GroupFormPage />} />
            <Route path="/group/:id" element={<GroupPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/place" element={<PlacePage />} />
            <Route path="/account" element={<AccountPage />} />
            <Route path="/signin" element={<SignInPage />} />
            <Route path="/admin" element={<AdminDashboard />} />
            {/* Old addresses still work. */}
            <Route path="/dashboard" element={<Navigate to="/reports" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
      {showNav && <BottomNav />}
    </div>
  );
}

// The chosen language. Changing it redraws the app; a change made on another phone signed in to
// the same account arrives through the account settings.
function useLanguage() {
  const [lang, setLang] = useState(currentLanguage);
  const [, setSwitch] = useState(0);
  useEffect(() => {
    const off = onLanguageChange(setLang);
    // The admins' languages switch (redraws so the pickers appear or disappear).
    const stopSwitch = followLanguageSettings(() => setSwitch((n) => n + 1));
    const fromAccount = (e) => {
      if (e.detail?.field !== "language") return;
      const code = e.detail.value || "en";
      if (code !== currentLanguage()) setLanguage(code, { save: false });
    };
    window.addEventListener(PREFS_EVENT, fromAccount);
    return () => {
      off();
      stopSwitch();
      window.removeEventListener(PREFS_EVENT, fromAccount);
    };
  }, []);
  return lang;
}

export default function App() {
  const lang = useLanguage();
  return (
    // basename = Vite's `base` ("/community-safety-alert/"), so routes work on GitHub Pages
    <Router basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <AppStateProvider>
          <AlertsProvider key={lang}>
            <Shell />
          </AlertsProvider>
        </AppStateProvider>
      </AuthProvider>
    </Router>
  );
}
