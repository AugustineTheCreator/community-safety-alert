// Languages. The English text itself is the key: tr("Send report") looks up the chosen
// language's file (src/i18n/<code>.json, { "Send report": "Send am" }) and falls back to the
// English when a line hasn't been translated yet, so nothing ever shows blank.
//
//   tr("Hello")                         → "Hello" in the chosen language
//   tr("{0} reports today", n)          → numbered gaps are filled in, in the language's own order
//   tr("Tap {0} to send", <b>Send</b>)  → parts can be elements too (returns an array for React)
//
// The choice is saved on the phone and, when signed in, to the account (cloudPrefs.js).
import { Fragment, createElement, isValidElement } from "react";
import { readJson } from "../lib/storage";
import { savePref } from "../lib/cloudPrefs";

export const LANGUAGES = [
  { code: "en", name: "English", native: "English" },
  { code: "pcm", name: "Pidgin", native: "Naija Pidgin" },
  { code: "yo", name: "Yoruba", native: "Yorùbá", beta: true },
  { code: "ha", name: "Hausa", native: "Hausa", beta: true },
  { code: "ig", name: "Igbo", native: "Igbo", beta: true },
];
const KEY = "csa.lang.v1";
// Each language's words are in a few files (kept small enough to upload); they're joined here.
const join = (...parts) => Promise.all(parts).then((ms) => Object.assign({}, ...ms.map((m) => m.default)));
const LOADERS = {
  pcm: () => join(import("./pcm.1.json"), import("./pcm.2.json"), import("./pcm.3.json"), import("./pcm.4.json")),
  yo: () => join(import("./yo.1.json"), import("./yo.2.json"), import("./yo.3.json"), import("./yo.4.json")),
  ha: () => join(import("./ha.1.json"), import("./ha.2.json"), import("./ha.3.json"), import("./ha.4.json")),
  ig: () => join(import("./ig.1.json"), import("./ig.2.json"), import("./ig.3.json"), import("./ig.4.json")),
};

let lang = "en";
let availability = { enabled: true, off: [] }; // from the admins' switch (lib/languageSettings.js)
let dict = {};
const listeners = new Set();

export const currentLanguage = () => lang;
// Languages people can choose now (admins can turn all of them, or single ones, off).
export const languagesOn = () => availability.enabled;
export const availableLanguages = () => (availability.enabled ? LANGUAGES.filter((l) => l.code === "en" || !availability.off.includes(l.code)) : LANGUAGES.filter((l) => l.code === "en"));
const allowed = (code) => availableLanguages().some((l) => l.code === code);
// The admins changed the switch: drop to English if the chosen language is no longer offered,
// and come back to it if it's turned on again (the person's own choice stays saved).
export function setAvailability(a, { switchNow = true } = {}) {
  availability = { enabled: a?.enabled !== false, off: Array.isArray(a?.off) ? a.off : [] };
  if (!switchNow) return;
  const want = savedLanguage();
  const code = allowed(want) ? want : "en";
  if (code !== lang) setLanguage(code, { save: false });
}
export const languageInfo = (code = lang) => LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
export const savedLanguage = () => {
  const v = readJson(KEY, null);
  return LANGUAGES.some((l) => l.code === v) ? v : "en";
};
export function onLanguageChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Loads the language's words and switches to it. save=false when it came from the account.
export async function setLanguage(code, { save = true } = {}) {
  if (!LANGUAGES.some((l) => l.code === code) || !allowed(code)) code = "en";
  const words = code === "en" ? {} : await LOADERS[code]();
  lang = code;
  dict = words;
  try {
    document.documentElement.lang = code === "pcm" ? "pcm" : code;
  } catch {
    /* no document (tests) */
  }
  if (save) savePref("language", code === "en" ? null : code);
  listeners.forEach((fn) => fn(code));
}

// Every line the app can show, for the "help improve the translation" download.
export const allWords = () => Promise.all([import("./catalog.1.json"), import("./catalog.2.json"), import("./catalog.3.json")]).then((parts) => parts.flatMap((p) => p.default));
export const wordsFor = (code) => (code === "en" ? Promise.resolve({}) : LOADERS[code]());

const GAP = /\{(\d+)\}/g;
export function tr(text, ...args) {
  if (typeof text !== "string") return text;
  const out = dict[text] || text;
  if (!args.length) return out;
  if (!args.some((a) => isValidElement(a) || (a !== null && typeof a === "object"))) {
    return out.replace(GAP, (m, i) => (args[i] === undefined || args[i] === null || args[i] === false ? "" : String(args[i])));
  }
  // Some parts are elements: return pieces React can show.
  const pieces = [];
  let last = 0;
  let k = 0;
  out.replace(GAP, (m, i, at) => {
    if (at > last) pieces.push(out.slice(last, at));
    const a = args[i];
    if (a === undefined || a === null || a === false) {
      /* nothing */
    } else if (isValidElement(a)) pieces.push(createElement(Fragment, { key: `p${k++}` }, a));
    else if (Array.isArray(a)) pieces.push(createElement(Fragment, { key: `p${k++}` }, ...a));
    else pieces.push(String(a));
    last = at + m.length;
    return m;
  });
  if (last < out.length) pieces.push(out.slice(last));
  return pieces;
}

// Singular or plural: trn(n, "{0} report", "{0} reports"). {0} is the number; more parts follow.
export const trn = (n, one, other, ...args) => tr(n === 1 ? one : other, n, ...args);
