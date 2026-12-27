// Single source of truth for incident categories, severities and statuses.
// The `value` is what gets stored in Firestore — never change existing values
// (firestore.rules lists them too).
import { whatOf } from "../lib/whatRule";
import {
  CarFront,
  Hourglass,
  BadgeCheck,
  CircleCheckBig,
  Ban,
  CircleHelp,
  Construction,
  Eye,
  Flame,
  HeartPulse,
  ShieldAlert,
  Swords,
  UserSearch,
  Waves,
} from "lucide-react";

export const CATEGORIES = [
  {
    value: "fire",
    help: "House, market or vehicle fire, explosion, gas leak.",
    short: "Fire",
    defaultSeverity: "critical", // used by Quick report and preselected in the full report
    label: "Fire/Explosion",
    icon: Flame,
    colorHex: "#dc2626", // Red
    example: "Burning building, explosion, gas leak",
    includes: ["House, market or vehicle fire", "Explosion or blast", "Gas leak or strong gas smell", "Bush burning near homes"],
    excludes: ["Electric sparks from a fallen power line → Infrastructure hazard"],
  },
  {
    value: "crime",
    help: "Robbery, break-in, phone snatching, vandalism.",
    short: "Crime or theft",
    defaultSeverity: "high", // used by Quick report and preselected in the full report
    label: "Crime/Theft",
    icon: ShieldAlert,
    colorHex: "#f59e0b", // Amber
    example: "Robbery, burglary, pickpocketing, vandalism",
    includes: ["Armed or unarmed robbery", "Break-in or burglary", "Phone snatching, pickpocketing", "Vandalism, fraud in progress"],
    excludes: ["Someone taken against their will → Kidnapping/Missing person", "People acting strangely, no crime yet → Suspicious activity"],
  },
  {
    value: "violence",
    help: "Fights, cult or gang clashes, riots, mob action.",
    short: "Violence",
    defaultSeverity: "high", // used by Quick report and preselected in the full report
    label: "Violence/Unrest",
    icon: Swords,
    colorHex: "#ea580c", // Orange
    example: "Fights, attacks, riots, violent protests",
    includes: ["Physical fights or assaults", "Cult or gang clashes", "Riots or protests turning violent", "Mob action"],
    excludes: ["Peaceful protest blocking a road → Road Accident/Traffic"],
  },
  {
    value: "kidnapping",
    help: "Someone taken by force, or an attempt to take them.",
    short: "Kidnapping / missing",
    tile: "Kidnapping", // in the report form, where a missing person has a form of their own
    defaultSeverity: "critical", // used by Quick report and preselected in the full report
    label: "Kidnapping/Missing person",
    icon: UserSearch,
    colorHex: "#db2777", // Pink
    example: "Someone taken by force, or an attempt",
    includes: ["Someone forced into a vehicle", "Attempted abduction"],
    excludes: ["Someone who hasn't come home → Missing person", "Always also contact the police or emergency services"],
  },
  {
    value: "accident",
    help: "Vehicle, okada or keke crash, road blocked, gridlock.",
    short: "Road accident",
    defaultSeverity: "high", // used by Quick report and preselected in the full report
    label: "Road Accident/Traffic",
    icon: CarFront,
    colorHex: "#2563eb", // Blue
    example: "Crash, road blocked, heavy gridlock",
    includes: ["Vehicle, okada or keke crash", "Pedestrian hit", "Road blocked by a broken-down truck", "Unusual gridlock or road closure"],
    excludes: ["Collapsed bridge or huge pothole → Infrastructure hazard"],
  },
  {
    value: "disaster",
    help: "Flooding, storm damage, erosion or landslide.",
    short: "Flood or storm",
    defaultSeverity: "high", // used by Quick report and preselected in the full report
    label: "Natural Disaster",
    icon: Waves,
    colorHex: "#7c3aed", // Purple
    example: "Flooding, storm damage, erosion",
    includes: ["Flooding or rising water", "Windstorm or rainstorm damage", "Gully erosion or landslide"],
    excludes: ["Building collapse not caused by weather → Infrastructure hazard"],
  },
  {
    value: "medical",
    help: "Someone collapsed, serious injury, labour, poisoning.",
    short: "Medical emergency",
    defaultSeverity: "critical", // used by Quick report and preselected in the full report
    label: "Medical Emergency",
    icon: HeartPulse,
    colorHex: "#16a34a", // Green
    example: "Someone collapsed, injured or needs urgent care",
    includes: ["Person collapsed or unconscious", "Serious injury or heavy bleeding", "Woman in labour needing help", "Suspected poisoning or disease outbreak"],
    excludes: ["Injuries from a crash → Road Accident/Traffic"],
  },
  {
    value: "hazard",
    help: "Collapse, fallen power line, open manhole, burst pipe.",
    short: "Hazard",
    defaultSeverity: "medium", // used by Quick report and preselected in the full report
    label: "Infrastructure hazard",
    icon: Construction,
    colorHex: "#0d9488", // Teal
    example: "Building collapse, fallen power line, open manhole",
    includes: ["Building or wall collapse", "Fallen or sparking power line", "Open drain, manhole or deep pothole", "Damaged bridge or burst pipe"],
    excludes: ["Fire caused by the hazard → Fire/Explosion"],
  },
  {
    value: "suspicious",
    help: "People casing a street, unattended bag, odd-hour visitors.",
    short: "Suspicious activity",
    defaultSeverity: "medium", // used by Quick report and preselected in the full report
    label: "Suspicious activity",
    icon: Eye,
    colorHex: "#475569", // Slate
    example: "Unusual behaviour worth watching, no crime yet",
    includes: ["People watching houses or casing a street", "Unattended bag or vehicle", "Strangers going door to door at odd hours"],
    excludes: ["A crime is happening → Crime/Theft"],
  },
  {
    value: "other",
    help: "Any safety concern that doesn't fit above.",
    short: "Other",
    defaultSeverity: "medium", // used by Quick report and preselected in the full report
    label: "Other",
    icon: CircleHelp,
    colorHex: "#6b7280", // Grey
    example: "Anything that doesn't fit the categories above",
    includes: ["Safety concerns that don't fit any other category"],
    excludes: [],
  },
];

export const CATEGORY_VALUES = CATEGORIES.map((c) => c.value);

export const CATEGORY_BY_VALUE = Object.fromEntries(CATEGORIES.map((c) => [c.value, c]));

// Always returns a category — unknown or missing values fall back to "Other",
// so one malformed document can never crash the dashboard.
export function getCategory(typeValue) {
  return CATEGORY_BY_VALUE[typeValue] || CATEGORY_BY_VALUE.other;
}

// How urgent a report is (stored as `severity`). Older reports without one count as "medium".
export const SEVERITIES = [
  { value: "low", label: "Low", rank: 1, hint: "Minor, no one in immediate danger", className: "bg-gray-100 text-gray-700 border-gray-300" },
  { value: "medium", label: "Medium", rank: 2, hint: "Needs attention soon", className: "bg-yellow-50 text-yellow-800 border-yellow-300" },
  { value: "high", label: "High", rank: 3, hint: "Serious, people could get hurt", className: "bg-orange-50 text-orange-800 border-orange-300" },
  { value: "critical", label: "Critical", rank: 4, hint: "Life in danger right now", className: "bg-red-600 text-white border-red-600" },
];

export const SEVERITY_BY_VALUE = Object.fromEntries(SEVERITIES.map((s) => [s.value, s]));

export function getSeverity(severity) {
  return SEVERITY_BY_VALUE[severity] || SEVERITY_BY_VALUE.medium;
}

// Moderation statuses (stored as `status`). Older reports without one count as "unverified".
export const STATUSES = [
  { value: "unverified", label: "Unverified", icon: Hourglass, className: "bg-gray-100 text-gray-700 border-gray-200" },
  { value: "verified", label: "Verified", icon: BadgeCheck, className: "bg-green-50 text-green-800 border-green-200" },
  { value: "resolved", label: "Resolved", icon: CircleCheckBig, className: "bg-blue-50 text-blue-800 border-blue-200" },
  { value: "false", label: "False report", icon: Ban, className: "bg-red-50 text-red-800 border-red-200" },
];

export const STATUS_BY_VALUE = Object.fromEntries(STATUSES.map((s) => [s.value, s]));

export function getStatus(status) {
  return STATUS_BY_VALUE[status] || STATUS_BY_VALUE.unverified;
}

// True only for real, finite coordinates within valid ranges (0 is allowed).
export function hasValidCoords(coords) {
  if (!coords) return false;
  const { lat, lng } = coords;
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

// What a report is called: "Food poisoning" when that's known, else its type ("Medical emergency").
export const reportTitle = (r) => whatOf(r) || getCategory(r?.typeValue).short;
