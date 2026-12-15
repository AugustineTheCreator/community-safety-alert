// Content for the Safety tab and the tip banners.
import { Car, Droplets, Flame, HeartPulse, Moon, ShieldAlert, Smartphone, Users, Zap, House } from "lucide-react";

export const EMERGENCY_NUMBERS = [
  { number: "112", label: "Emergency, nationwide", note: "Police, fire, ambulance. Free from any phone." },
  { number: "767", label: "Lagos emergency line", note: "Lagos State only. Free." },
];

export const SAFETY_TIPS = [
  { id: "fire", title: "Fire", tip: "Get out, stay out, then call 112. Never go back in for belongings.", icon: Flame, color: "#DC2626", bg: "#FEE2E2" },
  { id: "flood", title: "Flooding", tip: "Never walk or drive through moving floodwater. Water just knee-deep can sweep a car away. Find another route.", icon: Droplets, color: "#7C3AED", bg: "#EDE9FE" },
  { id: "robbery", title: "Robbery", tip: "Don't resist. Your life is worth more than your phone or money. Report once you're safe.", icon: ShieldAlert, color: "#D97706", bg: "#FEF3C7" },
  { id: "road", title: "Road accident", tip: "Turn on hazard lights and move away from traffic before you call. Don't move injured people unless there's fire.", icon: Car, color: "#2563EB", bg: "#DBEAFE" },
  { id: "night", title: "Travelling at night", tip: "Share your live location with someone you trust, and stick to busy, well-lit roads.", icon: Moon, color: "#DB2777", bg: "#FCE7F3" },
  { id: "medical", title: "Medical emergency", tip: "Call 112, check the person is breathing, and stay with them until help arrives.", icon: HeartPulse, color: "#16A34A", bg: "#DCFCE7" },
  { id: "power", title: "Fallen power line", tip: "Stay at least 10 metres away, even if it looks dead. Keep others back and report it.", icon: Zap, color: "#0D9488", bg: "#CCFBF1" },
  { id: "home", title: "At home", tip: "Lock gates early, and agree a code word with family for emergencies.", icon: House, color: "#475569", bg: "#E2E8F0" },
  { id: "scam", title: "Phone scams", tip: "Banks never ask for your PIN or OTP. Hang up and call the number on your card.", icon: Smartphone, color: "#EA580C", bg: "#FFEDD5" },
  { id: "crowd", title: "Crowds and protests", tip: "Stay at the edges, know two ways out, and leave early if the mood changes.", icon: Users, color: "#9333EA", bg: "#F3E8FF" },
];

export const REPORTING_GUIDE = [
  { title: "Only report what you saw or know is true", text: "Rumours spread fear. If you're not sure, say so in the description." },
  { title: "Get to safety first", text: "Report when you're out of danger. Call 112 first if a life is at risk." },
  { title: "Location matters most", text: "A report without the right place can't help anyone. Use your GPS, search, or drop the pin." },
  { title: "Keep it short and factual", text: "What happened, roughly how many people, and what's happening now." },
  { title: "No names, faces or accusations", text: "Don't name or describe private people as suspects. Moderators remove reports that do." },
  { title: "Update it, or say it's over", text: "Add an update if things change. When it's over, tap \"It's over\" so the map stays accurate." },
  { title: "False reports are removed", text: "People can flag reports as false. Moderators remove them, and accounts that post false reports lose access." },
];

export const ACCOUNT_REASONS = [
  { title: "Your reports are trusted", text: "They show as \"Verified member\". Guest reports show as unverified." },
  { title: "Confirm and flag reports", text: "Only members can confirm what others report or flag false ones." },
  { title: "Hide your name when you need to", text: "Choose \"Hide my name\" on any report. Only moderators can see who posted it." },
  { title: "Keep everything on any phone", text: "Your reports and alert areas follow you when you sign in." },
];

// Tip banners: one at most per visit, never while reporting.
export const TIP_BANNERS = [
  ...SAFETY_TIPS.map((t) => ({ id: `safety-${t.id}`, kind: "safety", kicker: `Safety tip · ${t.title}`, title: t.tip.split(". ")[0].replace(/\.$/, ""), body: t.tip.split(". ").slice(1).join(". "), to: "/safety", cta: "More safety tips", icon: t.icon, color: t.color, bg: t.bg })),
  { id: "honest", kind: "honest", kicker: "Report responsibly", title: "Only report what you saw", body: "False reports scare people and get removed. If you're unsure, say so.", to: "/safety?tab=reporting", cta: "How reporting works", icon: ShieldAlert, color: "#B45309", bg: "#FEF3C7" },
  { id: "over", kind: "honest", kicker: "Keep the map accurate", title: "Tap \"It's over\" when it's over", body: "Old reports fade from the map when people say they've ended.", to: "/safety?tab=reporting", cta: "How reporting works", icon: Users, color: "#15803D", bg: "#DCFCE7" },
  { id: "account", kind: "account", guestOnly: true, kicker: "Why sign in", title: "Make your reports count", body: "Members' reports are trusted, and you can confirm what others share.", to: "/safety?tab=account", cta: "See why", icon: Users, color: "#1D4ED8", bg: "#DBEAFE" },
];
