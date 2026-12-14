import { useEffect, useState } from "react";
import { ArrowLeft, Clock, EyeOff, Link2, MapPin, MessageCircle, Navigation, SearchX, Share2 } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { doc, onSnapshot } from "firebase/firestore";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { db } from "../firebase";
import { useAuth } from "../auth/authContext";
import { getCategory, getSeverity, hasValidCoords } from "../constants/categories";
import { formatTime, placeLabel } from "../lib/format";
import { markerIconFor } from "../lib/mapIcons";
import CommunityVotes from "./CommunityVotes";
import { confirmCount } from "../lib/community";
import { CategoryBadge, IconText, Message, SeverityBadge, StatusBadge } from "./ui";

function shareText(report) {
  const cat = getCategory(report.typeValue).label;
  const desc = report.description.length > 140 ? `${report.description.slice(0, 137)}…` : report.description;
  const sev = getSeverity(report.severity);
  const n = confirmCount(report);
  const confirmed = n > 0 ? ` (${n} ${n === 1 ? "person" : "people"} confirmed)` : "";
  return `${cat}${sev.rank >= 3 ? ` (${sev.label})` : ""}: ${desc} — ${placeLabel(report)}${confirmed}`;
}

// One report on its own page, with a link people can share (e.g. on WhatsApp).
export default function ReportPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [report, setReport] = useState(null);
  const [state, setState] = useState("loading"); // "loading" | "ready" | "missing"
  const [notice, setNotice] = useState(null);

  // Live: status changes (e.g. "Verified", "Resolved") show up without a refresh.
  // Hidden or deleted reports aren't readable by the public, so they show as unavailable.
  useEffect(() => {
    return onSnapshot(
      doc(db, "incidents", id),
      (snap) => {
        if (snap.exists()) {
          setReport({ id: snap.id, ...snap.data({ serverTimestamps: "estimate" }) });
          setState("ready");
        } else {
          setState("missing");
        }
      },
      () => setState("missing")
    );
  }, [id]);

  const url = window.location.href.split("?")[0].split("#")[0];

  if (state === "loading") return <p className="text-center text-gray-500 py-12">Loading report…</p>;

  if (state === "missing") {
    return (
      <div className="max-w-xl mx-auto px-2 text-center py-12 space-y-3">
        <SearchX size={48} strokeWidth={1.75} className="mx-auto text-gray-400" aria-hidden="true" />
        <h2 className="text-xl font-bold text-gray-800">This report isn't available</h2>
        <p className="text-gray-600 text-sm">It may have been removed or hidden by moderators.</p>
        <Link to="/dashboard" className="inline-block px-4 py-2 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700">
          See all reports
        </Link>
      </div>
    );
  }

  const meta = getCategory(report.typeValue);
  const text = shareText(report);
  const isMine = Boolean(user && report.userId === user.uid);
  const gps = hasValidCoords(report.coords) ? report.coords : null;

  const nativeShare = async () => {
    try {
      await navigator.share({ title: `Community Safety Alert: ${meta.label}`, text, url });
    } catch {
      /* cancelled */
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setNotice({ kind: "success", text: "Link copied." });
    } catch {
      setNotice({ kind: "error", text: "Couldn't copy automatically. Copy the address from your browser bar." });
    }
  };

  const btn = "px-4 py-2.5 rounded-lg text-sm font-semibold text-center inline-flex items-center justify-center gap-2";

  return (
    <div className="max-w-2xl mx-auto px-2 sm:px-0 space-y-4 pb-12">
      <Link to="/dashboard" className="text-sm text-blue-700 hover:underline inline-flex items-center gap-1">
        <ArrowLeft size={16} aria-hidden="true" />
        All reports
      </Link>

      <article className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="h-2" style={{ background: meta.colorHex }} />
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <CategoryBadge typeValue={report.typeValue} />
            <SeverityBadge severity={report.severity} showAll />
            <StatusBadge status={report.status} showUnverified />
            {report.hidden && (
              <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full border bg-yellow-50 text-yellow-800 border-yellow-200">
                <EyeOff size={13} aria-hidden="true" />
                Hidden from the public
              </span>
            )}
          </div>

          <p className="text-lg text-gray-900 font-medium leading-snug break-words">{report.description}</p>

          <div className="text-sm text-gray-600 space-y-1">
            <p className="font-medium text-gray-800 break-words"><IconText icon={MapPin}>{placeLabel(report)}</IconText></p>
            {report.locationName && report.location !== report.locationName && (
              <p className="text-xs text-gray-500 break-words">{report.location}</p>
            )}
            <p>
              <IconText icon={Clock}>
                Reported {formatTime(report.createdAt)}
                {report.editedAt && <span className="text-gray-400"> · edited</span>}
              </IconText>
            </p>
          </div>

          <CommunityVotes report={report} />

          {gps && (
            <div className="h-56 rounded-xl overflow-hidden border border-gray-100">
              <MapContainer center={[gps.lat, gps.lng]} zoom={15} scrollWheelZoom={false} className="h-full w-full">
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <Marker position={[gps.lat, gps.lng]} icon={markerIconFor(report.typeValue, report.severity)} />
              </MapContainer>
            </div>
          )}

          {notice && <Message kind={notice.kind} onClose={() => setNotice(null)}>{notice.text}</Message>}

          <div className="grid gap-2 sm:grid-cols-2">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`}
              target="_blank"
              rel="noreferrer"
              className={`${btn} bg-green-600 text-white hover:bg-green-700`}
            >
              <MessageCircle size={18} aria-hidden="true" />
              Share on WhatsApp
            </a>
            {typeof navigator.share === "function" ? (
              <button onClick={nativeShare} className={`${btn} bg-blue-600 text-white hover:bg-blue-700`}>
                <Share2 size={18} aria-hidden="true" />
                Share…
              </button>
            ) : (
              <button onClick={copyLink} className={`${btn} bg-blue-600 text-white hover:bg-blue-700`}>
                <Link2 size={18} aria-hidden="true" />
                Copy link
              </button>
            )}
            {typeof navigator.share === "function" && (
              <button onClick={copyLink} className={`${btn} border border-gray-300 text-gray-700 hover:bg-gray-50`}>
                <Link2 size={18} aria-hidden="true" />
                Copy link
              </button>
            )}
            {gps && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${gps.lat},${gps.lng}`}
                target="_blank"
                rel="noreferrer"
                className={`${btn} border border-gray-300 text-gray-700 hover:bg-gray-50`}
              >
                <Navigation size={18} aria-hidden="true" />
                Open in Google Maps
              </a>
            )}
          </div>

          {isMine && (
            <p className="text-sm text-gray-600">
              This is your report.{" "}
              <Link to="/account" className="text-blue-700 font-medium hover:underline">
                Edit or delete it in My Account
              </Link>
            </p>
          )}
        </div>
      </article>

      <p className="text-xs text-gray-500 text-center">
        Reports come from community members and may be unverified. In an emergency call <a href="tel:112" className="underline">112</a>.
      </p>
    </div>
  );
}
