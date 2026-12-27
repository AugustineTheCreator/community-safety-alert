import { useMemo } from "react";
import { qrRows } from "../lib/qr";

// A QR code, drawn as one shape so it stays sharp at any size.
export default function QrCode({ text, label, className = "" }) {
  const { d, n } = useMemo(() => {
    const rows = qrRows(text);
    return { n: rows.length + 8, d: rows.map((r, y) => r.map((on, x) => (on ? `M${x + 4} ${y + 4}h1v1h-1z` : "")).join("")).join("") };
  }, [text]);
  return (
    <svg viewBox={`0 0 ${n} ${n}`} role="img" aria-label={label} className={className} shapeRendering="crispEdges">
      <path d={`M0 0h${n}v${n}H0z`} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}
