// Where small notes appear (tips, "latest version", admin confirmations). Phones: they drop in from
// the top. Desktop: in a part of the page with nothing on it, as near the bottom right corner as
// there is one; in that corner when the page is full.
import { useState } from "react";
import { createPortal } from "react-dom";
import { useIsDesktop } from "../../lib/useIsDesktop";

const SIDEBAR = 264;
const EDGE = 24;
const CONTENT = "a, button, input, select, textarea, p, h1, h2, h3, img, svg, canvas, li, section, article, form, table, [role], .leaflet-container, .bg-white";

// The empty rectangle of this size nearest the bottom right corner, or null when there's none.
// Looks at what's on screen on a 24 px grid.
const CELL = 24;
function findSpot(width, height) {
  const x0 = SIDEBAR + EDGE;
  const cols = Math.floor((document.documentElement.clientWidth - EDGE - x0) / CELL);
  const rows = Math.floor((window.innerHeight - 2 * EDGE) / CELL);
  const w = Math.ceil(width / CELL);
  const h = Math.ceil(height / CELL);
  const right = document.documentElement.clientWidth - EDGE;
  const bottom = window.innerHeight - EDGE;
  // busy[r][c]: is there something at this point? Counted from the bottom right corner.
  const busy = [];
  for (let r = 0; r <= rows; r += 1) {
    busy.push([]);
    for (let c = 0; c <= cols; c += 1) busy[r].push(Boolean(document.elementFromPoint(right - 1 - c * CELL, bottom - 1 - r * CELL)?.closest(CONTENT)));
  }
  const free = (r, c) => {
    for (let i = r; i <= r + h; i += 1) for (let j = c; j <= c + w; j += 1) if (busy[i]?.[j] !== false) return false;
    return true;
  };
  let best = null;
  for (let r = 0; r + h <= rows; r += 1) {
    for (let c = 0; c + w <= cols; c += 1) {
      const far = r * r + c * c;
      if ((!best || far < best.far) && free(r, c)) best = { far, style: { right: EDGE + c * CELL, bottom: EDGE + r * CELL } };
    }
  }
  return best?.style || null;
}

// width, height: about how big the note is on desktop. z: how high it sits.
export default function NoteSpot({ width = 360, height = 170, z = 950, children }) {
  const desktop = useIsDesktop();
  const [spot] = useState(() => (desktop ? findSpot(width, height) : null));
  return createPortal(
    desktop ? (
      <div data-note="" className="fixed flex justify-end" style={{ zIndex: z, maxWidth: width, ...(spot || { right: EDGE, bottom: EDGE }) }}>
        {children}
      </div>
    ) : (
      <div className="fixed-layer fixed top-0 inset-x-0 px-3 pt-[calc(10px+env(safe-area-inset-top))] flex justify-center pointer-events-none" style={{ zIndex: z }}>
        {children}
      </div>
    ),
    document.body,
  );
}
