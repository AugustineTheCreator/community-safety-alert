// The small drawings of each season: a strip along the top of the page and a tiny one beside titles.
// Hand-drawn, light, and hidden from screen readers. They sway a little (not with reduced motion).
const H = 30;
const hang = (key, x, len, child) => (
  <g key={key} transform={`translate(${x} ${len})`}>
    <g className="season-sway" style={{ animationDelay: `${-(x % 7) * 0.6}s` }}>{child}</g>
  </g>
);
const star = (r) => Array.from({ length: 10 }, (_, i) => `${(i % 2 ? r * 0.42 : r) * Math.sin((i * Math.PI) / 5)},${-(i % 2 ? r * 0.42 : r) * Math.cos((i * Math.PI) / 5)}`).join(" ");
const moonPath = "M3.5 -6 A7 7 0 1 0 3.5 6 A5.4 5.4 0 1 1 3.5 -6 Z";
const wire = (color) => <path d="M0 2 Q30 13 60 2 T120 2" fill="none" stroke={color} strokeWidth="1.2" />;

// Each draws one 120-wide piece, repeated across the page.
const PIECE = {
  lights: () => (
    <>
      {wire("#3B6D11")}
      {[[15, 7, "#DC2626"], [30, 8, "#F59E0B"], [45, 7, "#16A34A"], [75, 0, "#F59E0B"], [90, 0, "#DC2626"], [105, 0, "#2563EB"]].map(([x, y, c]) =>
        hang(x, x, x < 60 ? y : 1, <><rect x="-1.6" y="-1" width="3.2" height="3" rx="1" fill="#3B6D11" /><ellipse cy="6" rx="3.4" ry="4.6" fill={c} /></>),
      )}
    </>
  ),
  confetti: () => [[8, 6, "#D4A017", 20], [22, 16, "#2563EB", -30], [37, 5, "#DC2626", 45], [52, 14, "#16A34A", 10], [66, 7, "#9333EA", -20], [81, 17, "#D4A017", 60], [95, 6, "#2563EB", 15], [110, 13, "#DC2626", -45]].map(([x, y, c, r], i) =>
    i % 3 === 0 ? <polygon key={x} transform={`translate(${x} ${y + 3})`} points={star(4.6)} fill={c} /> : <rect key={x} x={x} y={y} width="6" height="3" rx="1.2" fill={c} transform={`rotate(${r} ${x + 3} ${y + 1.5})`} />,
  ),
  lanterns: () =>
    [[18, 6, "#534AB7"], [58, 3, "#C98A12"], [98, 7, "#534AB7"]].map(([x, l, c], i) => (
      <g key={x}>
        <line x1={x} x2={x} y1="0" y2={l} stroke="#8F87D6" />
        {hang(x, x, l, i === 1 ? <path d={moonPath} transform="translate(0 9)" fill="#C98A12" /> : <><path d="M-3 0 h6 l2.5 4 v7 l-2.5 4 h-6 l-2.5 -4 v-7 z" fill={c} /><rect x="-1.6" y="4" width="3.2" height="7" rx="1.6" fill="#FCD97D" /></>)}
      </g>
    )),
  crescents: () =>
    [[14, 5], [44, 9], [74, 4], [104, 9]].map(([x, l], i) => (
      <g key={x}>
        <line x1={x} x2={x} y1="0" y2={l} stroke="#7CC4AC" />
        {hang(x, x, l, i % 2 ? <polygon points={star(5.5)} transform="translate(0 6)" fill="#C98A12" /> : <path d={moonPath} transform="translate(0 7)" fill="#0F6E56" />)}
      </g>
    )),
  palms: () =>
    [10, 50, 90].map((x, i) => (
      <g key={x} transform={`translate(${x} 2) rotate(${i % 2 ? 6 : -6})`}>
        <path d="M0 0 Q14 6 28 20" fill="none" stroke="#5E8F2B" strokeWidth="1.6" />
        {[5, 10, 15, 20].map((k) => <path key={k} d={`M${k} ${k * 0.62} q8 -5 12 -1 M${k} ${k * 0.62} q-2 8 4 11`} fill="none" stroke="#7FB23F" strokeWidth="1.8" strokeLinecap="round" />)}
      </g>
    )),
  bunting: () => (
    <>
      {wire("#0B7A43")}
      {[8, 23, 38, 68, 83, 98].map((x, i) => {
        const y = 2 + 11 * Math.sin(((x % 60) / 60) * Math.PI) * (x < 60 ? 0.52 : -0.05) + (x < 60 ? 0 : 1);
        return hang(x, x + 5, y, <><path d="M-6 0 h12 l-6 13 z" fill={i % 2 ? "#FFFFFF" : "#0B7A43"} stroke="#0B7A43" strokeWidth="0.9" /></>);
      })}
    </>
  ),
  balloons: () =>
    [[14, "#DC2626"], [34, "#2563EB"], [62, "#F59E0B"], [84, "#16A34A"], [106, "#DB2777"]].map(([x, c], i) => (
      <g key={x} transform={`translate(${x} ${i % 2 ? 11 : 8})`}>
        <g className="season-sway">
          <ellipse rx="5" ry="6.2" fill={c} />
          <path d="M0 6 q2 5 -1 11" fill="none" stroke="#94A3B8" strokeWidth="1" />
        </g>
      </g>
    )),
  dust: () => (
    <>
      <path d="M0 8 Q15 3 30 8 T60 8 T90 8 T120 8" fill="none" stroke="#E2C48F" strokeWidth="2" strokeLinecap="round" />
      <path d="M10 15 Q25 10 40 15 T70 15 T100 15" fill="none" stroke="#EAD5AE" strokeWidth="2" strokeLinecap="round" />
      {[[22, 20], [64, 4], [92, 21], [112, 13]].map(([x, y]) => <path key={x} d="M0 0 q5 -5 9 0 q-5 4 -9 0" transform={`translate(${x} ${y}) rotate(${x})`} fill="#B07A2A" />)}
    </>
  ),
  beads: () =>
    [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
      <g key={i} transform={`translate(${i * 15} 0)`}>
        <path d="M0 0 h15 l-7.5 11 z" fill={["#A3391B", "#C98A12", "#0F6E56", "#1E3A8A"][i % 4]} />
        <path d="M4 1.5 h7 l-3.5 5 z" fill="#FBF0DC" />
        <circle cx="7.5" cy="14.5" r="1.9" fill={["#C98A12", "#0F6E56", "#1E3A8A", "#A3391B"][i % 4]} />
      </g>
    )),
};

export function SeasonStrip({ look, className = "" }) {
  const draw = PIECE[look];
  if (!draw) return null;
  // Enough pieces for a wide desktop; the rest is cut off.
  return (
    <div aria-hidden="true" data-season-strip={look} className={`overflow-hidden pointer-events-none select-none flex ${className}`} style={{ height: H }}>
      {Array.from({ length: 16 }, (_, i) => (
        <svg key={i} width="120" height={H} viewBox={`0 0 120 ${H}`} className="shrink-0">
          {draw()}
        </svg>
      ))}
    </div>
  );
}

const MINI = {
  lights: <><path d="M10 3 l6 8 h-3 l4 6 h-14 l4 -6 h-3 z" fill="#3B6D11" /><circle cx="10" cy="3" r="1.8" fill="#F59E0B" /><circle cx="8" cy="13" r="1.3" fill="#DC2626" /><circle cx="12.4" cy="14.6" r="1.3" fill="#FCD34D" /></>,
  confetti: <polygon points={star(8)} transform="translate(10 10)" fill="#D4A017" />,
  lanterns: <path d={moonPath} transform="translate(10 10) scale(1.15)" fill="#534AB7" />,
  crescents: <><path d={moonPath} transform="translate(9 10) scale(1.1)" fill="#0F6E56" /><polygon points={star(3.4)} transform="translate(14 9)" fill="#C98A12" /></>,
  palms: <path d="M3 17 Q9 13 16 3 M7 14 q-4 -3 -3 -6 M10 10 q-3 -3 -2 -6 M9 12 q5 1 7 -2 M12 8 q4 1 6 -2" fill="none" stroke="#5E8F2B" strokeWidth="1.8" strokeLinecap="round" />,
  bunting: <><rect x="2" y="5" width="16" height="10" rx="1.4" fill="#0B7A43" /><rect x="7.3" y="5" width="5.4" height="10" fill="#fff" /></>,
  balloons: <><ellipse cx="7" cy="7.5" rx="4" ry="5" fill="#DC2626" /><ellipse cx="13" cy="9" rx="4" ry="5" fill="#2563EB" /><path d="M7 12.5 L9.5 19 M13 14 L10.5 19" stroke="#94A3B8" /></>,
  dust: <path d="M2 7 h11 a2.5 2.5 0 1 0 -2.5 -2.5 M2 11 h14 M2 15 h9 a2.2 2.2 0 1 1 -2.2 2.2" fill="none" stroke="#B07A2A" strokeWidth="1.8" strokeLinecap="round" />,
  beads: <><path d="M5 3 h10 l-1.6 14 h-6.8 z" fill="#A3391B" /><ellipse cx="10" cy="3.6" rx="5" ry="1.8" fill="#FBF0DC" stroke="#5A1D0B" strokeWidth="0.8" /><path d="M6 7 l8 6 M14 7 l-8 6" stroke="#FCD97D" /></>,
};
export function SeasonMini({ look, size = 20, className = "" }) {
  if (!MINI[look]) return null;
  return (
    <svg aria-hidden="true" data-season-mini={look} width={size} height={size} viewBox="0 0 20 20" className={`shrink-0 ${className}`}>
      {MINI[look]}
    </svg>
  );
}
