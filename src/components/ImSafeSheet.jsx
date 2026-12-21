// "I'm safe": a ready message to send your people on WhatsApp or SMS (or any app), and the list
// of people you tell (saved to the account when signed in, so it's on every phone). Opened from an urgent report, Home or Alerts; from
// Account it opens just to manage the list (manageOnly).
import { useState } from "react";
import { Check, ChevronDown, Cloud, Copy, Info, MessageSquareText, Plus, Share2, Smartphone, Trash2, UserPlus } from "lucide-react";
import Sheet from "./shell/Sheet";
import { MAX_PEOPLE, normalizePhone, prettyPhone, safeMessage, smsTo, useMyPeople, whatsappTo } from "../lib/myPeople";
import { useAuth } from "../auth/authContext";
import { SafeExplainerList, SafeFlowPicture } from "./SafeExplainer";
import { canNativeShare, nativeShare } from "../lib/share";

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z" />
    </svg>
  );
}

function AddPerson({ onAdd, onCancel }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const digits = normalizePhone(phone);
  const bad = phone.trim() && !digits;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim() || !digits) return;
        onAdd({ id: `${Date.now()}`, name: name.trim().slice(0, 40), phone: digits });
      }}
      className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2"
    >
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Name (e.g. Mum)"
        aria-label="Name"
        autoFocus
        className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <input
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        placeholder="Phone (e.g. 0803 123 4567)"
        aria-label="Phone number"
        inputMode="tel"
        autoComplete="tel"
        className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      {bad && <p className="text-xs text-rose-700">That doesn't look like a phone number. Numbers outside Nigeria need their + code.</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={!name.trim() || !digits} className="h-10 px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-50">
          Save
        </button>
        <button type="button" onClick={onCancel} className="h-10 px-3 rounded-xl text-sm font-semibold text-slate-600">
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function ImSafeSheet({ report = null, areaLabel = "", counted = null, onUndo = null, manageOnly = false, onClose }) {
  const { isGuest } = useAuth();
  const [people, update] = useMyPeople();
  const [text, setText] = useState(() => safeMessage(report, areaLabel));
  const [adding, setAdding] = useState(() => manageOnly && people.length === 0);
  // First time (nobody saved yet): show how it works straight away.
  const [howOpen, setHowOpen] = useState(() => people.length === 0);
  const [sent, setSent] = useState({});
  const [copied, setCopied] = useState(false);

  const mark = (id, how) => setSent((s) => ({ ...s, [id]: how }));
  const btn = "h-9 px-3 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5";

  return (
    <Sheet labelledBy="safe-title" onClose={onClose}>
      <h2 id="safe-title" className="text-xl font-bold pr-8">
        {manageOnly ? "My people" : "Tell your people you're safe"}
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        {manageOnly ? "The people you tell when you're safe." : "Send it with one tap. Edit the message if you like."}
      </p>

      <div className="mt-2.5 rounded-2xl border border-green-200 bg-green-50/60">
        <button
          type="button"
          onClick={() => setHowOpen((v) => !v)}
          aria-expanded={howOpen}
          className="w-full px-3 py-2 flex items-center gap-2 text-left text-[13px] font-semibold text-green-900"
        >
          <Info size={16} className="text-green-700 shrink-0" aria-hidden="true" />
          <span className="flex-1">How “I'm safe” works</span>
          <ChevronDown size={16} className={`text-green-700 transition-transform ${howOpen ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
        {howOpen && (
          <div className="px-3 pb-3 space-y-3">
            <SafeFlowPicture />
            <SafeExplainerList />
          </div>
        )}
      </div>

      {counted !== null && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-green-50 border border-green-200 px-3 py-2 text-[13px] text-green-800">
          <Check size={16} aria-hidden="true" />
          <span className="flex-1">You're counted as safe on this report.</span>
          {onUndo && (
            <button type="button" onClick={onUndo} className="font-semibold underline underline-offset-2">
              Undo
            </button>
          )}
        </div>
      )}

      {!manageOnly && (
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 600))}
          rows={4}
          aria-label="Message"
          className="mt-3 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[15px] leading-snug focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      )}

      <div className="mt-3 space-y-2">
        {people.length > 0 && (
          <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
            {people.map((p) => (
              <li key={p.id} className="px-3 py-2.5 flex items-center gap-2">
                <span className="h-9 w-9 shrink-0 rounded-full bg-blue-100 text-blue-800 font-bold flex items-center justify-center">{p.name[0].toUpperCase()}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold truncate">{p.name}</span>
                  <span className="block text-xs text-slate-500">{sent[p.id] ? `Opened ${sent[p.id]}` : prettyPhone(p.phone)}</span>
                </span>
                {manageOnly ? (
                  <button type="button" onClick={() => update(people.filter((x) => x.id !== p.id))} aria-label={`Remove ${p.name}`} className="h-9 w-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100">
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                ) : (
                  <>
                    <a href={whatsappTo(p.phone, text)} target="_blank" rel="noreferrer" onClick={() => mark(p.id, "WhatsApp")} className={`${btn} bg-[#25D366] text-white`} aria-label={`WhatsApp ${p.name}`}>
                      <WhatsAppIcon />
                      <span className="hidden min-[380px]:inline">WhatsApp</span>
                    </a>
                    <a href={smsTo(p.phone, text)} onClick={() => mark(p.id, "SMS")} className={`${btn} border border-slate-200 bg-white text-slate-700`} aria-label={`Text ${p.name}`}>
                      <MessageSquareText size={15} aria-hidden="true" />
                      SMS
                    </a>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        {adding ? (
          <AddPerson
            onCancel={() => setAdding(false)}
            onAdd={(p) => {
              update([...people, p]);
              setAdding(false);
            }}
          />
        ) : (
          people.length < MAX_PEOPLE && (
            <button type="button" onClick={() => setAdding(true)} className="w-full h-11 rounded-xl border border-dashed border-slate-300 text-sm font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5">
              {people.length ? <Plus size={16} aria-hidden="true" /> : <UserPlus size={16} aria-hidden="true" />}
              {people.length ? "Add someone" : "Add the people you'd tell"}
            </button>
          )
        )}
      </div>

      {!manageOnly && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {canNativeShare() && (
            <button type="button" onClick={() => nativeShare({ title: "I'm safe", text }).catch(() => {})} className="h-11 rounded-xl bg-slate-900 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5">
              <Share2 size={16} aria-hidden="true" />
              Other apps
            </button>
          )}
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text);
                setCopied(true);
              } catch {
                /* clipboard blocked */
              }
            }}
            className={`h-11 rounded-xl border border-slate-200 bg-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 ${canNativeShare() ? "" : "col-span-2"}`}
          >
            {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            {copied ? "Copied" : "Copy message"}
          </button>
        </div>
      )}
      <p className="mt-3 text-xs text-slate-500 flex gap-1.5">
        {isGuest ? <Smartphone size={14} className="shrink-0 mt-px" aria-hidden="true" /> : <Cloud size={14} className="shrink-0 mt-px" aria-hidden="true" />}
        <span>
          {isGuest
            ? "As a guest, names and numbers stay on this phone only. Sign in to have them on every phone you use."
            : "Saved privately to your account, so they're on every phone you sign in on. Only you can see them."}{" "}
          The app never sends anything for you; your WhatsApp or SMS app opens with the message ready.
        </span>
      </p>
    </Sheet>
  );
}
