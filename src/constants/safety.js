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
  { title: "Old reports close by themselves", text: "If nothing new happens on a report for a while (hours for a crash or fire, days for a flood or missing person), it's marked Resolved so the map only shows what's current." },
];

// "Where reports come from": shown on the Safety tab (Reporting) and in the pop-up on news reports.
export const REPORT_SOURCES = [
  { kind: "member", title: "Members", text: "People with an account. Their reports show as from a verified member, and they can confirm or flag others' reports." },
  { kind: "guest", title: "Guests", text: "People without an account can send one emergency quick report a day. These show as \"Unverified guest\"." },
  { kind: "news", title: "From the news", text: "The app also reads Nigerian news sites every 30 minutes and posts emergencies it finds there. These carry a \"From the news\" label." },
];

export const NEWS_EXPLAINER = [
  { title: "Found and posted automatically", text: "Every 30 minutes the app reads trusted Nigerian news sites. Stories about emergencies like kidnappings, fires, floods, crashes and attacks are turned into reports. No person checks each one first, so they appear quickly." },
  { title: "Checked before posting", text: "The app reads each story, and the article itself when it can: what happened, who did it, how many people were hurt or taken, and where. Each story is scored on how clearly it describes an incident, how precise the place is, how recent it is, and how many outlets reported it. Only stories that score high enough are posted as live alerts. Sport, politics talk and statistics are skipped." },
  { title: "Past incidents are kept on record", text: "Stories about something that's already over (victims rescued, arrests, burials) or that happened days ago aren't live alerts, but they're kept as \"Past incident · on record\" so the area's history and statistics are complete. They never send notifications." },
  { title: "Kidnappings are followed up", text: "When later stories say some victims were rescued or released, the report is updated: how many were taken, how many are back, and how many are still held. It's only marked over when everyone is accounted for." },
  { title: "The place may be approximate", text: "News often names only a town or state. Then the map shows a dashed circle instead of an exact pin, and the report says \"Approximate area\"." },
  { title: "Read the full story at the source", text: "The app keeps only the headline and a link, and writes its own short summary. Open the outlet's story for the details. When more outlets report the same incident, they're added to the same report." },
  { title: "Help keep it accurate", text: "If you're there, tap \"Yes, still there\" or \"It's over\". If it's wrong, tap \"This seems false\". Moderators remove wrong news reports, and outlets with many wrong reports count for less." },
];

// How "I'm safe" works: on the Safety tab, in Alerts, and inside the "I'm safe" panel.
export const SAFE_EXPLAINER = [
  { title: "It shows up when something serious is near", text: "When there's a High or Critical report near your area, or an area you watch, an \"I'm safe\" button appears on Home, in Alerts and on the report itself. You can also open it any time from Account → My people." },
  { title: "Your message is written for you", text: "The app writes a short message saying what happened, where, and that you're okay, with a link to the report. You can change the words before sending." },
  { title: "Send it in one tap", text: "Tap WhatsApp or SMS next to each person and your own app opens with the message ready. Or use \"Other apps\" or \"Copy message\". The app never sends anything by itself: you press send." },
  { title: "On a report, you're counted as safe", text: "Tapping \"I'm safe\" on a report also adds you to \"people nearby are safe\", so others can see the area is getting through it. Only the number shows, never your name. Tap Undo to take it back." },
  { title: "Your people follow your account", text: "Save up to 8 people (name and number). When you're signed in, they're saved privately to your account, so they're on every phone you sign in on. Only you can see them. As a guest, they stay on this phone only." },
];

export const ACCOUNT_REASONS = [
  { title: "Your reports are trusted", text: "They show as \"Verified member\". Guest reports show as unverified." },
  { title: "Confirm and flag reports", text: "Only members can confirm what others report or flag false ones." },
  { title: "Hide your name when you need to", text: "Choose \"Hide my name\" on any report. Only moderators can see who posted it." },
  { title: "Keep everything on any phone", text: "Your reports, your area, alert areas and \"My people\" follow you to every phone you sign in on." },
];

// Tip banners: one at most per visit, never while reporting.
export const TIP_BANNERS = [
  ...SAFETY_TIPS.map((t) => ({ id: `safety-${t.id}`, kind: "safety", kicker: `Safety tip · ${t.title}`, title: t.tip.split(". ")[0].replace(/\.$/, ""), body: t.tip.split(". ").slice(1).join(". "), to: "/safety", cta: "More safety tips", icon: t.icon, color: t.color, bg: t.bg })),
  { id: "honest", kind: "honest", kicker: "Report responsibly", title: "Only report what you saw", body: "False reports scare people and get removed. If you're unsure, say so.", to: "/safety?tab=reporting", cta: "How reporting works", icon: ShieldAlert, color: "#B45309", bg: "#FEF3C7" },
  { id: "over", kind: "honest", kicker: "Keep the map accurate", title: "Tap \"It's over\" when it's over", body: "Old reports fade from the map when people say they've ended.", to: "/safety?tab=reporting", cta: "How reporting works", icon: Users, color: "#15803D", bg: "#DCFCE7" },
  { id: "news", kind: "honest", kicker: "From the news", title: "Some reports come from the news", body: "The app posts emergencies it finds in Nigerian news. The place can be approximate.", to: "/safety?tab=reporting", cta: "How news reports work", icon: ShieldAlert, color: "#4338CA", bg: "#E0E7FF" },
  { id: "account", kind: "account", guestOnly: true, kicker: "Why sign in", title: "Make your reports count", body: "Members' reports are trusted, and you can confirm what others share.", to: "/safety?tab=account", cta: "See why", icon: Users, color: "#1D4ED8", bg: "#DBEAFE" },
];
