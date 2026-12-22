// Which agency confirmed it. Agencies rarely post incidents on their own sites, but outlets quote
// them in almost every story: "the Sector Commander of the FRSC, …, confirmed the crash". When a
// story does, the report says so, and it counts towards automatic verification (verify.js).
const AGENCIES = [
  { id: "FRSC", re: "FRSC|Federal Road Safety Corps?|road safety corps?" },
  { id: "Police", re: "police (?:spokes(?:man|woman|person)|public relations officer|command)|PPRO|commissioner of police|force public relations officer|Nigeria Police Force" },
  { id: "Fire Service", re: "(?:federal|state|lagos|kano) fire (?:and rescue )?service|fire (?:and rescue )?service" },
  { id: "NEMA", re: "NEMA|National Emergency Management Agency" },
  { id: "LASEMA", re: "LASEMA|Lagos State Emergency Management Agency" },
  { id: "SEMA", re: "\\w*SEMA|State Emergency Management Agency" },
  { id: "LASTMA", re: "LASTMA|Lagos State Traffic Management Authority" },
  { id: "NSCDC", re: "NSCDC|Civil Defence" },
  { id: "Army", re: "(?:army|defence headquarters|military) (?:spokes(?:man|woman|person)|public relations)|Defence Headquarters" },
  { id: "NIMASA", re: "NIMASA" },
  { id: "NIWA", re: "NIWA|National Inland Waterways Authority" },
  { id: "NCDC", re: "NCDC|Nigeria Centre for Disease Control" },
  { id: "NSIB", re: "NSIB|Nigerian Safety Investigation Bureau" },
];
// Said it happened, not "police yet to confirm", "could not be reached", "FRSC warns".
const CONFIRMS = "confirm(?:s|ed|ing)?|said in a statement|in a statement|disclosed|told (?:journalists|reporters|newsmen|the News Agency)";
const NOT_YET = /\b(?:yet to|not|no|could ?n[o’']t|unable to|declined to|refused to|awaiting|have yet|has yet)\b[^.]{0,40}\b(?:confirm|comment|respond|react|statement|reached)/i;

export function officialsIn(text) {
  const found = [];
  for (const s of String(text || "").split(/(?<=[.!?])\s+/)) {
    if (NOT_YET.test(s) || !new RegExp(`\\b(?:${CONFIRMS})\\b`, "i").test(s)) continue;
    for (const a of AGENCIES) if (!found.includes(a.id) && new RegExp(`\\b(?:${a.re})\\b`, a.id === "SEMA" ? "" : "i").test(s)) found.push(a.id);
  }
  // "LASEMA" also ends in SEMA.
  return found.filter((x) => x !== "SEMA" || !found.includes("LASEMA")).slice(0, 4);
}
