// Notifications in each person's language: the app's own words (src/i18n) plus the sentences only
// notifications use (pushWords.json). What people and news outlets wrote stays as they wrote it.
import { readFileSync } from "node:fs";

const LANGS = ["pcm", "yo", "ha", "ig"];
const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const loaded = {};
function words(lang) {
  if (!LANGS.includes(lang)) return {};
  if (!loaded[lang]) {
    try {
      loaded[lang] = Object.assign({}, ...[1, 2, 3, 4].map((n) => read(`../../src/i18n/${lang}.${n}.json`)), read("./pushWords.json")[lang]);
    } catch (err) {
      console.error(`Words for ${lang} couldn't be read:`, err?.message || err);
      loaded[lang] = {}; // English is better than no notification
    }
  }
  return loaded[lang];
}
// t = wordsIn("yo"); t("Today near {0}: {1} reports", "Home", 3)
export const wordsIn = (lang) => (text, ...args) => (words(lang)[text] || text).replace(/\{(\d+)\}/g, (m, i) => String(args[i] ?? ""));
