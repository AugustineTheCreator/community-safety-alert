// How many people were killed, hurt, taken…: which of the numbers found in a story to believe. A wrong
// death toll is worse than a missing one, so in this order:
//   1. an exact number in the headline ("Three die, 64 escape")
//   2. what the AI read in the story (ai.js checks that the number is really in the text)
//   3. what the word rules found in the article, only when no AI read it
import { countPeople } from "./understand.js";
import { casualties } from "./pipeline.js";

const VAGUE = /\b(?:several|many|some|scores|dozens?|hundreds?|multiple|others?|a|an)\b/gi;
const KINDS = ["killed", "injured", "abducted", "rescued", "released", "escaped", "missing", "displaced"];
const AI_KINDS = ["killed", "injured", "abducted", "rescued", "released"];
const most = (...list) => Object.fromEntries(KINDS.map((k) => [k, Math.max(0, ...list.map((c) => Number(c?.[k]) || 0))]).filter(([, n]) => n));
const read = (text) => most(countPeople(text), casualties(text));

// Numbers a headline gives exactly. "Several injured" and "gunmen kill trader" aren't exact.
export const exactIn = (headline) => (/\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|twenty|thirty|forty|fifty)\b/i.test(headline || "") ? read(String(headline).replace(VAGUE, " ").replace(/\s+/g, " ")) : {});

// found: what the rules counted in the whole story. ai: the AI's counts, or null when no AI read it.
export function settleNumbers({ title, found, ai = null }) {
  const exact = exactIn(title);
  const loose = read(title);
  const out = {};
  for (const k of KINDS) {
    if (exact[k]) out[k] = exact[k];
    else if (ai && AI_KINDS.includes(k)) out[k] = ai[k] || loose[k] || 0;
    // "64 people escaped… three were killed": a number that belongs to another group.
    else out[k] = found[k] > 2 && KINDS.some((o) => o !== k && exact[o] === found[k]) ? loose[k] || 0 : found[k] || 0;
    if (!out[k]) delete out[k];
  }
  return out;
}

// A headline about more than one incident ("Calabar, Bauchi stampedes: deaths near 40"): its total isn't
// this incident's.
export const aboutSeveral = (title) => /\b(?:stampedes|crashes|explosions|massacres|tragedies|disasters|incidents|kidnappings|abductions)\b|\b(?:recap|round-?up|top stories|so far this|in (?:two|three|\d+) (?:days|weeks|months)|separate (?:attacks|incidents|operations))\b/i.test(title || "");

// Reports saved with a number that belongs to another group, or an age counted as people. Returns the
// right numbers, or null when nothing is wrong.
export function wrongNumbers(headlines, saved = {}) {
  const heads = [headlines].flat().filter(Boolean);
  const exact = most(...heads.map(exactIn));
  const loose = most(...heads.filter((h) => !aboutSeveral(h)).map(read));
  const aged = new Set(heads.flatMap((h) => [...String(h).matchAll(/\b(\d{1,2})[- ]years?[- ]old\b/gi)].map((m) => Number(m[1]))));
  if (heads.some((h) => /\bseven[- ]year[- ]old\b/i.test(h))) aged.add(7);
  const out = { ...saved };
  for (const k of KINDS) {
    const n = Number(saved[k]) || 0;
    if (n < 3 || exact[k] === n || loose[k] === n) continue;
    const borrowed = KINDS.some((o) => o !== k && Number(saved[o]) === n && exact[o] === n);
    if (borrowed || aged.has(n)) out[k] = loose[k] || (aged.has(n) && ["abducted", "rescued"].includes(k) ? 1 : 0);
    if (!out[k]) delete out[k];
  }
  return KINDS.some((k) => (Number(out[k]) || 0) !== (Number(saved[k]) || 0)) ? out : null;
}
