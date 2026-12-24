/* eslint-disable react-refresh/only-export-components -- pictures only, no screens */
// One set of drawings per season, each from what that season is known for. main: the big picture
// (64 × 64). side: the small one next to it (32 × 32), also what flies out on a tap. deep: the band's
// colour. trim: the line and edge. edge and pattern: names drawn in SeasonArt.jsx.
// move: how the big picture moves along the band. m-… : parts that move in the banner (index.css).
// i: which copy it is along the band, so a row can vary (hat colours, balloons).
const pick = (list, i) => list[i % list.length];
const starPts = (r, n = 5, inner = 0.42) => Array.from({ length: n * 2 }, (_, i) => `${((i % 2 ? r * inner : r) * Math.sin((i * Math.PI) / n)).toFixed(2)},${(-(i % 2 ? r * inner : r) * Math.cos((i * Math.PI) / n)).toFixed(2)}`).join(" ");
const Star = ({ x, y, r, fill = "#FFD35C", n = 5, inner }) => <polygon points={starPts(r, n, inner)} transform={`translate(${x} ${y})`} fill={fill} />;
const Crescent = ({ x, y, s = 1, fill = "#FFD35C" }) => <path transform={`translate(${x} ${y}) scale(${s})`} d="M7 -17 A18 18 0 1 0 17 8 A14.5 14.5 0 1 1 7 -17 Z" fill={fill} />;
const Dots = ({ at, r = 1.6, fill }) => at.map(([x, y], k) => <circle key={k} cx={x} cy={y} r={r} fill={Array.isArray(fill) ? pick(fill, k) : fill} />);

const Horse = () => (
  <>
    <path d="M14 62 C14 44 20 34 24 24 C26 16 32 10 38 9 L40 3 L44 10 C48 14 50 20 54 28 L58 36 C59 41 54 45 49 43 L42 38 C40 46 44 54 46 62 Z" fill="#8A4B22" />
    <path d="M38 9 C28 9 20 18 17 30 C14 42 9 48 8 62 H17 C18 46 22 34 27 25 C30 19 34 14 38 9 Z" fill="#3B1D0C" />
    <circle cx="43" cy="21" r="2.2" fill="#1C0D05" />
    <circle cx="54.5" cy="37" r="1.3" fill="#1C0D05" />
    <path d="M35 13 L50 21 M33 26 L47 37 M40 11 L34 27 M50 22 L46 38" fill="none" stroke="#F4B731" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M23 38 Q32 48 44 47 L45 53 Q30 55 19 46 Z" fill="#D7263D" />
    {[23, 29, 35, 41].map((x, k) => <path key={x} d={`M${x} ${46 + k * 1.5} v7`} stroke={pick(["#F4B731", "#3FC1A5"], k)} strokeWidth="3" strokeLinecap="round" />)}
    <path d="M40 4 q3 -6 9 -3 q-3 5 -8 6 z" fill="#D7263D" />
    <Dots at={[[42, 16], [40, 31]]} r={2} fill="#3FC1A5" />
  </>
);
const EYO_HATS = ["#D7263D", "#F4C531", "#2FA35B", "#8E4EC6", "#111827"];

export const DRAWINGS = {
  // Tree with lights, baubles.
  christmas: {
    deep: "#14532D", trim: "#F5C542", edge: "bulbs", move: "rock", pattern: "stars",
    main: () => (
      <>
        <rect x="28" y="52" width="8" height="9" rx="1.5" fill="#8A5A2B" />
        <path d="M32 8 L46 25 H40 L51 39 H44 L56 54 H8 L20 39 H13 L24 25 H18 Z" fill="#38A857" />
        <path d="M32 8 L46 25 H40 L51 39 H44 L56 54 H32 Z" fill="#2B8C46" />
        <path d="M21 27 Q32 34 43 25 M16 41 Q32 50 48 38" fill="none" stroke="#FDE9A9" strokeWidth="1.8" />
        <g className="m-lights"><Dots at={[[25, 30], [38, 29], [21, 44], [33, 45.5], [44, 41], [18, 51], [47, 50]]} r={2.7} fill={["#EF4444", "#FFD35C", "#60A5FA", "#EF4444", "#FFD35C", "#FFD35C", "#EF4444"]} /></g>
        <g className="m-glow"><Star x={32} y={8} r={7} /></g>
      </>
    ),
    side: (i) => (
      <>
        <path d="M16 0 V8" stroke="#F5C542" strokeWidth="1.5" />
        <rect x="13" y="6" width="6" height="4" rx="1" fill="#F5C542" />
        <circle cx="16" cy="19" r="10" fill={pick(["#EF4444", "#F5C542", "#E8F1FF"], i)} />
        <path d="M6.5 17 Q16 23 25.5 17" fill="none" stroke="#14532D" strokeOpacity=".45" strokeWidth="2.5" />
        <ellipse cx="12.5" cy="14" rx="2" ry="3" fill="#fff" opacity=".55" />
      </>
    ),
  },
  // Midnight fireworks.
  newyear: {
    deep: "#1E1B4B", trim: "#FFD35C", edge: "scallop", move: "pulse", pattern: "stars",
    main: (i) => (
      <g className="m-burst">
        {Array.from({ length: 12 }, (_, k) => (
          <g key={k} transform={`translate(32 30) rotate(${k * 30})`}>
            <path d="M0 -8 V-21" stroke={pick([["#FFD35C", "#FF6B8B"], ["#5EEAD4", "#FFD35C"], ["#FF6B8B", "#93C5FD"]], i)[k % 2]} strokeWidth="3.2" strokeLinecap="round" />
            <circle cy="-26" r="2.2" fill={pick([["#FF6B8B", "#FFD35C"], ["#FFD35C", "#5EEAD4"], ["#93C5FD", "#FF6B8B"]], i)[k % 2]} />
          </g>
        ))}
        <circle cx="32" cy="30" r="3.5" fill="#fff" />
      </g>
    ),
    side: (i) => (i % 2 ? <Star x={16} y={16} r={10} /> : <><path d="M16 30 V16" stroke="#C4B5FD" strokeWidth="2" /><path d="M11 17 V9 L16 2 L21 9 V17 Z" fill="#FF6B8B" /><path d="M11 11 h10" stroke="#fff" strokeWidth="2.5" /></>),
  },
  // Lantern under the crescent.
  ramadan: {
    deep: "#2E2A7A", trim: "#F4C95D", edge: "arches", move: "hang", pattern: "stars",
    main: () => (
      <g className="m-hang">
        <path d="M32 0 V8" stroke="#F4C95D" strokeWidth="2" />
        <circle cx="32" cy="10" r="3" fill="none" stroke="#F4C95D" strokeWidth="2" />
        <path d="M20 24 Q22 14 32 13 Q42 14 44 24 Z" fill="#F4C95D" />
        <path d="M18 24 H46 L49 32 L45 52 H19 L15 32 Z" fill="#7C6BE8" />
        <path d="M24 49 V33 Q32 22 40 33 V49 Z" fill="#FFE9A8" />
        <path className="m-flicker" d="M32 33 q5 6 0 12 q-5 -6 0 -12" fill="#F59E0B" />
        <path d="M18 24 H46 M19 52 H45" stroke="#F4C95D" strokeWidth="3" strokeLinecap="round" />
        <path d="M23 53 H41 L44 60 H20 Z" fill="#F4C95D" />
      </g>
    ),
    side: () => <><Crescent x={15} y={16} s={0.66} fill="#F4C95D" /><Star x={22} y={14} r={4} fill="#fff" /></>,
  },
  // Crescent and star.
  "eid-el-fitr": {
    deep: "#0B5D4B", trim: "#FFD35C", edge: "arches", move: "bob", pattern: "tiles",
    main: () => <><g className="m-rock"><Crescent x={29} y={33} s={1.35} /></g><g className="m-glow"><Star x={45} y={26} r={9} fill="#fff" /></g></>,
    side: (i) => (i % 2 ? <><path d="M5 13 L16 5 L27 13 L16 22 Z" fill="#fff" opacity=".95" /><path d="M16 2 L27 13 L16 30 L5 13 Z" fill="none" stroke="#FFD35C" strokeWidth="2" /></> : <Star x={16} y={16} r={12} n={8} inner={0.6} fill="#5FD3B3" />),
  },
  // The Sallah ram.
  "eid-el-kabir": {
    deep: "#14463A", trim: "#E9B44C", edge: "zigzag", move: "hop", pattern: "tiles",
    main: () => (
      <>
        <path d="M20 26 Q13 62 32 62 Q51 62 44 26 Z" fill="#F7EFDF" />
        <path d="M24 28 Q24 54 32 57 Q40 54 40 28 Z" fill="#E7D8BC" />
        <g className="m-nod"><circle cx="32" cy="18" r="12" fill="#F7EFDF" /><circle cx="23" cy="21" r="7" fill="#F7EFDF" /><circle cx="41" cy="21" r="7" fill="#F7EFDF" />
        {[1, -1].map((d) => <path key={d} transform={`translate(32 0) scale(${d} 1)`} d="M8 18 C20 6 32 18 28 32 C25 42 13 40 14 32 C15 27 21 28 20 32" fill="none" stroke="#C98A3A" strokeWidth="6" strokeLinecap="round" />)}
        <path d="M26 36 q2 -2 4 0 M34 36 q2 -2 4 0" stroke="#3B2A17" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d="M28.5 50 L32 53 L35.5 50 M32 53 V56" fill="none" stroke="#3B2A17" strokeWidth="2" strokeLinecap="round" />
        </g>
      </>
    ),
    side: () => <><Crescent x={15} y={16} s={0.66} fill="#E9B44C" /><Star x={22} y={14} r={4} fill="#fff" /></>,
  },
  // Mosque dome and minarets.
  maulud: {
    deep: "#075E54", trim: "#B6F09C", edge: "scallop", move: "bob", pattern: "tiles",
    main: () => (
      <>
        <path d="M14 34 C14 20 27 18 32 9 C37 18 50 20 50 34 Z" fill="#5FD38D" />
        <g className="m-glow"><path d="M32 9 V3" stroke="#FFD35C" strokeWidth="2.4" /><Crescent x={32} y={2} s={0.18} /></g>
        <rect x="13" y="34" width="38" height="26" fill="#F5F7F0" />
        <path d="M26 60 V48 Q32 38 38 48 V60 Z" fill="#075E54" />
        <path className="m-twinkle" d="M17 52 v-7 q3 -5 6 0 v7 z M41 52 v-7 q3 -5 6 0 v7 z" fill="#5FD38D" />
        {[4, 53].map((x) => <g key={x}><path d={`M${x} 22 L${x + 3.5} 12 L${x + 7} 22 Z`} fill="#5FD38D" /><rect x={x} y="22" width="7" height="38" fill="#F5F7F0" /><path d={`M${x - 1.5} 30 h10`} stroke="#FFD35C" strokeWidth="2.5" /></g>)}
      </>
    ),
    side: () => <Star x={16} y={16} r={13} n={8} inner={0.68} fill="#FFD35C" />,
  },
  // Cross at sunrise, palm fronds.
  easter: {
    deep: "#5B2A86", trim: "#FFC46B", edge: "scallop", move: "bob", pattern: "rays",
    main: () => (
      <>
        <g className="m-lights">{Array.from({ length: 9 }, (_, k) => <path key={k} d="M0 -24 L2.5 -31 H-2.5 Z" transform={`translate(32 48) rotate(${-88 + k * 22})`} fill="#FFC46B" />)}</g>
        <path d="M11 50 A21 21 0 0 1 53 50 Z" fill="#FFC46B" />
        <path d="M0 62 Q16 44 32 46 Q48 44 64 62 Z" fill="#8FD16A" />
        <path d="M28.5 47 V10 H35.5 V47 Z M20 18 H44 V25 H20 Z" fill="#fff" />
      </>
    ),
    side: () => (
      <g transform="rotate(20 16 16)" stroke="#A7E07F" strokeWidth="2.6" strokeLinecap="round" fill="none">
        <path d="M16 31 V3" />{[8, 13, 18, 23].map((y) => <path key={y} d={`M16 ${y + 4} L7 ${y - 3} M16 ${y + 4} L25 ${y - 3}`} />)}
      </g>
    ),
  },
  // Hard hat and tools.
  "workers-day": {
    deep: "#164E8A", trim: "#FFB020", edge: "hazard", move: "rock", pattern: "checks",
    main: () => (
      <>
        <g className="m-knock"><path d="M14 60 L42 36" stroke="#A9703A" strokeWidth="5.5" strokeLinecap="round" /><path d="M36 32 L45 27 L54 38 L46 44 Z" fill="#CBD5E1" /></g>
        <path d="M50 60 L24 37" stroke="#CBD5E1" strokeWidth="5.5" strokeLinecap="round" /><path d="M27 34 a8 8 0 1 0 -9 8 l1 -6 l5 1 z" fill="#CBD5E1" />
        <path d="M12 29 C12 13 22 6 32 6 C42 6 52 13 52 29 Z" fill="#FFB020" />
        <path d="M27 6.5 H37 V22 H27 Z" fill="#FFD27A" /><path d="M7 28 H57 a3 3 0 0 1 0 6 H7 a3 3 0 0 1 0 -6 Z" fill="#F08C00" />
      </>
    ),
    side: () => <>{Array.from({ length: 8 }, (_, k) => <rect key={k} x="13" y="2" width="6" height="8" rx="1.5" fill="#CFE3FA" transform={`rotate(${k * 45} 16 16)`} />)}<circle cx="16" cy="16" r="8" fill="none" stroke="#CFE3FA" strokeWidth="5" /></>,
  },
  // Kite and balloons.
  "childrens-day": {
    deep: "#0B63C5", trim: "#FFD84D", edge: "scallop", move: "bob", pattern: "dots",
    main: (i) => (
      <>
        {[[18, 20, 0], [46, 18, 1], [32, 26, 2]].map(([x, y, k]) => (
          <g key={k} className="m-bob" style={{ animationDelay: `${-k * 0.9}s` }}>
            <path d={`M${x} ${y + 15} Q${(x + 32) / 2} 50 32 61`} fill="none" stroke="#fff" strokeWidth="1.5" opacity=".8" />
            <ellipse cx={x} cy={y} rx="12" ry="14.5" fill={pick(["#FF5D73", "#FFD84D", "#5EE0A0", "#FF9F43"], k + i)} /><path d={`M${x - 3} ${y + 17} l3 -4 l3 4 z`} fill={pick(["#FF5D73", "#FFD84D", "#5EE0A0", "#FF9F43"], k + i)} />
            <ellipse cx={x - 4} cy={y - 5} rx="2.5" ry="4" fill="#fff" opacity=".55" />
          </g>
        ))}
      </>
    ),
    side: (i) => <><path d="M16 1 L26 12 L16 23 L6 12 Z" fill={pick(["#FF9F43", "#FF5D73"], i)} /><path d="M16 1 V23 M6 12 H26" stroke="#fff" strokeWidth="1.5" /><path d="M16 23 q5 3 0 8" fill="none" stroke="#FFD84D" strokeWidth="2" /></>,
  },
  // A dove for 12 June.
  "democracy-day": {
    deep: "#0A6B3C", trim: "#FFFFFF", edge: "bunting", move: "bob", pattern: "rays",
    main: () => (
      <>
        <path d="M6 45 L22 38 Q14 22 20 7 Q32 14 37 28 Q41 21 48 21 L58 26 L50 29 Q50 46 34 48 Q24 49 6 45 Z" fill="#fff" />
        <path className="m-flap" d="M20 7 Q32 14 37 28 Q34 37 25 38 Q14 22 20 7 Z" fill="#D9F2E4" />
        <circle cx="47.5" cy="25" r="1.5" fill="#0A3D24" />
        <path d="M56 27 Q61 35 56 46" fill="none" stroke="#8FE388" strokeWidth="2" strokeLinecap="round" />
        {[[58, 32, 30], [59, 38, 10], [57, 44, -10]].map(([x, y, r]) => <g key={y}><ellipse cx={x + 3} cy={y} rx="3.6" ry="1.8" fill="#8FE388" transform={`rotate(${-r} ${x} ${y})`} /><ellipse cx={x - 4} cy={y + 1} rx="3.6" ry="1.8" fill="#8FE388" transform={`rotate(${r} ${x} ${y})`} /></g>)}
      </>
    ),
    side: () => <><path d="M5 30 V3" stroke="#D9F2E4" strokeWidth="2.5" strokeLinecap="round" /><path d="M6 4 H28 V19 H6 Z" fill="#17A65B" stroke="#fff" /><path d="M13.3 4 H20.7 V19 H13.3 Z" fill="#fff" /></>,
  },
  // The flag, and green-white-green stars.
  "independence-day": {
    deep: "#00733E", trim: "#FFFFFF", edge: "bunting", move: "rock", pattern: "stars",
    main: () => (
      <>
        <path d="M9 62 V5" stroke="#F1F5F9" strokeWidth="4" strokeLinecap="round" /><circle cx="9" cy="5" r="3.5" fill="#FFD35C" />
        <g className="m-wave"><path d="M11 9 Q18 5 26 9 V41 Q18 37 11 41 Z" fill="#1DB46A" /><path d="M26 9 Q34 14 43 10 V42 Q34 46 26 41 Z" fill="#fff" /><path d="M43 10 Q52 5 60 10 V42 Q52 37 43 42 Z" fill="#1DB46A" />
        <path d="M11 9 Q18 5 26 9 Q34 14 43 10 Q52 5 60 10 V42 Q52 37 43 42 Q34 46 26 41 Q18 37 11 41 Z" fill="none" stroke="#fff" strokeWidth="1.5" /></g>
      </>
    ),
    side: (i) => <Star x={16} y={17} r={12} fill={i % 2 ? "#fff" : "#7BE3AC"} />,
  },
  // Ballot box and an inked thumb. No party's colours or signs.
  elections: {
    deep: "#334155", trim: "#A78BFA", edge: "plain", move: "none", pattern: "checks", still: true,
    main: () => (
      <>
        <g className="m-drop"><g transform="rotate(-7 32 18)"><rect x="19" y="3" width="26" height="30" rx="2.5" fill="#fff" /><path d="M25 14 l5 5 l9 -10" fill="none" stroke="#7C3AED" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" /></g></g>
        <path d="M6 28 H58 L55 36 H9 Z" fill="#94A3B8" /><path d="M15 30.5 H49" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" />
        <rect x="9" y="35" width="46" height="26" rx="3" fill="#E2E8F0" /><rect x="9" y="35" width="46" height="5" fill="#CBD5E1" />
        <path d="M22 50 H42 M22 55 H35" stroke="#94A3B8" strokeWidth="2.8" strokeLinecap="round" />
      </>
    ),
    side: () => <g fill="none" stroke="#C4B5FD" strokeWidth="2.2" strokeLinecap="round"><path d="M6 22 V13 A10 10 0 0 1 26 13 V20" /><path d="M10 27 V14 A6 6 0 0 1 22 14 V25" /><path d="M14 30 V14 A2 2 0 0 1 18 14 V29" /></g>,
  },
  // Low sun in the dust, dry leaves.
  harmattan: {
    deep: "#8A5A1C", trim: "#F6D79A", edge: "wave", move: "drift", pattern: "waves",
    main: () => (
      <>
        <circle cx="32" cy="29" r="19" fill="#FFCF70" /><circle cx="32" cy="29" r="13" fill="#FFE3A3" />
        <path className="m-drift" d="M2 34 H40 a6 6 0 1 0 -6 -6 M10 43 H56 M0 52 H34 a5 5 0 1 1 -5 5" fill="none" stroke="#F9EBCB" strokeWidth="5" strokeLinecap="round" />
      </>
    ),
    side: (i) => <g transform={`rotate(${i * 50} 16 16)`}><path d="M3 24 Q4 6 28 5 Q27 27 9 26 Z" fill={pick(["#D98A32", "#E9A94B", "#B7641F"], i)} /><path d="M2 29 L22 11 M12 20 V11 M15 17 L24 18" stroke="#6E3F0F" strokeWidth="1.8" fill="none" /></g>,
  },
  // Feathered carnival headdress.
  "calabar-carnival": {
    deep: "#8E1C6E", trim: "#FFD84D", edge: "feathers", move: "dance", pattern: "dots",
    main: () => (
      <>
        <g className="m-rock">{["#22C7D6", "#FFD84D", "#FF6A3D", "#7DE35A", "#FF6A3D", "#FFD84D", "#22C7D6"].map((c, k) => (
          <g key={k} transform={`translate(32 44) rotate(${-78 + k * 26})`}><path d="M0 0 C-9 -15 -7 -34 0 -41 C7 -34 9 -15 0 0 Z" fill={c} /><path d="M0 -4 V-34" stroke="#fff" strokeWidth="1.3" opacity=".7" /><circle cy="-32" r="3" fill="#8E1C6E" /></g>
        ))}</g>
        <path d="M11 41 Q32 31 53 41 Q54 57 41 56 Q35 55 32 49 Q29 55 23 56 Q10 57 11 41 Z" fill="#FFF3C4" />
        <path d="M17 45 q6 -5 11 1 q-6 5 -11 -1 M47 45 q-6 -5 -11 1 q6 5 11 -1" fill="#5B0F45" />
        <g className="m-glow"><Star x={32} y={39} r={5} fill="#FF3D7F" /></g>
      </>
    ),
    side: (i) => <g transform="rotate(24 16 16)"><path d="M16 31 C4 20 7 6 16 1 C25 6 28 20 16 31 Z" fill={pick(["#22C7D6", "#FF6A3D", "#7DE35A", "#FFD84D"], i)} /><path d="M16 31 V7" stroke="#fff" strokeWidth="1.5" /><circle cx="16" cy="10" r="3.5" fill="#8E1C6E" /></g>,
  },
  // Benin: the Eben (ceremonial sword), coral beads, Ewere leaves.
  igue: {
    deep: "#7F1D1D", trim: "#FF8A65", edge: "beads", move: "rock", pattern: "lattice",
    main: () => (
      <>
        <path d="M5 9 Q32 66 59 9" fill="none" stroke="#5F1212" strokeWidth="9" />
        <g className="m-lights soft">{Array.from({ length: 13 }, (_, k) => { const t = k / 12; return <circle key={k} cx={5 * (1 - t) ** 2 + 64 * t * (1 - t) + 59 * t * t} cy={9 * (1 - t) ** 2 + 132 * t * (1 - t) + 9 * t * t} r="4.2" fill={k % 3 ? "#FF6B4A" : "#FFB199"} />; })}</g>
        <path d="M32 3 C46 5 50 17 43 27 L35 39 H29 L21 27 C14 17 18 5 32 3 Z" fill="#E9B44C" />
        <path d="M32 9 C40 11 42 18 38 25 L32 33 L26 25 C22 18 24 11 32 9 Z" fill="#B87A1E" />
        <Dots at={[[32, 15], [28.5, 20], [35.5, 20], [32, 25]]} r={1.7} fill="#FFE3A3" />
        <rect x="29" y="38" width="6" height="17" rx="2" fill="#E9B44C" /><circle cx="32" cy="58" r="4.5" fill="none" stroke="#E9B44C" strokeWidth="3" />
      </>
    ),
    side: () => <><path d="M16 31 V8" stroke="#4E8F3A" strokeWidth="2.2" />{[[16, 8, 0], [10, 14, -50], [22, 14, 50], [9, 22, -60], [23, 22, 60]].map(([x, y, r], k) => <ellipse key={k} cx={x} cy={y} rx="4" ry="7" fill={k % 2 ? "#6CC551" : "#8FDB74"} transform={`rotate(${r} ${x} ${y})`} />)}</>,
  },
  // The dressed horse, and the kakaki trumpet.
  durbar: {
    deep: "#1E3A8A", trim: "#F4B731", edge: "tassels", move: "canter", pattern: "tiles",
    main: () => <g className="m-canter"><Horse /></g>,
    side: () => <g transform="rotate(-38 16 16)"><path d="M0 14.5 H24 L32 9 V23 L24 17.5 H0 Z" fill="#F4B731" /><path d="M7 13 v6 M14 13 v6" stroke="#D7263D" strokeWidth="3" /></g>,
  },
  // Ijebu: the fringed parasol over the parade, caps in family colours, aso-oke stripes.
  "ojude-oba": {
    deep: "#6B1237", trim: "#F2B84B", edge: "tassels", move: "dance", pattern: "stripes",
    main: () => (
      <g className="m-dance">
        <path d="M32 6 V60" stroke="#F2B84B" strokeWidth="3.5" strokeLinecap="round" /><circle cx="32" cy="5" r="3.5" fill="#F2B84B" />
        <path d="M4 34 C6 16 18 8 32 8 C46 8 58 16 60 34 Z" fill="#E84A7A" />
        <path d="M18 34 C19 18 25 10 32 8 C39 10 45 18 46 34 Z" fill="#FCE7B8" /><path d="M27 34 C27.5 20 29 12 32 8 C35 12 36.5 20 37 34 Z" fill="#1FA08B" />
        <path d="M4 34 H60" stroke="#F2B84B" strokeWidth="3.5" strokeLinecap="round" />
        {[6, 13, 20, 27, 37, 44, 51, 58].map((x, k) => <path key={x} d={`M${x} 36 v6`} stroke={pick(["#F2B84B", "#fff"], k)} strokeWidth="3" strokeLinecap="round" />)}
      </g>
    ),
    side: (i) => { const c = pick([["#1FA08B", "#126B5D"], ["#E84A7A", "#A8264F"], ["#F2B84B", "#B97F1B"], ["#5B8DEF", "#2F5DB8"]], i); return <><path d="M4 27 V15 Q8 5 22 5 Q31 7 28 16 L28 27 Z" fill={c[0]} /><path d="M22 5 Q31 7 28 16 Q20 15 15 8 Z" fill={c[1]} /><path d="M4 23 H28" stroke="#fff" strokeWidth="2.5" strokeDasharray="3 2" /></>; },
  },
  // The calabash and the river.
  "osun-osogbo": {
    deep: "#0E6B75", trim: "#FFD35C", edge: "wave", move: "bob", pattern: "waves",
    main: () => (
      <>
        <g className="m-bob"><path d="M18 17 Q32 5 46 17 Z" fill="#FFE59A" /><path d="M32 11 V6" stroke="#FFD35C" strokeWidth="4" strokeLinecap="round" />
        <path d="M11 19 H53 C54 38 45 47 32 47 C19 47 10 38 11 19 Z" fill="#E8A530" /><path d="M9 18.5 H55" stroke="#FFE59A" strokeWidth="5" strokeLinecap="round" />
        <path d="M13 29 L19 24 L25 29 L32 24 L39 29 L45 24 L51 29" fill="none" stroke="#7A4A0C" strokeWidth="2.6" /><Dots at={[[19, 34], [25.5, 37], [32, 38], [38.5, 37], [45, 34]]} r={1.8} fill="#7A4A0C" /></g>
        <path className="m-drift" d="M0 52 q8 -7 16 0 t16 0 t16 0 t16 0 M0 60 q8 -7 16 0 t16 0 t16 0 t16 0" fill="none" stroke="#8FE3EA" strokeWidth="4" />
      </>
    ),
    side: () => <><path d="M16 21 V31" stroke="#FFD35C" strokeWidth="4" strokeLinecap="round" /><circle cx="16" cy="13" r="12" fill="#FFD35C" /><circle cx="16" cy="13" r="8" fill="none" stroke="#B9791A" strokeWidth="1.8" strokeDasharray="2.5 2" /><circle cx="16" cy="13" r="3" fill="#B9791A" /></>,
  },
  // Yam tubers tied together, and a vine leaf.
  "new-yam": {
    deep: "#3F5B14", trim: "#F2C879", edge: "zigzag", move: "rock", pattern: "leaves",
    main: () => (
      <g className="m-dance">
        {[[-20, 18, "#8A5630"], [20, 46, "#8A5630"], [0, 32, "#A86B3C"]].map(([r, x, c]) => (
          <g key={x} transform={`rotate(${r} ${x} 36)`}>
            <path d={`M${x - 8} 16 Q${x} 8 ${x + 8} 16 Q${x + 12} 38 ${x + 7} 56 Q${x} 63 ${x - 7} 56 Q${x - 12} 38 ${x - 8} 16 Z`} fill={c} />
            <ellipse cx={x} cy="15" rx="6.5" ry="4" fill="#FFF3DC" />
            <path d={`M${x - 5} 27 h4 M${x + 2} 45 h4 M${x - 4} 51 h3 M${x + 3} 24 h3`} stroke="#5C3517" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        ))}
        <path d="M6 34 Q32 42 58 34" fill="none" stroke="#F2C879" strokeWidth="5" strokeLinecap="round" /><path d="M32 38 l-6 8 M32 38 l6 8" stroke="#F2C879" strokeWidth="3.5" strokeLinecap="round" />
      </g>
    ),
    side: () => <><path d="M16 30 C-2 20 3 4 11 5 Q14 6 16 10 Q18 6 21 5 C29 4 34 20 16 30 Z" fill="#9BD14B" /><path d="M16 10 V31 M16 18 L9 12 M16 18 L23 12" stroke="#3F5B14" strokeWidth="1.8" fill="none" /></>,
  },
  // Ife: the beaded crown with its veil.
  olojo: {
    deep: "#312E81", trim: "#F9A8D4", edge: "beads", move: "rock", pattern: "dots",
    main: () => (
      <>
        <path d="M32 3 V10" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M32 8 C38 16 47 28 49 41 H15 C17 28 26 16 32 8 Z" fill="#E5484D" />
        <path d="M27.5 14.5 H36.5 L40 20 H24 Z" fill="#FFD35C" /><path d="M20.5 27 H43.5 L46 33 H18 Z" fill="#38BDF8" />
        <g className="m-lights soft"><Dots at={[[25, 23.5], [32, 23.5], [39, 23.5], [21, 37], [26.5, 37], [32, 37], [37.5, 37], [43, 37]]} r={1.9} fill="#fff" /></g><Dots at={[[24, 30], [32, 30], [40, 30]]} r={1.9} fill="#312E81" />
        <path d="M13 41 H51 V46 H13 Z" fill="#34D399" />
        <g className="m-hang">{[15, 20, 25, 30, 35, 40, 45, 49].map((x, k) => <path key={x} d={`M${x} 48 V${61 - (k % 2) * 2}`} stroke={pick(["#FFD35C", "#fff", "#E5484D", "#38BDF8"], k)} strokeWidth="3" strokeDasharray="0.1 3.9" strokeLinecap="round" />)}</g>
      </>
    ),
    side: () => <Dots r={3.3} fill={["#E5484D", "#FFD35C", "#38BDF8", "#34D399", "#fff", "#F472B6", "#FFD35C", "#38BDF8"]} at={Array.from({ length: 8 }, (_, k) => [16 + 11 * Math.cos((k * Math.PI) / 4), 16 + 11 * Math.sin((k * Math.PI) / 4)])} />,
  },
  // Onitsha: the red cap and eagle feathers, and the ogene bell.
  ofala: {
    deep: "#9F1239", trim: "#FFFFFF", edge: "scallop", move: "rock", pattern: "lattice",
    main: () => (
      <>
        <g className="m-rock">{[[44, 30, 22], [38, 28, 8]].map(([x, y, r]) => <g key={x} transform={`translate(${x} ${y}) rotate(${r})`}><path d="M0 4 C-7 -8 -5 -22 1 -28 C7 -20 7 -8 0 4 Z" fill="#fff" /><path d="M-1 -23 L1 -28 L4 -22 Z" fill="#1F2937" /><path d="M0 4 V-20" stroke="#CBD5E1" strokeWidth="1.5" /></g>)}</g>
        <path d="M8 48 C8 28 18 21 31 21 C47 21 56 30 56 48 Z" fill="#EF2B45" /><path d="M8 48 C8 28 18 21 31 21 C20 26 17 36 18 48 Z" fill="#C4142E" />
        <rect x="5" y="46" width="54" height="10" rx="5" fill="#FFD35C" /><Dots at={[[13, 51], [22, 51], [32, 51], [42, 51], [51, 51]]} r={2.2} fill="#9F1239" />
      </>
    ),
    side: () => <><path d="M10 14 Q16 0 22 14" fill="none" stroke="#FFD35C" strokeWidth="3" /><path d="M7 12 H15 L16 28 Q10 31 3 28 Z" fill="#FFD35C" /><path d="M17 12 H25 L29 28 Q22 31 17 28 Z" fill="#E0A92E" /></>,
  },
  // Kebbi: the big fish, the net and the gourd.
  argungu: {
    deep: "#075985", trim: "#7DD3FC", edge: "wave", move: "swim", pattern: "net",
    main: () => (
      <g className="m-drift">
        <path className="m-tail" d="M46 32 L62 18 V46 Z" fill="#F0A33A" /><path d="M24 17 Q34 5 42 20 Z M26 47 Q32 58 40 45 Z" fill="#F0A33A" />
        <path d="M2 33 Q16 12 36 16 Q46 20 51 32 Q46 45 36 48 Q16 52 2 33 Z" fill="#FFC861" />
        <path d="M2 33 Q16 52 36 48 Q46 45 51 32 Q30 42 2 33 Z" fill="#FFE1A6" />
        <circle cx="13" cy="29" r="3" fill="#1F2937" /><path d="M21 21 Q27 32 21 44" fill="none" stroke="#D9861B" strokeWidth="2.8" />
        <path d="M28 26 q4 4 0 8 M35 24 q4 4 0 8 M34 35 q4 4 0 7 M42 27 q4 4 0 8" fill="none" stroke="#D9861B" strokeWidth="2.2" strokeLinecap="round" />
      </g>
    ),
    side: () => <><path d="M13 6 Q12 1 17 1 Q21 2 19 7 Q21 11 25 14 A10.5 10.5 0 1 1 7 14 Q12 11 13 6 Z" fill="#E9A94B" /><path d="M6 21 H26" stroke="#7A4A0C" strokeWidth="2.2" strokeDasharray="2.5 2" /></>,
  },
  // Lagos: white robes, a hat in each group's colour, the Opambata staff.
  eyo: {
    deep: "#1F2937", trim: "#F8FAFC", edge: "plain", move: "dance", pattern: "stripes",
    main: (i) => {
      const hat = pick(EYO_HATS, i);
      return (
        <>
          <g className="m-tap"><path d="M51 10 V60" stroke="#D6A756" strokeWidth="4.5" strokeLinecap="round" /><path d="M51 16 V56" stroke="#7A4A0C" strokeWidth="1.5" strokeDasharray="3 3" /></g>
          <g className="m-dance"><path d="M29 20 C39 21 42 27 45 35 L53 37 L51 44 L43 44 L47 63 H11 L16 42 C10 40 13 24 29 20 Z" fill="#fff" />
          <path d="M22 16 H37 V28 Q29 33 22 28 Z" fill="#E2E8F0" /><path d="M22 34 Q19 48 18 63 M31 34 V63 M38 38 Q40 50 41 63" fill="none" stroke="#CBD5E1" strokeWidth="1.8" />
          <path d="M20 14 Q20 2 29.5 2 Q39 2 39 14 Z" fill={hat} stroke="#fff" strokeWidth="1.2" /><ellipse cx="29.5" cy="15" rx="18" ry="4.2" fill={hat} stroke="#fff" strokeWidth="1.2" /><path d="M21 11 H38" stroke="#fff" strokeWidth="2" opacity=".85" /></g>
        </>
      );
    },
    side: (i) => <><path d="M8 17 Q8 5 16 5 Q24 5 24 17 Z" fill={pick(EYO_HATS, i + 2)} stroke="#fff" strokeWidth="1.2" /><ellipse cx="16" cy="19" rx="15" ry="4.5" fill={pick(EYO_HATS, i + 2)} stroke="#fff" strokeWidth="1.2" /></>,
  },
};
