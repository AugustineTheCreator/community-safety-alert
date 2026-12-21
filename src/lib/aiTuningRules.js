// How admins steer the AI reader (aiTuning/settings), shared by the app (Admin → News) and the
// news runner (scripts/news/ai.js). No imports, so both can use it.
export const AI_SURE = { min: 0.5, max: 0.95, step: 0.05, default: 0.7 };
export const MAX_INSTRUCTIONS = 1000;

// What the AI may change. All on by default.
export const AI_MAY = [
  { id: "remove", label: "Remove stories that aren't incidents", hint: "Rallies, opinions, statistics, news from other countries." },
  { id: "past", label: "Say an incident is already over", hint: "Rescues, arrests, court cases: kept on record, no live alert." },
  { id: "add", label: "Add incidents the rules missed", hint: "It also looks through the headlines the rules threw out." },
  { id: "kind", label: "Correct the type", hint: "For example Robbery instead of Attack." },
  { id: "place", label: "Correct the place", hint: "Only to a place the story names and the app knows." },
  { id: "join", label: "Join stories about the same incident", hint: "So one incident isn't posted twice." },
];

export function cleanTuning(d) {
  const sure = Number(d?.sure);
  const may = {};
  for (const m of AI_MAY) may[m.id] = d?.may?.[m.id] !== false;
  return {
    sure: sure >= AI_SURE.min && sure <= AI_SURE.max ? Math.round(sure * 100) / 100 : AI_SURE.default,
    instructions: String(d?.instructions || "").trim().slice(0, MAX_INSTRUCTIONS),
    may,
  };
}
