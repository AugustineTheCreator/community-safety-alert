// The picture shown when a report's link is shared (WhatsApp, Facebook, X…). Drawn here because the
// free link previewer isn't allowed enough computing time to draw. Each run draws the reports that are
// new or changed and saves them in cards/{id}, where only the previewer reads them.
import { fileURLToPath } from "node:url";
import { CARD_VERSION, KINDS, cardFacts, cardSig, cut } from "../../src/lib/cardRule.js";

const DAY = 86400e3;
// The app's own icons (lucide), as shapes.
const ICONS = {
  fire: '<path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/>',
  crime: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  violence: '<path d="m13 19 6-6"/><path d="M14.5 17.5 3.586 6.586A2 2 0 013 5.172V3h2.172a2 2 0 011.414.586L17.5 14.5"/><path d="m14.828 6.172 2.586-2.586A2 2 0 0118.828 3H21v2.172a2 2 0 01-.586 1.414l-2.586 2.586"/><path d="m16 16 4 4"/><path d="m19 21 2-2"/><path d="m5 14 4 4"/><path d="m5 21-2-2"/><path d="M7.5 16.5 4 20"/>',
  kidnapping: '<circle cx="10" cy="7" r="4"/><path d="M10.3 15H7a4 4 0 0 0-4 4v2"/><circle cx="17" cy="17" r="3"/><path d="m21 21-1.9-1.9"/>',
  accident: '<path d="m21 8-2 2-1.5-3.7A2 2 0 0 0 15.646 5H8.4a2 2 0 0 0-1.903 1.257L5 10 3 8"/><path d="M7 14h.01"/><path d="M17 14h.01"/><rect width="18" height="8" x="3" y="10" rx="2"/><path d="M5 18v2"/><path d="M19 18v2"/>',
  disaster: '<path d="M2 12q2.5 2 5 0t5 0 5 0 5 0"/><path d="M2 19q2.5 2 5 0t5 0 5 0 5 0"/><path d="M2 5q2.5 2 5 0t5 0 5 0 5 0"/>',
  medical: '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/><path d="M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>',
  hazard: '<rect x="2" y="6" width="20" height="8" rx="1"/><path d="M17 14v7"/><path d="M7 14v7"/><path d="M17 3v3"/><path d="M7 3v3"/><path d="M10 14 2.3 6.3"/><path d="m14 6 7.7 7.7"/><path d="m8 6 8 8"/>',
  suspicious: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  other: '<circle cx="12" cy="12" r="10"/><path d="M9 9.5a3 2.5 0 016 0c0 2-2 2-3 3.5"/><path d="M12 17h.01"/>',
};
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Close to how wide Inter Bold is, a little generous, so nothing runs off the picture.
const wide = (s) => [...s].reduce((n, c) => n + (/[iljtfI.,;:'’|!()[\] ]/.test(c) ? 0.34 : /[mwMW@%—]/.test(c) ? 0.94 : /[A-Z0-9&]/.test(c) ? 0.7 : 0.6), 0);
export function wrap(text, size, width, max) {
  const lines = [];
  let line = "";
  const words = text.split(" ").filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i];
    if (wide(next) * size <= width || !line) line = next;
    else {
      lines.push(line);
      line = words[i];
      if (lines.length === max) {
        line = "";
        lines[max - 1] = `${lines[max - 1].replace(/[\s,.;:]+$/, "")}…`;
        break;
      }
    }
  }
  if (line) lines.push(line);
  return lines.map((l) => {
    let s = l;
    while (wide(s) * size > width && s.length > 4) s = `${s.slice(0, -2)}…`;
    return s;
  });
}

const FONT = 'font-family="Inter"';
const pill = (x, text, bg, fg) => {
  const w = Math.round(wide(text) * 30 + 44);
  return { w, svg: `<rect x="${x}" y="392" width="${w}" height="58" rx="29" fill="${bg}"/><text x="${x + 22}" y="432" ${FONT} font-weight="700" font-size="30" fill="${fg}">${esc(text)}</text>` };
};
const STATE = { false: ["#fee2e2", "#991b1b"], resolved: ["#dbeafe", "#1e40af"], record: ["#1e293b", "#ffffff"], verified: ["#dcfce7", "#166534"], unverified: ["#f1f5f9", "#334155"] };
const SEV = { Critical: ["#dc2626", "#ffffff"], High: ["#ffedd5", "#9a3412"], Medium: ["#fef9c3", "#854d0e"], Low: ["#f1f5f9", "#334155"] };
const shield = '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.500 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.170 1.17 0 0 1 1.52 0C14.510 3.81 17 5 19 5a1 1 0 0 1 1 1z" fill="#2563eb"/><path d="M12 8v4M12 16h.01" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none"/>';

const frame = (kind, dull, inside) => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<rect width="1200" height="630" fill="#ffffff"/><rect width="330" height="630" fill="${dull ? "#64748b" : KINDS[kind].color}"/>
<circle cx="60" cy="560" r="190" fill="#ffffff" opacity=".08"/><circle cx="300" cy="60" r="130" fill="#ffffff" opacity=".08"/>
<g transform="translate(65 215) scale(8.33)" fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICONS[kind]}</g>
<g transform="translate(382 536) scale(2)">${shield}</g><text x="440" y="572" ${FONT} font-weight="700" font-size="30" fill="#0f172a">Community Safety Alert</text>
${inside}</svg>`;

export function cardSvg(f) {
  const title = f.state === "false" ? `False report: ${f.title}` : f.title;
  const size = wide(title) * 74 <= 760 ? 74 : 58;
  const t = wrap(title, size, 760, 2);
  let y = 64 + size;
  const out = [];
  for (const l of t) {
    out.push(`<text x="382" y="${y}" ${FONT} font-weight="800" font-size="${size}" fill="#0f172a">${esc(l)}</text>`);
    y += size * 1.12;
  }
  for (const l of wrap(f.place, 42, 760, t.length > 1 ? 1 : 2)) {
    out.push(`<text x="382" y="${y}" ${FONT} font-weight="700" font-size="42" fill="#475569">${esc(l)}</text>`);
    y += 50;
  }
  for (const l of wrap(cut(f.text, 220), 31, 830, Math.max(0, Math.floor((388 - y) / 40)))) {
    out.push(`<text x="382" y="${y + 4}" ${FONT} font-weight="500" font-size="31" fill="#475569">${esc(l)}</text>`);
    y += 41;
  }
  let x = 382;
  const over = ["false", "resolved", "record"].includes(f.state);
  for (const p of [!over && f.severity && [f.severity, ...SEV[f.severity]], [f.stateText, ...STATE[f.state]]].filter(Boolean)) {
    const b = pill(x, ...p);
    out.push(b.svg);
    x += b.w + 14;
  }
  out.push(`<text x="382" y="497" ${FONT} font-weight="500" font-size="28" fill="#475569">${esc(wrap([f.day, f.from].filter(Boolean).join(" · "), 28, 800, 1)[0] || "")}</text>`);
  return frame(f.kind, f.state === "false", out.join("\n"));
}

// The plain one for each type, used until a report's own is drawn. Made once: see icons-src/cards.
export const plainSvg = (kind) =>
  frame(kind, false, [...wrap(kind === "other" ? "Safety report" : KINDS[kind].name, 84, 760, 2).map((l, i) => `<text x="382" y="${190 + i * 96}" ${FONT} font-weight="800" font-size="84" fill="#0f172a">${esc(l)}</text>`), `<text x="382" y="432" ${FONT} font-weight="500" font-size="36" fill="#475569">Open the link to see what happened.</text>`].join("\n"));

let tools = null;
export async function drawSvg(svg) {
  if (!tools) {
    const { Resvg } = await import("@resvg/resvg-js");
    const file = (n) => fileURLToPath(import.meta.resolve(`@expo-google-fonts/inter/${n}`));
    tools = { Resvg, font: { loadSystemFonts: false, defaultFontFamily: "Inter", fontFiles: ["500Medium/Inter_500Medium.ttf", "700Bold/Inter_700Bold.ttf", "800ExtraBold/Inter_800ExtraBold.ttf"].map(file) } };
  }
  return new tools.Resvg(svg, { fitTo: { mode: "width", value: 1200 }, font: tools.font }).render().asPng();
}

export function firestoreCardStore({ db, FieldValue, Timestamp }) {
  return {
    // When the last full run was; 0 if the pictures have changed since, so all recent ones are drawn again.
    async since() {
      const s = (await db.doc("meta/cards").get()).data();
      return s?.version === CARD_VERSION ? s.at || 0 : 0;
    },
    saveSince: (at) => db.doc("meta/cards").set({ at, version: CARD_VERSION }),
    // Reports made or changed since then.
    async changed(at) {
      const t = Timestamp.fromMillis(at);
      const got = await Promise.all(["createdAt", "updatedAt"].map((k) => db.collection("incidents").where(k, ">=", t).get()));
      return [...new Map(got.flatMap((s) => s.docs).map((d) => [d.id, { id: d.id, ...d.data() }])).values()];
    },
    async sigs(ids) {
      const out = new Map();
      for (let i = 0; i < ids.length; i += 100) {
        const docs = await db.getAll(...ids.slice(i, i + 100).map((id) => db.doc(`cards/${id}`)), { fieldMask: ["sig"] });
        docs.forEach((d) => d.exists && out.set(d.id, d.data().sig));
      }
      return out;
    },
    save: (id, sig, img) => db.doc(`cards/${id}`).set({ sig, img, at: FieldValue.serverTimestamp() }),
    remove: (id) => db.doc(`cards/${id}`).delete(),
    async removeOld(before) {
      const s = await db.collection("cards").where("at", "<", Timestamp.fromMillis(before)).select().limit(200).get();
      await Promise.all(s.docs.map((d) => d.ref.delete()));
    },
  };
}

// After every run. Most recent first; at most `most` a run, and the rest next time.
export async function cardsOnce({ store, draw = drawSvg, now = Date.now(), most = 400, log = console.log }) {
  const since = Math.max((await store.since()) - 10 * 60e3, now - 30 * DAY);
  const at = (r) => r.createdAt?.toMillis?.() || 0;
  const list = (await store.changed(since)).sort((a, b) => at(b) - at(a));
  const has = await store.sigs(list.map((r) => r.id));
  let drawn = 0;
  let left = 0;
  for (const r of list) {
    if (r.hidden !== false) {
      if (has.has(r.id)) await store.remove(r.id);
      continue;
    }
    const f = cardFacts(r);
    const sig = cardSig(f);
    if (has.get(r.id) === sig) continue;
    if (drawn >= most) {
      left += 1;
      continue;
    }
    await store.save(r.id, sig, await draw(cardSvg(f)));
    drawn += 1;
  }
  if (!left) await store.saveSince(now);
  await store.removeOld(now - 60 * DAY);
  if (drawn || left) log(`Link pictures: ${drawn} drawn${left ? `, ${left} left for the next run` : ""}.`);
  return { drawn, left };
}
