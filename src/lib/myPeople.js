// "I'm safe": the people someone tells when they're safe, and the message itself.
// "My people" are saved on this phone, and to the person's own account when signed in (see
// cloudPrefs.js), so they show on every phone they sign in on. Only they can read them.
import { useEffect, useState } from "react";
import { readJson } from "./storage";
import { PREFS_EVENT, savePref } from "./cloudPrefs";
import { getCategory } from "../constants/categories";
import { placeLabel, timeAgo } from "./format";
import { reportUrl } from "./share";
import { tr } from "../i18n";

const KEY = "csa.myPeople.v1";
export const MAX_PEOPLE = 8;

// [{ id, name, phone }]
export function getMyPeople() {
  const list = readJson(KEY, []);
  return Array.isArray(list) ? list.filter((p) => p && p.name && p.phone).slice(0, MAX_PEOPLE) : [];
}
export const saveMyPeople = (list) => savePref("myPeople", list.slice(0, MAX_PEOPLE));

// The list, kept up to date when it changes on another phone signed in to the same account.
export function useMyPeople() {
  const [people, setPeople] = useState(getMyPeople);
  useEffect(() => {
    const on = (e) => e.detail?.field === "myPeople" && setPeople(getMyPeople());
    window.addEventListener(PREFS_EVENT, on);
    return () => window.removeEventListener(PREFS_EVENT, on);
  }, []);
  const save = (list) => {
    saveMyPeople(list);
    setPeople(getMyPeople());
  };
  return [people, save];
}

// Nigerian numbers: 0803 123 4567 → 2348031234567; +234… and 234… kept; other countries
// need their + code. Returns digits only, or "" when it can't be a phone number.
export function normalizePhone(raw) {
  const s = String(raw || "").trim();
  let d = s.replace(/[^\d]/g, "");
  if (!d) return "";
  if (s.startsWith("+")) return d.length >= 8 && d.length <= 15 ? d : "";
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = `234${d.slice(1)}`;
  else if (d.length === 10 && /^[789]/.test(d)) d = `234${d}`;
  return d.length >= 10 && d.length <= 15 ? d : "";
}
export const prettyPhone = (digits) => (digits.startsWith("234") && digits.length === 13 ? `0${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9)}` : `+${digits}`);

export function safeMessage(report, areaLabel) {
  if (report) {
    const kind = tr(getCategory(report.typeValue).short).toLowerCase();
    return tr("I'm safe. There's a report of {0} near {1} ({2}), but I'm okay. {3}", kind, placeLabel(report), timeAgo(report.createdAt).toLowerCase(), reportUrl(report.id));
  }
  return areaLabel ? tr("I'm safe. There are urgent reports around {0}, but I'm okay.", tr(areaLabel)) : tr("I'm safe, just letting you know I'm okay.");
}

export const whatsappTo = (phone, text) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
// "?&body=" works on both iPhone and Android.
export const smsTo = (phone, text) => `sms:+${phone}?&body=${encodeURIComponent(text)}`;
