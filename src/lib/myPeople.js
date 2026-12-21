// "I'm safe": the people someone tells when they're safe, and the message itself.
// "My people" are saved only on this phone (names and numbers never go to the server).
import { readJson, writeJson } from "./storage";
import { getCategory } from "../constants/categories";
import { placeLabel, timeAgo } from "./format";
import { reportUrl } from "./share";

const KEY = "csa.myPeople.v1";
export const MAX_PEOPLE = 8;

// [{ id, name, phone }]
export function getMyPeople() {
  const list = readJson(KEY, []);
  return Array.isArray(list) ? list.filter((p) => p && p.name && p.phone).slice(0, MAX_PEOPLE) : [];
}
export const saveMyPeople = (list) => writeJson(KEY, list.slice(0, MAX_PEOPLE));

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
    const kind = getCategory(report.typeValue).short.toLowerCase();
    return `I'm safe. There's a report of ${kind} near ${placeLabel(report)} (${timeAgo(report.createdAt).toLowerCase()}), but I'm okay. ${reportUrl(report.id)}`;
  }
  return areaLabel ? `I'm safe. There are urgent reports around ${areaLabel}, but I'm okay.` : "I'm safe, just letting you know I'm okay.";
}

export const whatsappTo = (phone, text) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
// "?&body=" works on both iPhone and Android.
export const smsTo = (phone, text) => `sms:+${phone}?&body=${encodeURIComponent(text)}`;
