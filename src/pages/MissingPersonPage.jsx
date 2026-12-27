// One missing person: photo, where they were last seen, and how to help. The family also sees what
// people sent, and says when they've been found.
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CircleCheck, Clock, ImageDown, Loader2, MapPin, MessageSquareText, Phone, Share2, ShieldAlert, UserRound } from "lucide-react";
import { useAuth } from "../auth/authContext";
import { LIMITS, getPhoto, getTips, markFound, missingImage, missingUrl, removeMissing, sendTip, stillMissing, watchMissing } from "../lib/missing";
import { MISSING, nameAge } from "../lib/missingRule";
import { photoUrl } from "../lib/photo";
import { seenAt, seenText } from "../lib/missingText";
import { normalizePhone, prettyPhone } from "../lib/myPeople";
import { nativeShare, shareOrCopy } from "../lib/share";
import { timeAgo } from "../lib/format";
import PageHeader from "../components/shell/PageHeader";
import Sheet from "../components/shell/Sheet";
import { PageSkeleton } from "../components/Skeleton";
import { ConfirmDeleteButton, Message } from "../components/ui";
import { tr, trn } from "../i18n";

const btn = "h-12 rounded-2xl text-[15px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60";
const card = "bg-white border border-slate-200 rounded-[20px] p-4";

function TipSheet({ m, user, onClose }) {
  const [text, setText] = useState("");
  const [phone, setPhone] = useState("");
  const [state, setState] = useState("");
  const [error, setError] = useState("");
  async function send() {
    if (text.trim().length < 5) return setError(tr("Write what you know first."));
    if (phone.trim() && !normalizePhone(phone)) return setError(tr("That phone number doesn't look right."));
    setState("busy");
    setError("");
    try {
      await sendTip(m, user, { text, phone: normalizePhone(phone) });
      setState("sent");
    } catch (err) {
      console.error(err);
      setState("");
      setError(err?.code === "permission-denied" ? tr("You've already sent information about this person. For anything new, call 112.") : tr("It wasn't sent. Check your connection and try again."));
    }
  }
  return (
    <Sheet labelledBy="tip-title" onClose={onClose}>
      <h2 id="tip-title" className="text-xl font-bold pr-8">
        {state === "sent" ? tr("Sent. Thank you.") : tr("What do you know?")}
      </h2>
      {state === "sent" ? (
        <p className="mt-2 text-sm text-slate-600">{tr("The family and our admin can read it. If the person is in front of you now, call 112 too.")}</p>
      ) : (
        <div className="mt-2 space-y-3">
          <p className="text-sm text-slate-600">{tr("Only the family and our admin will read this.")}</p>
          <textarea aria-label={tr("What do you know?")} rows={4} maxLength={LIMITS.tip} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("Where and when you saw them, who they were with")} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500" />
          <input aria-label={tr("Your phone number (if you want them to call you)")} type="tel" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={tr("Your phone number (if you want them to call you)")} className="w-full h-12 rounded-xl border border-slate-300 px-3.5 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500" />
          {error && <Message kind="error">{error}</Message>}
          <button type="button" onClick={send} disabled={state === "busy"} className={`${btn} w-full bg-blue-600 text-white`}>
            {state === "busy" && <Loader2 size={17} className="animate-spin" aria-hidden="true" />}
            {tr("Send")}
          </button>
        </div>
      )}
    </Sheet>
  );
}

function Tips({ m }) {
  const [tips, setTips] = useState(null);
  useEffect(() => {
    let off = false;
    getTips(m.id)
      .then((t) => !off && setTips(t))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [m.id, m.tips]);
  return (
    <section aria-labelledby="tips-title" className={`${card} space-y-3`}>
      <h2 id="tips-title" className="text-base font-bold">
        {tr("What people sent")}
      </h2>
      <p className="flex gap-2 text-[13px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
        <ShieldAlert size={18} className="shrink-0" aria-hidden="true" />
        {tr("Never pay anyone who says they have found them. Ask for proof, meet with the police, and don't go alone.")}
      </p>
      {tips && !tips.length && <p className="text-sm text-slate-600">{tr("Nothing yet. You'll get a notification when someone sends something.")}</p>}
      <ul className="divide-y divide-slate-100">
        {(tips || []).map((t) => (
          <li key={t.id} className="py-2.5">
            <p className="text-sm whitespace-pre-wrap break-words">{t.text}</p>
            <p className="mt-1 text-xs text-slate-500">
              {timeAgo(t.createdAt)}
              {t.phone && (
                <>
                  {" · "}
                  <a href={`tel:+${t.phone}`} className="font-semibold text-blue-700">
                    {prettyPhone(t.phone)}
                  </a>
                </>
              )}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function MissingPersonPage() {
  const { id } = useParams();
  const { user, ready, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [m, setM] = useState(undefined);
  const [photo, setPhoto] = useState("");
  const [tipOpen, setTipOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    if (!ready) return;
    return watchMissing(id, setM, () => setM(null));
  }, [id, ready, user?.uid]);
  const has = Boolean(m?.hasPhoto);
  useEffect(() => {
    if (!has) return;
    let off = false;
    getPhoto(id)
      .then((b) => !off && setPhoto(photoUrl(b)))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [id, has]);

  if (m === undefined) return <PageSkeleton />;
  const shell = "max-w-lg lg:max-w-4xl mx-auto px-4 lg:px-8 pt-[calc(16px+env(safe-area-inset-top))] lg:pt-8 pb-12 space-y-4";
  if (!m)
    return (
      <div className={shell}>
        <PageHeader title="Missing persons" back="/missing" />
        <div className={`${card} text-center`}>
          <p className="font-semibold">{tr("This post has been taken down")}</p>
          <p className="mt-1 text-sm text-slate-600">{tr("The person may have been found, or the family removed it.")}</p>
          <Link to="/missing" className="mt-3 inline-block text-sm font-semibold text-blue-700">
            {tr("See who is missing now")}
          </Link>
        </div>
      </div>
    );

  const own = user?.uid === m.uid;
  const picture = has ? photo || photoUrl(m.thumb) : "";
  const live = m.status === "open";
  const since = Math.max(m.approvedAt?.toMillis?.() || 0, m.renewedAt?.toMillis?.() || 0);
  const askAgain = own && live && since && now - since > MISSING.renewDays * 864e5;
  const act = async (kind, fn, ok) => {
    setBusy(kind);
    setNote(null);
    try {
      await fn();
      if (ok) setNote({ kind: "success", text: ok });
    } catch (err) {
      console.error(err);
      setNote({ kind: "error", text: tr("That didn't work. Check your connection and try again.") });
    } finally {
      setBusy("");
    }
  };
  const message = [`🔴 ${tr("Missing: {0}", nameAge(m))}`, seenText(m), m.text, tr("If you've seen them, call 112 or send what you know here:")].join("\n");
  const share = () =>
    act("share", async () => {
      const r = await shareOrCopy(message, missingUrl(m.id));
      if (r === "copied") setNote({ kind: "success", text: tr("Copied. Paste it anywhere.") });
    });
  const sharePicture = () =>
    act("image", async () => {
      const blob = await missingImage(m, picture, { missing: tr("MISSING"), who: nameAge(m), seen: seenText(m), call: m.phone ? tr("Seen them? Call 112 or {0}", prettyPhone(m.phone)) : tr("Seen them? Call 112"), link: missingUrl(m.id).replace(/^https?:\/\//, "").replace(/\?.*$/, "missing") });
      const file = new File([blob], "missing.png", { type: "image/png" });
      if ((await nativeShare({ text: message, url: missingUrl(m.id), files: [file] })) !== "unavailable") return;
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "missing.png" });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    });

  return (
    <div className={shell}>
      <PageHeader title="Missing person" back="/missing" />
      {m.status === "waiting" && <Message kind="info">{tr("Waiting for approval. Only you and our admin can see this. We'll notify you when it's live.")}</Message>}
      {m.status === "refused" && <Message kind="error">{m.why ? tr("This post wasn't approved: {0}", m.why) : tr("This post wasn't approved.")}</Message>}
      {note && (
        <Message kind={note.kind} onClose={() => setNote(null)}>
          {note.text}
        </Message>
      )}
      {m.status === "found" ? (
        <div className="rounded-[20px] bg-green-50 border border-green-200 p-6 text-center">
          <CircleCheck size={40} className="mx-auto text-green-600" aria-hidden="true" />
          <h1 className="mt-2 text-xl font-bold text-green-900">{tr("{0} has been found", m.name)}</h1>
          <p className="mt-1 text-sm text-green-900/80">{tr("Thank you to everyone who looked out and shared.")}</p>
        </div>
      ) : (
        <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start">
          <div className="rounded-[20px] overflow-hidden bg-slate-200 flex items-center justify-center min-h-[180px]">
            {picture ? <img src={picture} alt={tr("Photo of {0}", m.name)} className="w-full max-h-[460px] object-contain" /> : <UserRound size={64} className="text-slate-400" aria-hidden="true" />}
          </div>
          <div className="space-y-4">
            <section className={`${card} space-y-3`}>
              <div>
                <h2 className="text-2xl font-bold leading-tight">{nameAge(m)}</h2>
                {m.sex && <p className="text-sm text-slate-600">{m.sex === "f" ? tr("Female") : tr("Male")}</p>}
              </div>
              <p className="flex gap-2 text-sm">
                <MapPin size={18} className="shrink-0 text-red-600" aria-hidden="true" />
                {tr("Last seen: {0}", m.place)}
              </p>
              <p className="flex gap-2 text-sm">
                <Clock size={18} className="shrink-0 text-red-600" aria-hidden="true" />
                {seenAt(m)}
              </p>
              <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">{m.text}</p>
              {m.police && <p className="text-[13px] text-slate-600">{tr("Reported to the police: {0}", m.police)}</p>}
            </section>
            {live && (
              <div className="grid grid-cols-2 gap-2.5">
                {!own && (
                  <button type="button" onClick={() => setTipOpen(true)} className={`${btn} col-span-2 bg-blue-600 text-white`}>
                    <MessageSquareText size={18} aria-hidden="true" />
                    {tr("I have information")}
                  </button>
                )}
                <a href="tel:112" className={`${btn} bg-red-600 text-white ${m.phone && !own ? "" : "col-span-2"}`}>
                  <Phone size={17} aria-hidden="true" />
                  {tr("Call 112")}
                </a>
                {m.phone && !own && (
                  <a href={`tel:+${m.phone}`} className={`${btn} border border-slate-300 bg-white`}>
                    <Phone size={17} aria-hidden="true" />
                    {tr("Call the family")}
                  </a>
                )}
                <button type="button" onClick={share} disabled={!!busy} className={`${btn} border border-slate-300 bg-white`}>
                  <Share2 size={17} aria-hidden="true" />
                  {tr("Share")}
                </button>
                <button type="button" onClick={sharePicture} disabled={!!busy} className={`${btn} border border-slate-300 bg-white`}>
                  {busy === "image" ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <ImageDown size={17} aria-hidden="true" />}
                  {tr("Share as picture")}
                </button>
              </div>
            )}
            {live && !own && <p className="text-[13px] text-slate-600">{tr("If you see them, stay calm, keep them in sight if it's safe, and call 112. Don't chase or hold them.")}</p>}
            {own && live && (
              <section className={`${card} space-y-2.5`}>
                {askAgain ? (
                  <>
                    <p className="text-sm">{tr("It's been a while. Is {0} still missing? Without an answer, this post is taken down after 90 days.", m.name)}</p>
                    <button type="button" disabled={!!busy} onClick={() => act("renew", () => stillMissing(m), tr("Thank you. The post stays up."))} className={`${btn} w-full border border-slate-300`}>
                      {tr("Still missing")}
                    </button>
                  </>
                ) : null}
                <button type="button" disabled={!!busy} onClick={() => act("found", () => markFound(m))} className={`${btn} w-full bg-green-600 text-white`}>
                  <CircleCheck size={18} aria-hidden="true" />
                  {tr("They've been found")}
                </button>
                <p className="text-xs text-slate-500">{tr("The photo is deleted straight away, and people nearby are told.")}</p>
              </section>
            )}
          </div>
        </div>
      )}
      {(own || isAdmin) && live && m.tips > 0 && <p className="sr-only">{trn(m.tips, "{0} message", "{0} messages")}</p>}
      {(own || isAdmin) && live && <Tips m={m} />}
      {(own || isAdmin) && (
        <div className="flex flex-wrap gap-2 justify-center">
          {isAdmin && !own && live && (
            <button type="button" disabled={!!busy} onClick={() => act("found", () => markFound(m, user))} className="h-10 px-4 rounded-xl border border-green-300 text-green-800 text-sm font-semibold">
              Mark as found
            </button>
          )}
          <ConfirmDeleteButton label={tr("Take this post down")} confirmLabel={tr("Yes, delete it")} busyLabel={tr("Deleting…")} onConfirm={() => act("delete", async () => { await removeMissing(m); navigate("/missing", { replace: true }); })} />
        </div>
      )}
      {tipOpen && <TipSheet m={m} user={user} onClose={() => setTipOpen(false)} />}
    </div>
  );
}
