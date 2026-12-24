// Nigeria's festive and holiday periods: when each one is on, how it looks, and its safety tips.
// Hidden until its dates come, then it shows by itself. No imports, so the app and the phone
// notification sender (scripts/news/push.js) share it.
// Dates are Nigerian days, "YYYY-MM-DD". Admins can move or switch off any season (settings/seasons),
// which matters for the ones that follow the moon: the dates here are forecasts.

export const TIPS = {
  daylight: { icon: "car", title: "Travel in daylight", text: "Leave early and try to arrive before dark." },
  rest: { icon: "car", title: "Rest on long trips", text: "Stop every two hours. Don't let a tired driver continue." },
  park: { icon: "bus", title: "Use a known motor park", text: "Don't enter cars that pick people by the road. Send the plate number to someone you trust." },
  frsc: { icon: "phone", title: "Road emergency: call 122", text: "122 is the Road Safety line (FRSC). 112 also works from any phone." },
  goback: { icon: "car", title: "Heading back?", text: "Roads are busy after the holidays. Leave early and rest on the way." },
  knockouts: { icon: "flame", title: "Leave out knockouts and bangers", text: "The police have warned against them. They cause burns and fires, and people mistake them for gunshots." },
  lockup: { icon: "house", title: "Going away? Secure your home", text: "Lock every door, turn off gas and sockets, and ask a neighbour you trust to keep watch." },
  postlater: { icon: "phone", title: "Post your trip later", text: "Don't show online that your house is empty. Share the photos when you're back." },
  scams: { icon: "shield", title: "Watch for fake sellers", text: "If a price looks too good, don't pay first. Never share your PIN or OTP." },
  cooking: { icon: "flame", title: "Cooking for many people?", text: "Don't leave the fire alone, and don't overfill the pan with oil." },
  generator: { icon: "zap", title: "Keep generators outside", text: "Never run one indoors or near a window. The fumes can kill while people sleep." },
  crowd: { icon: "users", title: "In a crowd", text: "Stay near the edges, know two ways out, and leave early if it gets too tight." },
  children: { icon: "users", title: "Out with children?", text: "Put your phone number in their pocket, and agree where to meet if you lose each other." },
  cash: { icon: "shield", title: "Carry less cash", text: "Keep your phone and money out of sight in markets, parks and at ATMs." },
  drink: { icon: "car", title: "Don't drink and drive", text: "Plan how you'll get home before the party starts." },
  water: { icon: "waves", title: "At the beach or river", text: "Watch children all the time, and don't swim where nobody else does." },
  boat: { icon: "waves", title: "Going by boat?", text: "Wear a life jacket, don't enter a full boat, and don't travel by boat at night." },
  lateprayer: { icon: "moon", title: "Out late for prayers?", text: "Go and come back in a group, and use roads with light." },
  bush: { icon: "flame", title: "Don't burn bush or refuse", text: "Dry wind carries fire quickly to homes and farms." },
  dust: { icon: "car", title: "Dusty road?", text: "Slow down, turn on your headlights and keep more space from the car in front." },
  dryair: { icon: "wind", title: "Dry, dusty air", text: "Cover your nose outside and drink water. Keep your inhaler close if you have asthma." },
  sockets: { icon: "zap", title: "Don't overload sockets", text: "Turn off irons, heaters and lights before you sleep or go out." },
  sahur: { icon: "flame", title: "Cooking before dawn?", text: "Stay with the fire until you finish, and turn off the gas before you rest." },
  sunset: { icon: "car", title: "Take care around sunset", text: "People are hurrying home to break their fast. Slow down and give way." },
  fasting: { icon: "heart", title: "Fasting with a health condition?", text: "Ask your doctor how to fast safely. Call 112 if someone collapses." },
  prayerground: { icon: "users", title: "At the prayer ground", text: "Arrive early, park where you can leave easily, and report any bag left alone." },
  ram: { icon: "shield", title: "Buying a ram?", text: "Use a market you know, carry little cash, and don't overload the vehicle." },
  knives: { icon: "heart", title: "Keep knives away from children", text: "Keep children back while animals are being slaughtered, and store knives safely after." },
  closed: { icon: "map", title: "Expect closed roads", text: "Check your route before you leave, and give yourself more time." },
  horses: { icon: "users", title: "Watching the horses?", text: "Stand behind the barriers and hold children's hands." },
  masks: { icon: "users", title: "When masquerades are out", text: "Give them space, respect local customs, and keep children close." },
  calm: { icon: "heart", title: "Keep it peaceful", text: "Walk away from arguments, and from any crowd that turns angry." },
  rumours: { icon: "phone", title: "Check before you share", text: "Don't forward messages you can't confirm. Only INEC announces election results." },
  voting: { icon: "users", title: "Going out to vote?", text: "Go with people you know, carry only what you need, and leave if trouble starts." },
  movement: { icon: "map", title: "Movement may be restricted", text: "Roads can close on election day. Check official announcements before you travel." },
};

// ---- Days ----
const DAY = 864e5;
export const lagosDay = (t = Date.now()) => new Date(t + 36e5).toISOString().slice(0, 10);
const at = (d) => Date.parse(`${d}T00:00:00Z`);
const add = (d, n) => new Date(at(d) + n * DAY).toISOString().slice(0, 10);
const fixed = (from, to) => (y) => [[`${y}-${from}`, `${to < from ? y + 1 : y}-${to}`]];

export function easterSunday(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${y}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`;
}

// Forecast first days (Umm al-Qura calendar). Nigeria's can be a day later, after the moon is seen.
const MOON = {
  2027: { ramadan: ["2027-02-08"], fitr: ["2027-03-09"], kabir: ["2027-05-16"], maulud: ["2027-08-14"] },
  2028: { ramadan: ["2028-01-28"], fitr: ["2028-02-26"], kabir: ["2028-05-05"], maulud: ["2028-08-03"] },
  2029: { ramadan: ["2029-01-16"], fitr: ["2029-02-14"], kabir: ["2029-04-24"], maulud: ["2029-07-24"] },
  2030: { ramadan: ["2030-01-05", "2030-12-26"], fitr: ["2030-02-04"], kabir: ["2030-04-13"], maulud: ["2030-07-13"] },
  2031: { ramadan: ["2031-12-16"], fitr: ["2031-01-24"], kabir: ["2031-04-02"], maulud: ["2031-07-02"] },
};
const moon = (what, from, to) => (y) => (MOON[y]?.[what] || []).map((d) => [add(d, from), add(d, to)]);
const both = (...fns) => (y) => fns.flatMap((f) => f(y));

// ---- The seasons ----
// Each one's drawings are in seasonDrawings.jsx, by id. rank: which one shows when two are on. states: only for
// people whose area is there. travel: offer "I'm travelling". note: for Admin.
const GREEN = { accent: "#3B6D11", soft: "#EAF3DE", ink: "#27500A" };
const FLAG = { accent: "#0B7A43", soft: "#E3F5EA", ink: "#0A4A2A" };
const NIGHT = { accent: "#534AB7", soft: "#EEEDFE", ink: "#26215C" };
const GOLD = { accent: "#9A5B08", soft: "#FBF0DC", ink: "#5B3503" };
const TEAL = { accent: "#0F6E56", soft: "#E1F5EE", ink: "#04342C" };

export const SEASONS = [
  { id: "christmas", name: "Christmas", title: "Merry Christmas. Celebrate safely.", color: GREEN, rank: 60, travel: true, push: true, on: fixed("12-15", "12-26"), tips: ["daylight", "knockouts", "lockup", "frsc", "scams", "cooking", "park", "crowd", "postlater", "generator"] },
  { id: "newyear", name: "New Year", title: "Happy New Year. Start it safely.", color: { accent: "#4338A5", soft: "#ECEBFD", ink: "#231E63" }, rank: 60, travel: true, push: true, on: fixed("12-27", "01-04"), tips: ["goback", "drink", "lateprayer", "knockouts", "frsc", "rest", "water", "crowd", "generator"] },
  { id: "ramadan", name: "Ramadan", title: "Ramadan Kareem. Stay safe this month.", color: NIGHT, rank: 50, push: true, moon: true, on: (y) => (MOON[y]?.ramadan || []).map((d) => [d, add(d, 27)]), tips: ["sahur", "sunset", "lateprayer", "fasting", "crowd", "cash"] },
  { id: "eid-el-fitr", name: "Eid-el-Fitr", title: "Eid Mubarak. Celebrate safely.", color: TEAL, rank: 60, travel: true, push: true, moon: true, on: moon("fitr", -1, 3), tips: ["prayerground", "daylight", "cooking", "children", "frsc", "lockup", "crowd"] },
  { id: "eid-el-kabir", name: "Eid-el-Kabir", title: "Barka da Sallah. Celebrate safely.", color: { accent: "#1E6B50", soft: "#E6F2EA", ink: "#123D2E" }, rank: 60, travel: true, push: true, moon: true, on: moon("kabir", -4, 3), tips: ["ram", "prayerground", "cooking", "knives", "daylight", "frsc", "children"] },
  { id: "maulud", name: "Maulud", title: "Happy Maulud. Celebrate safely.", color: { accent: "#0B7468", soft: "#E0F4F1", ink: "#063F39" }, rank: 55, moon: true, on: moon("maulud", 0, 2), tips: ["crowd", "closed", "children", "lateprayer"] },
  { id: "easter", name: "Easter", title: "Happy Easter. Celebrate safely.", color: { accent: "#7A4A9E", soft: "#F4ECFA", ink: "#3F2057" }, rank: 60, travel: true, push: true, on: (y) => [[add(easterSunday(y), -3), add(easterSunday(y), 1)]], tips: ["daylight", "water", "boat", "crowd", "frsc", "lockup", "lateprayer"] },
  { id: "workers-day", name: "Workers' Day", title: "Happy Workers' Day. Stay safe out there.", color: { accent: "#185FA5", soft: "#E6F1FB", ink: "#0B2F57" }, rank: 40, on: fixed("05-01", "05-01"), tips: ["crowd", "closed", "daylight"] },
  { id: "childrens-day", name: "Children's Day", title: "Happy Children's Day. Keep them safe.", color: { accent: "#185FA5", soft: "#E6F1FB", ink: "#042C53" }, rank: 45, push: true, on: fixed("05-26", "05-27"), tips: ["children", "water", "crowd", "closed"] },
  { id: "democracy-day", name: "Democracy Day", title: "Happy Democracy Day, Nigeria.", color: FLAG, rank: 45, push: true, on: fixed("06-10", "06-12"), tips: ["crowd", "calm", "closed", "daylight"] },
  { id: "independence-day", name: "Independence Day", title: "Happy Independence Day, Nigeria.", color: FLAG, rank: 55, push: true, on: fixed("09-28", "10-02"), tips: ["crowd", "closed", "children", "knockouts", "daylight", "frsc"] },
  // Neutral: no party colours, no names. Dates from INEC's calendar (inecnigeria.org/elections/calendar).
  { id: "elections", name: "Elections", title: "Election period. Stay safe and peaceful.", color: { accent: "#5B4B9A", soft: "#EFEFF5", ink: "#1E293B" }, rank: 90, push: true, on: (y) => (y === 2027 ? [["2027-01-11", "2027-01-18"], ["2027-02-01", "2027-02-07"]] : []), tips: ["calm", "movement", "rumours", "voting", "crowd"], note: "INEC's dates for 2027. Move them here if INEC changes them." },
  { id: "harmattan", name: "Harmattan", title: "Harmattan is here. Watch for fire and dust.", color: GOLD, rank: 10, on: fixed("12-01", "02-28"), tips: ["bush", "dust", "dryair", "sockets", "generator"] },
  // Local festivals: only for people whose area is in these states.
  { id: "calabar-carnival", name: "Calabar Carnival", color: { accent: "#A21C7C", soft: "#FCE9F6", ink: "#5B0F45" }, local: true, states: ["Cross River"], on: fixed("12-20", "12-31"), tips: ["closed", "crowd", "children", "cash"] },
  { id: "igue", name: "Igue Festival", color: { accent: "#A32020", soft: "#FCEAE6", ink: "#5C1313" }, local: true, states: ["Edo"], on: fixed("12-20", "12-31"), tips: ["closed", "masks", "crowd"] },
  { id: "durbar", name: "Durbar", color: { accent: "#1E40AF", soft: "#E8EEFC", ink: "#172554" }, local: true, moon: true, states: ["Kano", "Katsina", "Kaduna", "Kwara", "Kebbi", "Sokoto", "Bauchi"], on: both(moon("fitr", 0, 3), moon("kabir", 0, 3)), tips: ["horses", "closed", "crowd", "children"] },
  { id: "ojude-oba", name: "Ojude Oba", color: { accent: "#9B1B50", soft: "#FBE9F0", ink: "#541030" }, local: true, moon: true, states: ["Ogun"], on: moon("kabir", 1, 3), tips: ["horses", "closed", "crowd", "cash"] },
  { id: "osun-osogbo", name: "Osun-Osogbo Festival", color: { accent: "#0E6B75", soft: "#E2F4F5", ink: "#083F45" }, local: true, states: ["Osun"], on: fixed("08-01", "08-20"), tips: ["water", "closed", "crowd", "cash"], note: "Held in August; set the exact days when they're announced." },
  { id: "new-yam", name: "New Yam Festival", color: { accent: "#4D7017", soft: "#F0F5E1", ink: "#2E420E" }, local: true, states: ["Anambra", "Enugu", "Imo", "Abia", "Ebonyi"], on: fixed("08-01", "08-31"), tips: ["masks", "closed", "crowd", "cooking"], note: "Each town picks its own day, mostly in August." },
  { id: "olojo", name: "Olojo Festival", color: { accent: "#4338A5", soft: "#EEEDFB", ink: "#28246B" }, local: true, states: ["Osun"], on: fixed("09-20", "10-05"), tips: ["closed", "crowd", "masks"], note: "Late September or early October; set the exact days when they're announced." },
  { id: "ofala", name: "Ofala Festival", color: { accent: "#B01A41", soft: "#FDE9ED", ink: "#640D26" }, local: true, states: ["Anambra"], on: fixed("10-05", "10-16"), tips: ["closed", "crowd", "cash"], note: "Usually October; set the exact days when they're announced." },
  { id: "argungu", name: "Argungu Fishing Festival", color: { accent: "#0B6A9E", soft: "#E3F2FB", ink: "#063D5C" }, local: true, states: ["Kebbi"], on: () => [], tips: ["water", "crowd", "closed"], note: "No regular date: it stays hidden until you set one." },
  { id: "eyo", name: "Eyo Festival", color: { accent: "#374151", soft: "#F1F3F6", ink: "#1F2937" }, local: true, states: ["Lagos"], on: () => [], tips: ["closed", "masks", "crowd"], note: "Not held every year: it stays hidden until you set dates." },
];
const BY_ID = new Map(SEASONS.map((s) => [s.id, s]));
export const seasonById = (id) => BY_ID.get(id) || null;

const DATE = /^20\d\d-\d\d-\d\d$/;
export const DEFAULT_SEASON_SETTINGS = { enabled: true, off: [], dates: {} };
export function cleanSeasonSettings(d) {
  const dates = {};
  for (const [id, r] of Object.entries(d?.dates && typeof d.dates === "object" ? d.dates : {}))
    if (BY_ID.has(id) && DATE.test(r?.from) && DATE.test(r?.to) && r.from <= r.to && at(r.to) - at(r.from) <= 100 * DAY) dates[id] = { from: r.from, to: r.to };
  return { enabled: d?.enabled !== false, off: Array.isArray(d?.off) ? d.off.filter((x) => BY_ID.has(x)) : [], dates };
}

// When a season is on around this day: the dates an admin set, for as long as they're not a year old,
// else its own. [{ from, to }], soonest first.
export function seasonRanges(s, day, settings = DEFAULT_SEASON_SETTINGS) {
  const y = Number(day.slice(0, 4));
  const own = [y - 1, y, y + 1].flatMap((n) => s.on(n)).map(([from, to]) => ({ from, to }));
  const set = settings.dates?.[s.id];
  if (!set) return own;
  // The admin's dates replace the ones within two months of them; next year's stay.
  return [...own.filter((r) => Math.abs(at(r.from) - at(set.from)) > 60 * DAY), { ...set, set: true }].sort((a, b) => (a.from < b.from ? -1 : 1));
}
export const rangeOn = (s, day, settings) => seasonRanges(s, day, settings).find((r) => r.from <= day && day <= r.to) || null;
export const nextRange = (s, day, settings) => seasonRanges(s, day, settings).find((r) => r.to >= day) || null;

// What shows on this day: the main season, and a local festival in the person's state.
export function seasonsOn(day, settings = DEFAULT_SEASON_SETTINGS, state = "") {
  if (!settings.enabled) return { main: null, local: null };
  const on = SEASONS.filter((s) => !settings.off.includes(s.id) && rangeOn(s, day, settings));
  const main = on.filter((s) => !s.local).sort((a, b) => b.rank - a.rank)[0] || null;
  const local = on.find((s) => s.local && s.states.includes(state)) || null;
  return { main, local };
}
// Two tips a day, different each day.
export function tipsOfDay(s, day, n = 2) {
  const i = Math.floor(at(day) / DAY) * n;
  return Array.from({ length: Math.min(n, s.tips.length) }, (_, k) => TIPS[s.tips[(i + k) % s.tips.length]]);
}
