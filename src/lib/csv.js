// CSV export (opens in Excel, Google Sheets, Numbers).
// Cells that start with = + - @ are prefixed with ' so a spreadsheet never runs them as
// formulas (protects whoever opens the file from "CSV injection").

function cell(v) {
  if (v === null || v === undefined) return "";
  let s = v instanceof Date ? v.toISOString().replace("T", " ").slice(0, 16) : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// columns: [{ label, value: (row) => any }]
export function toCsv(rows, columns) {
  const lines = [columns.map((c) => cell(c.label)).join(",")];
  for (const r of rows) lines.push(columns.map((c) => cell(c.value(r))).join(","));
  return lines.join("\r\n");
}

export function downloadCsv(name, rows, columns) {
  const csv = "﻿" + toCsv(rows, columns); // BOM so Excel reads accents correctly
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}-${new Date().toLocaleDateString("en-CA")}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const tsDate = (ts) => (ts?.toDate ? ts.toDate() : null);
