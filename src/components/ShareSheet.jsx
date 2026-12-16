// Share sheet: a preview of what will be sent, the phone's own share menu (every app),
// a few apps directly, a picture of the report, and copy link.
import { useEffect, useState } from "react";
import { Check, Copy, Download, Image as ImageIcon, Loader2, Mail, MessageSquareText, Share2 } from "lucide-react";
import { useAuth } from "../auth/authContext";
import { canNativeShare, copyLink, logShare, nativeShare, reportImage, shareTargets } from "../lib/share";
import { getCategory } from "../constants/categories";
import { placeLabel } from "../lib/format";
import Sheet from "./shell/Sheet";

function Target({ label, bg, children, onClick, href }) {
  const inner = (
    <>
      <span className="h-14 w-14 rounded-2xl flex items-center justify-center text-white text-xl font-extrabold shadow-sm" style={{ background: bg }}>
        {children}
      </span>
      <span className="text-[12px] font-medium text-slate-700 text-center leading-tight">{label}</span>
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
export default function ShareSheet({ report = null, text, url, title = "Share", onClose }) {
  const { user } = useAuth();
  const [image, setImage] = useState(null); // { blob, src }
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState("");
  const reportId = report?.id || null;

  useEffect(() => {
    if (!report) return;
    let src = null;
    let cancelled = false;
    reportImage(report).then((blob) => {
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
    const r = await nativeShare({ text, url, files: [file] });
    if (r === "shared") return log("image");
    if (r === "cancelled") return;
    // No sharing of pictures here (most computers): save it instead.
    const a = document.createElement("a");
    a.href = image.src;
    a.download = file.name;
    a.click();
    log("image");
    setNote("Picture saved. Post it to your WhatsApp Status or anywhere else.");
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
      <h2 id="share-title" className="text-xl font-bold pr-8">{title}</h2>

      {/* Preview: what people will receive. */}
      <div className="mt-3 rounded-2xl border border-slate-200 overflow-hidden bg-slate-50">
        {report ? (
          image ? (
            <img src={image.src} alt="Picture of the report that can be shared" className="w-full max-h-[300px] object-contain bg-[#F4F6FA]" />
          ) : (
            <div className="h-[220px] flex items-center justify-center text-slate-400">
              <Loader2 size={22} className="animate-spin" aria-hidden="true" />
            </div>
          )
        ) : null}
        <div className="px-3.5 py-3 bg-white border-t border-slate-100">
          <p className="text-[11px] uppercase tracking-wide text-slate-500">{host}</p>
          <p className="text-sm font-semibold leading-snug">
            {cat ? `${cat.short} · ${placeLabel(report)}` : "Community Safety Alert"}
          </p>
          <p className="text-[13px] text-slate-600 leading-snug line-clamp-2">{text}</p>
        </div>
      </div>

      {canNativeShare() && (
        <button
          type="button"
          onClick={async () => {
            const r = await nativeShare({ text, url });
            if (r === "shared") {
              log("phone");
              onClose();
            }
          }}
          className="mt-4 w-full h-12 rounded-2xl bg-blue-600 text-white font-semibold inline-flex items-center justify-center gap-2"
        >
          <Share2 size={18} aria-hidden="true" />
          Share to any app
        </button>
      )}

      <div className="mt-4 grid grid-cols-4 gap-y-4 gap-x-2">
        {shareTargets(text, url).map((t) => (
          <Target key={t.id} label={t.label} bg={t.bg} href={t.href} onClick={() => log(t.id)}>
            {t.icon === "sms" ? <MessageSquareText size={24} aria-hidden="true" /> : t.icon === "mail" ? <Mail size={24} aria-hidden="true" /> : t.glyph}
          </Target>
        ))}
        <Target
          label={copied ? "Copied" : "Copy link"}
          bg={copied ? "#16a34a" : "#334155"}
          onClick={async () => {
            if (await copyLink(text, url)) {
              setCopied(true);
              log("copy");
              setTimeout(() => setCopied(false), 2000);
            }
          }}
        >
          {copied ? <Check size={24} aria-hidden="true" /> : <Copy size={22} aria-hidden="true" />}
        </Target>
        {report && (
          <Target label="Picture" bg="#7c3aed" onClick={shareImage}>
            {canNativeShare() ? <ImageIcon size={24} aria-hidden="true" /> : <Download size={24} aria-hidden="true" />}
          </Target>
        )}
      </div>

      {note && <p className="mt-4 text-[13px] text-green-700 text-center">{note}</p>}
      <p className="mt-4 text-[12px] text-slate-500 text-center">
        The link opens the {report ? "report" : "app"} with live updates. No account needed to view it.
      </p>
    </Sheet>
  );
}
