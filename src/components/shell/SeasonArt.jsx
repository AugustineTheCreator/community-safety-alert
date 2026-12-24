// Draws the seasons: the band across the top of Home, the banner on cards (tap it and the season's
// small drawings fly out) and the round badge beside titles. The pictures are in seasonDrawings.jsx.
// Hidden from screen readers; still for people who ask for less motion.
import { useEffect, useRef, useState } from "react";
import { DRAWINGS } from "./seasonDrawings";
import { tr } from "../../i18n";

const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));

// The band's bottom edge, one 40-wide piece, drawn from y = 0 down.
const EDGE = {
  plain: () => null,
  scallop: (d, t) => <><path d="M0 0 a10 9 0 0 0 20 0 a10 9 0 0 0 20 0 Z" fill={d} /><circle cx="10" cy="4" r="1.6" fill={t} /><circle cx="30" cy="4" r="1.6" fill={t} /></>,
  arches: (d, t) => <><path d="M0 0 H40 V9 Q38 2 30 1 Q22 2 20 9 Q18 2 10 1 Q2 2 0 9 Z" fill={d} /><circle cx="20" cy="10" r="1.8" fill={t} /><circle cx="0" cy="10" r="1.8" fill={t} /><circle cx="40" cy="10" r="1.8" fill={t} /></>,
  zigzag: (d, t) => <><path d="M0 0 L10 10 L20 0 L30 10 L40 0 Z" fill={t} /><path d="M0 0 L10 6 L20 0 L30 6 L40 0 Z" fill={d} /></>,
  wave: (d, t) => <><path d="M0 0 H40 V5 Q30 13 20 6 T0 5 Z" fill={t} /><path d="M0 0 H40 V2 Q30 10 20 3 T0 2 Z" fill={d} /></>,
  hazard: (d, t) => <><path d="M0 0 H40 V6 H0 Z" fill={t} />{many(4, (i) => <path key={i} d={`M${i * 10} 6 l5 -6 h5 l-5 6 z`} fill="#1F2937" />)}</>,
  tassels: (d, t) => <><path d="M0 1 H40" stroke={t} strokeWidth="2" />{many(5, (i) => <path key={i} d={`M${i * 8 + 4} 1 v9`} stroke={i % 2 ? "#D7263D" : t} strokeWidth="3.4" strokeLinecap="round" />)}</>,
  beads: (d, t) => many(5, (i) => <circle key={i} cx={i * 8 + 4} cy={i % 2 ? 5 : 3} r="3.3" fill={i % 2 ? "#FFFFFF" : t} stroke={d} strokeWidth=".8" />),
  feathers: () => many(5, (i) => <path key={i} d={`M${i * 8} 0 h8 q0 7 -4 11 q-4 -4 -4 -11 z`} fill={["#22C7D6", "#FFD84D", "#FF6A3D", "#7DE35A", "#FF3D7F"][i]} />),
  bunting: () => many(4, (i) => <path key={i} d={`M${i * 10} 0 h10 l-5 11 z`} fill={i % 2 ? "#FFFFFF" : "#1DB46A"} stroke="#0A6B3C" strokeWidth=".7" />),
  bulbs: () => <><path d="M0 0 Q20 7 40 0" fill="none" stroke="#14532D" strokeWidth="1.6" />{[[5, 2], [15, 4], [25, 4], [35, 2]].map(([x, y], i) => <ellipse key={x} cx={x} cy={y + 4} rx="3" ry="4.4" fill={["#EF4444", "#F5B301", "#2563EB", "#16A34A"][i]} />)}</>,
};

// Faint pattern behind the banner's words, one 40 × 40 tile.
const PATTERN = {
  stars: <path d="M9 4 l1.6 3.6 l3.9 .4 l-2.9 2.6 l.8 3.9 l-3.4 -2 l-3.4 2 l.8 -3.9 l-2.9 -2.6 l3.900 -.4 z M30 26 l1.200 2.6 l2.800 .3 l-2.1 1.9 l.6 2.8 l-2.5 -1.4 l-2.5 1.4 l.6 -2.8 l-2.1 -1.9 l2.800 -.3 z M31 8 h.1 M10 30 h.1" fill="#fff" stroke="#fff" strokeLinecap="round" />,
  dots: <g fill="#fff"><circle cx="10" cy="10" r="4.5" /><circle cx="30" cy="30" r="4.5" /><circle cx="30" cy="10" r="1.8" /><circle cx="10" cy="30" r="1.8" /></g>,
  lattice: <><path d="M0 0 L40 40 M40 0 L0 40" stroke="#fff" strokeWidth="2.5" /><circle cx="20" cy="20" r="4.5" fill="#fff" /><circle r="4.5" fill="#fff" /><circle cx="40" r="4.5" fill="#fff" /><circle cy="40" r="4.5" fill="#fff" /><circle cx="40" cy="40" r="4.5" fill="#fff" /></>,
  tiles: <path d="M20 3 L25 15 L37 20 L25 25 L20 37 L15 25 L3 20 L15 15 Z M0 -7 L7 0 L0 7 M40 -7 L33 0 L40 7 M0 33 L7 40 M40 33 L33 40" fill="none" stroke="#fff" strokeWidth="2" />,
  waves: <path d="M0 10 q10 -9 20 0 t20 0 M0 30 q10 -9 20 0 t20 0" fill="none" stroke="#fff" strokeWidth="3" />,
  stripes: <path d="M4 0 V40 M10 0 V40 M27 0 V40" stroke="#fff" strokeWidth="3" />,
  checks: <path d="M0 0 h20 v20 h-20 z M20 20 h20 v20 h-20 z" fill="#fff" />,
  rays: <path d="M0 40 L40 0 H20 L0 20 Z M40 40 V20 L20 40 Z" fill="#fff" />,
  leaves: <path d="M6 18 Q8 4 22 4 Q21 18 6 18 Z M20 38 Q22 24 36 24 Q35 38 20 38 Z" fill="#fff" />,
  net: <path d="M0 0 Q20 14 40 0 M0 20 Q20 34 40 20 M0 40 L20 7 L40 40 M20 27 V7" fill="none" stroke="#fff" strokeWidth="2" />,
};

const Side = ({ art, i, size }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" className="overflow-visible">
    {art.side(i)}
  </svg>
);

// Loops only play while they're on the screen, to save battery.
function useOnScreen() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.IntersectionObserver) return;
    const io = new IntersectionObserver(([e]) => el.classList.toggle("motion-off", !e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}

// The band: big and small drawings by turns, on the season's colour.
export function SeasonStrip({ look, className = "" }) {
  const art = DRAWINGS[look];
  const ref = useOnScreen();
  if (!art) return null;
  return (
    <div ref={ref} aria-hidden="true" data-season-strip={look} className={`overflow-hidden pointer-events-none select-none ${className}`}>
      <div className="flex items-end pt-1.5 pb-1" style={{ background: art.deep }}>
        {many(18, (i) => (
          <div key={i} className={`shrink-0 w-[98px] items-center justify-evenly ${i > 5 ? "hidden lg:flex" : "flex"}`}>
            <span className={`season-move move-${art.move}`} style={{ animationDelay: `${-(i % 4) * 0.55}s` }}>
              <svg width="44" height="44" viewBox="0 0 64 64" className="overflow-visible">
                {art.main(i)}
              </svg>
            </span>
            <span className="season-sway" style={{ animationDelay: `${-(i % 5) * 0.7}s` }}>
              <Side art={art} i={i} size={24} />
            </span>
          </div>
        ))}
      </div>
      <div className="flex" style={{ height: 12 }}>
        {many(45, (i) => (
          <svg key={i} width="40" height="12" viewBox="0 0 40 12" className={`shrink-0 -mt-0.5 ${art.edge === "bulbs" ? "season-bulbs" : ""} ${i > 14 ? "hidden lg:block" : ""}`}>
            {EDGE[art.edge](art.deep, art.trim)}
          </svg>
        ))}
      </div>
    </div>
  );
}

const calm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// The banner on top of a seasonal card. Tapping the picture sends the small ones flying.
export function SeasonBanner({ look, title, heading: H = "h2", children }) {
  const art = DRAWINGS[look];
  const [burst, setBurst] = useState(0);
  const timer = useRef(null);
  const ref = useOnScreen();
  const play = () => {
    if (calm()) return;
    clearTimeout(timer.current);
    setBurst((n) => n + 1);
    navigator.vibrate?.(12);
    timer.current = setTimeout(() => setBurst(0), 1300);
  };
  if (!art) return <H className="text-[17px] font-bold px-4 pt-4">{title}</H>;
  return (
    <div ref={ref} data-season-banner={look} className="season-live relative overflow-hidden text-white" style={{ background: art.deep }}>
      <svg aria-hidden="true" width="100%" height="100%" className="absolute inset-0 opacity-[.09]">
        <pattern id={`season-${look}`} width="40" height="40" patternUnits="userSpaceOnUse">
          {PATTERN[art.pattern]}
        </pattern>
        <rect width="100%" height="100%" fill={`url(#season-${look})`} />
      </svg>
      <div className="relative flex items-center gap-3 pl-4 pr-11 lg:pr-14 py-3 min-h-[104px] lg:min-h-[116px]">
        <div className="flex-1 min-w-0">
          <H className="text-[19px] lg:text-[22px] font-bold leading-snug text-balance">{title}</H>
          {children}
        </div>
        <button type="button" onClick={play} aria-label={tr("Play the drawing")} className="relative shrink-0 h-[84px] w-[84px] lg:h-[96px] lg:w-[96px] rounded-2xl active:scale-95 transition-transform">
          <svg key={burst} aria-hidden="true" viewBox="0 0 64 64" className={`h-full w-full overflow-visible ${burst ? "season-hop" : ""}`}>
            {art.main(0)}
          </svg>
          {burst > 0 && !art.still && (
            <span key={`b${burst}`} aria-hidden="true" data-season-burst className="absolute left-1/2 top-1/2 pointer-events-none">
              {many(14, (i) => {
                const a = Math.PI * (0.55 + (i / 13) * 1.1);
                const far = 90 + ((i * 53) % 130);
                return (
                  <span key={i} className="season-fly absolute -ml-3 -mt-3" style={{ "--x": `${Math.round(Math.cos(a) * far)}px`, "--y": `${Math.round(-Math.sin(a) * 46 - 14)}px`, "--r": `${(i % 2 ? 1 : -1) * (120 + i * 20)}deg`, animationDelay: `${(i % 4) * 40}ms` }}>
                    <Side art={art} i={i} size={24} />
                  </span>
                );
              })}
            </span>
          )}
        </button>
      </div>
      <div aria-hidden="true" className="h-1" style={{ background: art.trim }} />
    </div>
  );
}

// The round badge beside titles, in the menu and in Admin.
export function SeasonMini({ look, size = 20, className = "" }) {
  const art = DRAWINGS[look];
  if (!art) return null;
  return (
    <span aria-hidden="true" data-season-mini={look} className={`shrink-0 rounded-full inline-flex items-center justify-center ${className}`} style={{ width: size, height: size, background: art.deep }}>
      <svg width={size * 0.7} height={size * 0.7} viewBox="0 0 64 64">
        {art.main(0)}
      </svg>
    </span>
  );
}
