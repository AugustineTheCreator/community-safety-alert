// Share sheet: a preview of what will be sent, the phone's own share menu (every app),
// a few apps directly, a picture of the report, and copy link.
import { useEffect, useState } from "react";
import { Check, Copy, Download, Image as ImageIcon, Loader2, Mail, MessageSquareText, Pencil, RotateCcw, Share2 } from "lucide-react";
import { useAuth } from "../auth/authContext";
import { canNativeShare, copyLink, inviteImage, logShare, nativeShare, reportImage, shareTargets } from "../lib/share";
import { getCategory } from "../constants/categories";
import Sheet from "./shell/Sheet";
import { tr } from "../i18n";

function Target({ label, bg, children, onClick, href }) {
  const inner = (
    <>
      <span className="h-14 w-14 rounded-2xl flex items-center justify-center text-white text-xl font-extrabold shadow-sm" style={{ background: bg }}>
        {children}
      </span>
      <span className="text-[12px] font-medium text-slate-700 text-center leading-tight">{tr(label)}</span>
    </>
  );
  const cls = "flex flex-col items-center gap-1.5 min-w-0";
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" onClick={onClick} className={cls}>
      {inner}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}

// report: the report being shared (null when sharing the app itself).
// templates: ready messages to choose from ([{ id, label, text }]), e.g. for inviting people.
export default function ShareSheet({ report = null, text, url, title = "Share", templates = null, onClose }) {
  const { user } = useAuth();
  const [image, setImage] = useState(null); // { blob, src }
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState(text);
  const [base, setBase] = useState(text); // the chosen template's text, for "Reset"
  const [editing, setEditing] = useState(false);
  const reportId = report?.id || null;

  useEffect(() => {
    let src = null;
    let cancelled = false;
    (report ? reportImage(report) : inviteImage(url)).then((blob) => {
      if (cancelled || !blob) return;
      src = URL.createObjectURL(blob);
      setImage({ blob, src });
    });
    return () => {
      cancelled = true;
      if (src) URL.revokeObjectURL(src);
    };
    // Draw once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const log = (channel) => logShare(user, channel, reportId);

  const shareImage = async () => {
    if (!image) return;
    const file = new File([image.blob], `safety-alert-${reportId || "app"}.png`, { type: "image/png" });
    const r = await nativeShare({ text: msg, url, files: [file] });
    if (r === "shared") return log("image");
    if (r === "cancelled") return;
    // No sharing of pictures here (most computers): save it instead.
    const a = document.createElement("a");
    a.href = image.src;
    a.download = file.name;
    a.click();
    log("image");
    setNote(tr("Picture saved. Post it to your WhatsApp Status or anywhere else."));
  };

  const cat = report ? getCategory(report.typeValue) : null;
  let host = "";
  try {
    host = new URL(url).host;
  } catch {
    /* keep empty */
  }

  return (
    <Sheet labelledBy="share-title" onClose={onClose}>
      <h2 id="share-title" className="text-xl font-bold pr-8">
        {tr(title)}
      </h2>
      {templates && (
        <div className="mt-3 flex gap-2 overflow-x-auto -mx-1 px-1" role="radiogroup" aria-label={tr("Message")}>
          {templates.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={base === tr(t.text)}
              onClick={() => {
                setBase(tr(t.text));
                setMsg(tr(t.text));
                setEditing(false);
              }}
              className={`h-9 px-3.5 shrink-0 rounded-full border text-[13px] font-semibold ${base === tr(t.text) ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-700"}`}
            >
              {tr(t.label)}
            </button>
          ))}
        </div>
      )}
      {/* Preview: exactly what people will receive. */}
      <div className="mt-3 rounded-2xl border border-slate-200 overflow-hidden bg-slate-50">
        {image ? (
          <img src={image.src} alt={report ? tr("Picture of the report that can be shared") : tr("Picture inviting people to the app")} className="w-full max-h-[260px] object-contain bg-[#F4F6FA]" />
        ) : (
          <div className="h-[180px] flex items-center justify-center text-slate-400">
            <Loader2 size={22} className="animate-spin" aria-hidden="true" />
          </div>
        )}
        <div className="px-3.5 py-3 bg-white border-t border-slate-100">
          <div className="flex items-center justify-between gap-2 mb-1">
            <p className="text-[11px] uppercase tracking-wide text-slate-500">{cat ? `${tr(cat.short)} · ${host}` : tr("Message · {0}", host)}</p>
            {editing ? (
              msg !== base && (
                <button type="button" onClick={() => setMsg(base)} className="text-xs font-semibold text-slate-600 inline-flex items-center gap-1">
                  <RotateCcw size={12} aria-hidden="true" />
                  {tr("Reset")}
                </button>
              )
            ) : (
              <button type="button" onClick={() => setEditing(true)} className="text-xs font-semibold text-blue-700 inline-flex items-center gap-1">
                <Pencil size={12} aria-hidden="true" />
                {tr("Edit")}
              </button>
            )}
          </div>
          {editing ? (
            <textarea
              value={msg}
              onChange={(e) => setMsg(e.target.value.slice(0, 800))}
              rows={5}
              autoFocus
              aria-label={tr("Message to send")}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[14px] leading-snug focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          ) : (
            <p className="text-[13px] text-slate-700 leading-snug whitespace-pre-line max-h-40 overflow-y-auto">{msg}</p>
          )}
          <p className="mt-1.5 text-[13px] text-blue-700 break-all">{url}</p>
        </div>
      </div>
      {canNativeShare() && (
        <button
          type="button"
          onClick={async () => {
            const r = await nativeShare({ text: msg, url });
            if (r === "shared") {
              log("phone");
              onClose();
            }
          }}
          className="mt-4 w-full h-12 rounded-2xl bg-blue-600 text-white font-semibold inline-flex items-center justify-center gap-2"
        >
          <Share2 size={18} aria-hidden="true" />
          {tr("Share to any app")}
        </button>
      )}
      <div className="mt-4 grid grid-cols-4 gap-y-4 gap-x-2">
        {shareTargets(msg, url).map((t) => (
          <Target key={t.id} label={tr(t.label)} bg={t.bg} href={t.href} onClick={() => log(t.id)}>
            {t.icon === "sms" ? <MessageSquareText size={24} aria-hidden="true" /> : t.icon === "mail" ? <Mail size={24} aria-hidden="true" /> : t.glyph}
          </Target>
        ))}
        <Target
          label={copied ? tr("Copied") : tr("Copy")}
          bg={copied ? "#16a34a" : "#334155"}
          onClick={async () => {
            if (await copyLink(msg, url)) {
              setCopied(true);
              log("copy");
              setTimeout(() => setCopied(false), 2000);
            }
          }}
        >
          {copied ? <Check size={24} aria-hidden="true" /> : <Copy size={22} aria-hidden="true" />}
        </Target>
        {image && (
          <Target label={tr("Picture")} bg="#7c3aed" onClick={shareImage}>
            {canNativeShare() ? <ImageIcon size={24} aria-hidden="true" /> : <Download size={24} aria-hidden="true" />}
          </Target>
        )}
      </div>
      {note && <p className="mt-4 text-[13px] text-green-700 text-center">{note}</p>}
      <p className="mt-4 text-[12px] text-slate-500 text-center">
        {tr(
          "The message and link go together to any app. The link opens the {0} with live updates; no account needed to view it.{1}",
          report ? tr("report") : tr("app"),
          image ? tr(" Picture: great for WhatsApp Status.") : "",
        )}
      </p>
    </Sheet>
  );
}
