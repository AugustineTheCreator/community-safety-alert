// Full sign-in / create-account page (email + Google). ?mode=signup|signin, ?next=/path
import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { authErrorMessage, useAuth } from "../auth/authContext";
import PageHeader from "../components/shell/PageHeader";
import GoogleButton from "../components/shell/GoogleButton";
import { Message } from "../components/ui";
import { tr } from "../i18n";

const input = "w-full h-12 rounded-xl border border-slate-300 bg-white px-3.5 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500";

// Only allow going back to a page inside this app.
const safeNext = (n) => (n && n.startsWith("/") && !n.startsWith("//") ? n : "/");

export default function SignInPage() {
  const { user, isGuest, ready, signInWithGoogle, signUpWithEmail, signInWithEmail, resetPassword } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = safeNext(params.get("next"));
  const [mode, setMode] = useState(params.get("mode") === "signup" ? "signup" : "signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  if (ready && user && !isGuest && !busy) return <Navigate to={next} replace />;

  const run = async (fn, success) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      if (success) setMsg({ kind: "success", text: success });
      else navigate(next, { replace: true });
    } catch (err) {
      console.error(err);
      setMsg({ kind: "error", text: authErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    if (mode === "signup") {
      if (!name.trim()) return setMsg({ kind: "error", text: tr("Please add your name. It's how members recognise each other (you can hide it on any report).") });
      return run(() => signUpWithEmail(name, email, password));
    }
    if (mode === "reset") return run(() => resetPassword(email), "If an account exists for that email, a reset link is on its way.");
    return run(() => signInWithEmail(email, password));
  };

  const title = mode === "signup" ? "Create your account" : mode === "reset" ? "Reset your password" : "Sign in";

  return (
    <div className="max-w-md mx-auto px-4 pt-[calc(20px+env(safe-area-inset-top))] pb-10 space-y-5">
      <PageHeader title={title} subtitle={mode === "signup" ? tr("Takes about 10 seconds") : undefined} />
      {msg && (
        <Message kind={msg.kind} onClose={() => setMsg(null)}>
          {tr(msg.text)}
        </Message>
      )}
      {mode !== "reset" && (
        <>
          <GoogleButton disabled={busy} onClick={() => run(signInWithGoogle)} />
          <div className="flex items-center gap-3 text-xs text-slate-400">
            {tr("{0} or with email {1}", <span className="h-px bg-slate-200 flex-1" />, <span className="h-px bg-slate-200 flex-1" />)}
          </div>
        </>
      )}
      <form onSubmit={submit} className="space-y-3" noValidate>
        {mode === "signup" && (
          <input className={input} placeholder={tr("Your name")} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={60} aria-label={tr("Your name")} />
        )}
        <input className={input} type="email" placeholder={tr("Email")} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" aria-label={tr("Email")} required />
        {mode !== "reset" && (
          <input
            className={input}
            type="password"
            placeholder={mode === "signup" ? tr("Password (at least 6 characters)") : tr("Password")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            aria-label={tr("Password")}
            required
          />
        )}
        <button type="submit" disabled={busy} className="w-full h-[52px] rounded-2xl bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-60">
          {busy ? tr("Please wait…") : mode === "signup" ? tr("Create account") : mode === "reset" ? tr("Send reset link") : tr("Sign in")}
        </button>
      </form>
      <div className="text-center text-sm space-y-2">
        {mode === "signin" && (
          <>
            <p>
              {tr("New here?")}{" "}
              <button type="button" onClick={() => setMode("signup")} className="font-semibold text-blue-700">
                {tr("Create an account")}
              </button>
            </p>
            <button type="button" onClick={() => setMode("reset")} className="text-slate-500">
              {tr("Forgot password?")}
            </button>
          </>
        )}
        {mode === "signup" && (
          <p>
            {tr("Have an account?")}{" "}
            <button type="button" onClick={() => setMode("signin")} className="font-semibold text-blue-700">
              {tr("Sign in")}
            </button>
          </p>
        )}
        {mode === "reset" && (
          <button type="button" onClick={() => setMode("signin")} className="font-semibold text-blue-700">
            {tr("Back to sign in")}
          </button>
        )}
      </div>
      <Link to="/privacy" className="block text-center text-xs font-semibold text-slate-600 underline underline-offset-2">
        {tr("What we keep about you, and why")}
      </Link>
      {isGuest && <p className="text-xs text-slate-500 text-center">{tr("Anything you reported as a guest on this phone moves to your new account when you sign up here or continue with Google.")}</p>}
    </div>
  );
}
