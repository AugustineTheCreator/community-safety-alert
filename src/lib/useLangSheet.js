// The language panel's open/closed state, and the "words to correct" download.
import { useState } from "react";
import { LANGUAGES, allWords, wordsFor } from "../i18n";

// Open/closed, kept for this visit: changing language redraws the page, and the panel should
// still be open afterwards to show the Beta note.
const OPEN_KEY = "csa.langSheet";
export function useLangSheetState() {
  const [open, setOpenState] = useState(() => {
    try {
      return sessionStorage.getItem(OPEN_KEY) === "1";
    } catch {
      return false;
    }
  });
  const setOpen = (v) => {
    try {
      if (v) sessionStorage.setItem(OPEN_KEY, "1");
      else sessionStorage.removeItem(OPEN_KEY);
    } catch {
      /* private mode */
    }
    setOpenState(v);
  };
  return [open, setOpen];
}

// One row per line: where it shows, the English, the current translation, and a column to correct it.
export async function downloadWords(code) {
  const [list, words] = await Promise.all([allWords(), wordsFor(code)]);
  const info = LANGUAGES.find((l) => l.code === code);
  const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [["Where in the app", "English", info.name, "Your correction (leave empty if it's right)"]];
  for (const w of list) rows.push([w.where.join(" / "), w.en, words[w.en] || "", ""]);
  const csv = "\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `community-safety-alert-${info.name.toLowerCase()}-words.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
