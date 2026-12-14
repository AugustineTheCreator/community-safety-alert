import { BrowserRouter as Router, Routes, Route, NavLink } from "react-router-dom";
import IncidentForm from "./components/IncidentForm";
import ReportsDashboard from "./components/ReportsDashboard";

const navClass = ({ isActive }) =>
  `px-3 py-1.5 rounded-full text-sm font-medium transition ${
    isActive ? "bg-white text-blue-700 shadow-sm" : "text-white/90 hover:bg-white/15"
  }`;

function App() {
  return (
    // basename = Vite's `base` ("/community-safety-alert/"), so routes work on GitHub Pages
    <Router basename={import.meta.env.BASE_URL}>
      <div className="min-h-screen bg-gray-100">
        {/* Navbar */}
        <nav className="bg-blue-600 text-white px-4 py-3 shadow">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-bold text-lg sm:text-xl">Community Safety Alert 🚨</h1>
            <div className="flex gap-1">
              <NavLink to="/" end className={navClass}>
                Report
              </NavLink>
              <NavLink to="/dashboard" className={navClass}>
                Dashboard
              </NavLink>
            </div>
          </div>
        </nav>

        {/* Pages */}
        <main className="px-2 py-4 sm:p-6">
          <Routes>
            <Route path="/" element={<IncidentForm />} />
            <Route path="/dashboard" element={<ReportsDashboard />} />
            <Route path="*" element={<IncidentForm />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

export default App;
