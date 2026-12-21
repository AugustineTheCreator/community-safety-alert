import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter as Router, Navigate, Route, Routes, useLocation } from "react-router-dom";
import "./lib/install"; // start listening for the browser's install offer early
import AuthProvider from "./auth/AuthProvider";
import AppStateProvider from "./state/AppStateProvider";
import AlertsProvider from "./state/AlertsProvider";
import AppStatus from "./components/AppStatus";
import BottomNav from "./components/shell/BottomNav";
import HomePage from "./pages/HomePage";
import { useAuth } from "./auth/authContext";
import { useAppState } from "./state/appState";
import { recordActivity } from "./lib/activity";

// Loaded when first visited, so the home screen opens fast on slow networks.
const NearbyPage = lazy(() => import("./pages/NearbyPage"));
const AllReportsPage = lazy(() => import("./pages/AllReportsPage"));
const AlertsPage = lazy(() => import("./pages/AlertsPage"));
const AreaPage = lazy(() => import("./pages/AreaPage"));
const SafetyPage = lazy(() => import("./pages/SafetyPage"));
const ReportFlow = lazy(() => import("./pages/report/ReportFlow"));
const QuickReportPage = lazy(() => import("./pages/report/QuickReportPage"));
const ReportSentPage = lazy(() => import("./pages/report/ReportSentPage"));
const ReportDetailPage = lazy(() => import("./pages/ReportDetailPage"));
const AccountPage = lazy(() => import("./pages/AccountPage"));
const SignInPage = lazy(() => import("./pages/SignInPage"));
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
  useEffect(() => {
    if (uid) recordActivity({ uid, isAnonymous: anon }, area);
    // area is read once per day; areaKey just lets a first-time visitor's choice count.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, anon, areaKey]);
  return null;
}

function Shell() {
  const { pathname } = useLocation();
  const showNav = NAV_PATHS.includes(pathname.replace(/\/+$/, "") || "/");
  return (
    <div className="min-h-screen bg-canvas text-ink font-sans">
      <AppStatus />
      <ActivityRecorder />
      <Suspense fallback={<p className="text-center text-slate-500 py-16">Loading…</p>}>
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
          <Route path="/account" element={<AccountPage />} />
          <Route path="/signin" element={<SignInPage />} />
          <Route path="/admin" element={<AdminDashboard />} />
          {/* Old addresses still work. */}
          <Route path="/dashboard" element={<Navigate to="/reports" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      {showNav && <BottomNav />}
    </div>
  );
}

export default function App() {
  return (
    // basename = Vite's `base` ("/community-safety-alert/"), so routes work on GitHub Pages
    <Router basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <AppStateProvider>
          <AlertsProvider>
            <Shell />
          </AlertsProvider>
        </AppStateProvider>
      </AuthProvider>
    </Router>
  );
}
