import { lazy, Suspense } from "react";
import { ShieldAlert } from "lucide-react";
import { BrowserRouter as Router, Routes, Route, NavLink } from "react-router-dom";
import IncidentForm from "./components/IncidentForm";
import ReportsDashboard from "./components/ReportsDashboard";
import HomePage from "./components/HomePage";
import AppStatus from "./components/AppStatus";
import "./lib/install"; // start listening for the browser's install offer early
import AuthProvider from "./auth/AuthProvider";
import { useAuth } from "./auth/authContext";

// Loaded only when visited, so regular visitors don't download admin/account code.
const AccountPage = lazy(() => import("./components/AccountPage"));
const AdminDashboard = lazy(() => import("./components/AdminDashboard"));
const ReportPage = lazy(() => import("./components/ReportPage"));

const navClass = ({ isActive }) =>
  `px-3 py-1.5 rounded-full text-sm font-medium transition whitespace-nowrap ${
    isActive ? "bg-white text-blue-700 shadow-sm" : "text-white/90 hover:bg-white/15"
  }`;

function NavBar() {
  const { user, isGuest, isAdmin } = useAuth();
  // First name if set, otherwise the part of the email before "@".
  const accountLabel =
    !user || isGuest
      ? "Sign in"
      : user.displayName?.trim().split(/\s+/)[0] || user.email?.split("@")[0] || "Account";

  return (
    <nav className="bg-blue-600 text-white px-4 py-3 shadow">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-bold text-lg sm:text-xl inline-flex items-center gap-2"><ShieldAlert size={22} strokeWidth={2.25} aria-hidden="true" />
          Community Safety Alert
        </h1>
        <div className="flex flex-wrap gap-1">
          <NavLink to="/" end className={navClass}>
            Home
          </NavLink>
          <NavLink to="/new" className={navClass}>
            Report
          </NavLink>
          <NavLink to="/dashboard" className={navClass}>
            Dashboard
          </NavLink>
          {isAdmin && (
            <NavLink to="/admin" className={navClass}>
              Admin
            </NavLink>
          )}
          <NavLink to="/account" className={navClass}>
            {accountLabel}
          </NavLink>
        </div>
      </div>
    </nav>
  );
}

function App() {
  return (
    // basename = Vite's `base` ("/community-safety-alert/"), so routes work on GitHub Pages
    <Router basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <div className="min-h-screen bg-gray-100">
          <NavBar />
          <AppStatus />

          {/* Pages */}
          <main className="px-2 py-4 sm:p-6">
            <Suspense fallback={<p className="text-center text-gray-500 py-12">Loading…</p>}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/new" element={<IncidentForm />} />
                <Route path="/dashboard" element={<ReportsDashboard />} />
                <Route path="/account" element={<AccountPage />} />
                <Route path="/admin" element={<AdminDashboard />} />
                <Route path="/report/:id" element={<ReportPage />} />
                <Route path="*" element={<HomePage />} />
              </Routes>
            </Suspense>
          </main>
        </div>
      </AuthProvider>
    </Router>
  );
}

export default App;
