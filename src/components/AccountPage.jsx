import { useEffect, useState } from "react";
import { CircleUserRound, EyeOff, MapPin, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth, authErrorMessage } from "../auth/authContext";
import { deleteReport, sortNewestFirst } from "../lib/reports";
import { formatTime, inputClass, placeLabel } from "../lib/format";
import { confirmCount } from "../lib/community";
import { CategoryBadge, ConfirmDeleteButton, IconText, Message, StatusBadge } from "./ui";
import EditReportModal from "./EditReportModal";

function SignInPanel({ isGuest, hasGuestReports }) {
  const { signInWithGoogle, signUpWithEmail, signInWithEmail, resetPassword } = useAuth();
  const [mode, setMode] = useState("signin"); // "signin" | "signup" | "reset"
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const run = async (fn, success) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      if (success) setMsg({ kind: "success", text: success });
    } catch (err) {
      console.error(err);
      setMsg({ kind: "error", text: authErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    if (mode === "signup") return run(() => signUpWithEmail(name, email, password));
    if (mode === "reset")
      return run(() => resetPassword(email), "If an account exists for that email, a reset link is on its way.");
    return run(() => signInWithEmail(email, password));
  };

  const tab = (m, label) => (
    <button
      type="button"
      onClick={() => {
        setMode(m);
        setMsg(null);
      }}
      className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${
        mode === m ? "bg-white shadow-sm text-blue-700" : "text-gray-600 hover:text-gray-800"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 sm:p-6 space-y-5">
      <div>
        <h3 className="text-lg font-bold text-gray-800">Sign in or create an account</h3>
        <p className="text-sm text-gray-600 mt-1">
          You can report without an account. Signing in lets you manage your reports from any device.
        </p>
        {isGuest && hasGuestReports && (
          <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-3">
            Tip: use <b>Continue with Google</b> or <b>Create account</b> to keep the reports you made as a guest.
            Signing in to an <i>existing</i> account leaves guest reports on this device's guest ID.
          </p>
        )}
      </div>

      {msg && <Message kind={msg.kind} onClose={() => setMsg(null)}>{msg.text}</Message>}

      <button
        type="button"
        disabled={busy}
        onClick={() => run(signInWithGoogle)}
        className="w-full flex items-center justify-center gap-3 py-3 rounded-lg border border-gray-300 font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
      >
        <span className="text-lg font-bold text-blue-600">G</span> Continue with Google
      </button>

      <div className="flex items-center gap-3 text-xs text-gray-400">
        <div className="h-px bg-gray-200 flex-1" /> or use email <div className="h-px bg-gray-200 flex-1" />
      </div>

      <div className="flex gap-1 bg-gray-100 p-1 rounded-xl">
        {tab("signin", "Sign in")}
        {tab("signup", "Create account")}
      </div>

      <form onSubmit={submit} className="space-y-3" noValidate>
        {mode === "signup" && (
          <input className={inputClass} placeholder="Your name (optional)" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        )}
        <input
          className={inputClass}
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />
        {mode !== "reset" && (
          <input
            className={inputClass}
            type="password"
            placeholder={mode === "signup" ? "Password (at least 6 characters)" : "Password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            required
          />
        )}
        <button type="submit" disabled={busy} className="w-full py-3 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-60">
          {busy ? "Please wait…" : mode === "signup" ? "Create account" : mode === "reset" ? "Send reset link" : "Sign in"}
        </button>
        <div className="text-center">
          {mode === "reset" ? (
            <button type="button" onClick={() => setMode("signin")} className="text-sm text-blue-700 hover:underline">
              Back to sign in
            </button>
          ) : (
            <button type="button" onClick={() => setMode("reset")} className="text-sm text-blue-700 hover:underline">
              Forgot password?
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

// Shows the display name with an inline "Edit name" form.
function NameEditor({ user }) {
  const { updateDisplayName } = useAuth();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(user.displayName || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!editing) {
    return (
      <p className="font-semibold text-gray-800 flex flex-wrap items-center gap-x-2">
        <span className="truncate">{user.displayName || <span className="text-gray-500 font-normal">No name set</span>}</span>
        <button
          type="button"
          onClick={() => {
            setValue(user.displayName || "");
            setError("");
            setEditing(true);
          }}
          className="text-xs font-medium text-blue-700 hover:underline"
        >
          {user.displayName ? "Edit name" : "Add your name"}
        </button>
      </p>
    );
  }

  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await updateDisplayName(value.slice(0, 60));
          setEditing(false);
        } catch (err) {
          console.error(err);
          setError("Couldn't save your name. Please try again.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <input
        autoFocus
        value={value}
        maxLength={60}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Your name"
        aria-label="Your name"
        className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60">
        {busy ? "Saving…" : "Save"}
      </button>
      <button type="button" disabled={busy} onClick={() => setEditing(false)} className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm hover:bg-gray-50">
        Cancel
      </button>
      {error && <span className="text-xs text-red-700 w-full">{error}</span>}
    </form>
  );
}

export default function AccountPage() {
  const { user, ready, authError, isGuest, isAdmin, logOut } = useAuth();
  const [reports, setReports] = useState([]);
  const [status, setStatus] = useState("loading");
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);

  // The signed-in user's own reports (including hidden ones).
  useEffect(() => {
    if (!user) return;
    setStatus("loading");
    const q = query(collection(db, "incidents"), where("userId", "==", user.uid));
    return onSnapshot(
      q,
      (snap) => {
        setReports(sortNewestFirst(snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }))));
        setStatus("ready");
      },
      (err) => {
        console.error("My reports listener error:", err);
        setStatus("error");
      }
    );
  }, [user]);

  if (!ready) return <p className="text-center text-gray-500 py-12">Loading…</p>;
  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-2">
        <Message kind="error">Accounts are unavailable right now ({authErrorMessage(authError)})</Message>
      </div>
    );
  }

  const initial = (user.displayName || user.email || "?")[0].toUpperCase();

  return (
    <div className="max-w-3xl mx-auto px-2 sm:px-0 space-y-6">
      <h2 className="text-2xl sm:text-3xl font-bold text-gray-800 inline-flex items-center gap-2">
        <CircleUserRound size={28} strokeWidth={2} className="text-blue-600" aria-hidden="true" />
        My Account
      </h2>

      {/* Who am I */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
        <div className="flex items-center gap-3 min-w-0">
          {user.photoURL ? (
            <img src={user.photoURL} alt="" className="w-12 h-12 rounded-full" referrerPolicy="no-referrer" />
          ) : (
            <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xl font-bold">
              {isGuest ? "?" : initial}
            </div>
          )}
          <div className="min-w-0">
            {isGuest ? (
              <p className="font-semibold text-gray-800 truncate">Guest on this device</p>
            ) : (
              <NameEditor key={user.uid} user={user} />
            )}
            <p className="text-sm text-gray-500 truncate">
              {isGuest ? "Not signed in" : user.email}
              {isAdmin && <span className="ml-2 text-xs font-semibold text-purple-700 bg-purple-50 border border-purple-200 rounded-full px-2 py-0.5">Admin</span>}
            </p>
            <p className="text-xs text-gray-400 mt-0.5 break-all">User ID: {user.uid}</p>
          </div>
        </div>
        {!isGuest && (
          <button onClick={logOut} className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium hover:bg-gray-50 self-start sm:self-auto">
            Sign out
          </button>
        )}
      </div>

      {isGuest && <SignInPanel isGuest={isGuest} hasGuestReports={reports.length > 0} />}

      {/* My reports */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-gray-800">My reports</h3>
          <Link to="/new" className="text-sm font-medium text-blue-700 hover:underline">+ New report</Link>
        </div>

        {notice && <Message kind={notice.kind} onClose={() => setNotice(null)}>{notice.text}</Message>}

        {status === "loading" && <p className="text-gray-500 text-sm">Loading your reports…</p>}
        {status === "error" && <Message kind="error">Couldn't load your reports. Please try again later.</Message>}
        {status === "ready" && reports.length === 0 && (
          <div className="text-center py-10 bg-white rounded-2xl border border-dashed border-gray-300 text-gray-500">
            <p className="font-medium text-gray-700">You haven't reported anything {isGuest ? "on this device " : ""}yet.</p>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {reports.map((r) => (
            <article key={r.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2 justify-between">
                <CategoryBadge typeValue={r.typeValue} />
                <time className="text-xs text-gray-500">{formatTime(r.createdAt)}</time>
              </div>
              <div className="flex flex-wrap gap-2">
                <StatusBadge status={r.status} showUnverified />
                {r.hidden && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full border bg-yellow-50 text-yellow-800 border-yellow-200">
                    <EyeOff size={13} aria-hidden="true" />
                    Hidden by moderators
                  </span>
                )}
                {r.editedAt && <span className="text-xs text-gray-400">edited</span>}
              </div>
              <p className="text-gray-800 font-medium break-words">{r.description}</p>
              {confirmCount(r) > 0 && (
                <p className="text-xs font-semibold text-green-700 inline-flex items-center gap-1">
                  <Users size={14} aria-hidden="true" />
                  {confirmCount(r)} {confirmCount(r) === 1 ? "person" : "people"} confirmed this
                </p>
              )}
              <p className="text-sm text-gray-600 break-words"><IconText icon={MapPin}>{placeLabel(r)}</IconText></p>
              <div className="flex gap-2 pt-2 border-t border-gray-100 mt-auto">
                <button
                  onClick={() => setEditing(r)}
                  className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm font-medium hover:bg-gray-50"
                >
                  Edit
                </button>
                <ConfirmDeleteButton
                  onConfirm={async () => {
                    try {
                      await deleteReport(r.id);
                      setNotice({ kind: "success", text: "Report deleted." });
                    } catch (err) {
                      console.error(err);
                      setNotice({ kind: "error", text: "Couldn't delete the report. Please try again." });
                    }
                  }}
                />
              </div>
            </article>
          ))}
        </div>
      </section>

      {editing && (
        <EditReportModal
          report={editing}
          onClose={() => setEditing(null)}
          onSaved={() => setNotice({ kind: "success", text: "Report updated." })}
        />
      )}
    </div>
  );
}
