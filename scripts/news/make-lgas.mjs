// Writes src/constants/lgas.json: every LGA (name, state, centre) for the app's area picker.
// Run in scripts/news: node make-lgas.mjs
import fs from "node:fs";
import { getLGAs } from "@some19ice/nigeria-geo-core";
import { STATES } from "../../src/constants/places.js";
const byId = Object.fromEntries(STATES.map((s) => [s.name === "Abuja (FCT)" ? "fct" : s.name.toLowerCase().replace(/\s+/g, "-"), s.name]));
const out = [];
for (const l of getLGAs()) {
  const s = byId[l.stateId];
  if (!s || !l.coordinates) continue;
  out.push([l.name, s, Math.round(l.coordinates.latitude * 1e4) / 1e4, Math.round(l.coordinates.longitude * 1e4) / 1e4]);
}
out.sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
fs.writeFileSync(new URL("../../src/constants/lgas.json", import.meta.url), JSON.stringify(out));
console.log(out.length, "LGAs");
