// What exactly happened: "Food poisoning" instead of only "Medical emergency", "Market fire" instead of
// "Fire". Used by the news runner (which saves it as source.what) and by the app, which works it out
// from the headline for reports made before that. No imports, so both can use it.
// A fixed list, so every name is translated and carefully worded; something that isn't on it (a rare
// disease…) can still come from the AI as a few of the story's own words.
// kinds: the report types it can belong to. Most exact first: the first match wins.
const M = ["medical"];
const ROAD = ["accident"];
const HURT = ["violence"];
export const WHATS = [
  // Health
  { id: "food-poisoning", label: "Food poisoning", kinds: M, re: /\bfood[- ]poison\w*|\bpoison(?:ed|ous) (?:food|meal|rice|beans|soup|garri|yam flour|amala|porridge|noodles)|\b(?:die[sd]?|dead|killed|hospitali[sz]ed|ill|sick)\b.{0,40}\bafter (?:eating|consuming|a meal|a? ?dinner|a? ?lunch|taking (?:a )?(?:meal|dinner|lunch|noodles))/i },
  { id: "toxic-drink", label: "Toxic drink", kinds: M, re: /\bmethanol\b|\b(?:adulterated|toxic|poisoned|poisonous|killer|illicit) (?:gin|drinks?|alcohol|ogogoro|kai-?kai|wine|local gin)\b/i },
  { id: "fumes", label: "Poisonous fumes", kinds: [...M, "accident", "hazard", "other"], re: /\bcarbon monoxide|\b(?:generator|gen|toxic|poisonous) (?:fumes?|gas(?:es)?|smoke)\b|\bfumes?\b.{0,30}\b(?:kills?|killed|die[sd]?)|\bsuffocat\w*/i },
  { id: "cholera", label: "Cholera", kinds: M, re: /\bcholera\b/i },
  { id: "lassa", label: "Lassa fever", kinds: M, re: /\blassa\b/i },
  { id: "meningitis", label: "Meningitis", kinds: M, re: /\bmeningitis\b/i },
  { id: "diphtheria", label: "Diphtheria", kinds: M, re: /\bdiphtheria\b/i },
  { id: "measles", label: "Measles", kinds: M, re: /\bmeasles\b/i },
  { id: "yellow-fever", label: "Yellow fever", kinds: M, re: /\byellow fever\b/i },
  { id: "mpox", label: "Mpox", kinds: M, re: /\b(?:mpox|monkeypox)\b/i },
  { id: "ebola", label: "Ebola", kinds: M, re: /\bebola\b/i },
  { id: "marburg", label: "Marburg virus", kinds: M, re: /\bmarburg\b/i },
  { id: "bird-flu", label: "Bird flu", kinds: M, re: /\b(?:bird flu|avian influenza)\b/i },
  { id: "snakebite", label: "Snakebite", kinds: M, re: /\bsnake[- ]?bites?\b|\bbitten by (?:a )?snake|\b(?:snake|cobra|viper) (?:bites|kills)\b/i },
  { id: "heatstroke", label: "Heatstroke", kinds: M, re: /\bheat ?(?:stroke|wave)\b/i },
  { id: "poisoning", label: "Poisoning", kinds: M, re: /\bpoison\w*/i },
  { id: "outbreak", label: "Disease outbreak", kinds: M, re: /\boutbreak\b|\bepidemic\b|\b(?:strange|mysterious|unknown|mystery) (?:disease|illness|sickness|ailment)\b/i },
  { id: "collapsed", label: "Person collapsed", kinds: M, re: /\bslump(?:s|ed)\b|\bcollapse[sd]? and die[sd]?\b/i },
  // Things that can be more than one type
  { id: "building-collapse", label: "Building collapse", kinds: ["accident", "disaster", "hazard", "other"], re: /\b(?:building|structure|house|church|mosque|school|wall|fence|roof|stor(?:e)?y|plaza|classroom)\b.{0,40}\b(?:collaps\w*|cav(?:es|ed) in)|\bcollaps\w*.{0,20}\b(?:building|structure|house|wall|fence|roof)\b/i },
  { id: "mine-collapse", label: "Mine collapse", kinds: ["accident", "disaster", "hazard", "other"], re: /\b(?:min(?:e|es|ing)|quarry|pit)\b.{0,40}\bcollaps\w*|\bcollaps\w*.{0,25}\b(?:mine|mining|quarry|pit)\b/i },
  { id: "electrocution", label: "Electrocution", kinds: [...M, "accident", "hazard", "other"], re: /\belectrocut\w*/i },
  { id: "stampede", label: "Stampede", kinds: [...M, "accident", "disaster", "hazard", "violence", "other"], re: /\bstampede\b|\bcrowd (?:crush|surge)\b/i },
  { id: "boat", label: "Boat accident", kinds: ["accident", "disaster", "hazard", "other"], re: /\b(?:boat|canoe|ferry|vessel)\b.{0,40}\b(?:mishap|accident|caps\w*|sinks?|sank|crash\w*|collision|collides?|overturn\w*|tragedy|disaster)|\bcapsize\w*/i },
  { id: "plane", label: "Plane crash", kinds: ["accident", "disaster", "other"], re: /\b(?:plane|aircraft|helicopter|jet|chopper)\b.{0,30}\b(?:crash\w*|crash-land\w*|overr[ua]ns?|skids?)/i },
  { id: "train", label: "Train accident", kinds: ["accident", "disaster", "other"], re: /\btrain\b.{0,30}\b(?:crash\w*|derail\w*|crush\w*|collision|collides?|hits?|rams?|accident)|\bderail\w*/i },
  { id: "drowning", label: "Drowning", kinds: [...M, "accident", "disaster", "hazard", "other"], re: /\bdrown\w*/i },
  // Fire
  { id: "tanker-explosion", label: "Tanker explosion", kinds: ["fire", "accident", "hazard", "disaster"], re: /\b(?:fuel |petrol |gas |diesel )?tankers?\b.{0,40}\b(?:explo\w*|fire|inferno|flames|burst\w*|burn\w*)|\b(?:explosion|fire|inferno)\b.{0,25}\btanker\b/i },
  { id: "gas-explosion", label: "Gas explosion", kinds: ["fire", "hazard", "disaster"], re: /\b(?:gas|cylinder|lpg|refill\w*)\b.{0,30}\b(?:explo\w*|blast)|\bexplo\w*.{0,20}\bgas (?:plant|station|shop|cylinder)/i },
  { id: "pipeline-fire", label: "Pipeline fire", kinds: ["fire", "hazard", "disaster"], re: /\bpipeline\b.{0,30}\b(?:explo\w*|fire|blast)|\b(?:illegal )?refinery\b.{0,20}\b(?:explo\w*|fire|blast)/i },
  { id: "market-fire", label: "Market fire", kinds: ["fire"], re: /\b(?:market|mall|plaza|shops?|stores?|supermarket|shopping (?:complex|centre|center))\b/i },
  { id: "school-fire", label: "School fire", kinds: ["fire"], re: /\b(?:school|hostel|college|university|classrooms?|dormitory|poly(?:technic)?)\b/i },
  { id: "hospital-fire", label: "Hospital fire", kinds: ["fire"], re: /\b(?:hospital|clinic|medical centre)\b/i },
  { id: "factory-fire", label: "Factory or warehouse fire", kinds: ["fire"], re: /\b(?:factory|warehouse|industr\w+|company premises|sawmill|plank market)\b/i },
  { id: "filling-station-fire", label: "Filling station fire", kinds: ["fire"], re: /\b(?:filling|petrol|fuel|gas) station\b/i },
  { id: "vehicle-fire", label: "Vehicle fire", kinds: ["fire"], re: /\b(?:bus|car|truck|trailer|lorry|vehicles?|suv|danfo|brt|keke|tricycles?|motorcycles?)\b.{0,40}\b(?:fire|flames|burn\w*|gutt?\w*|ablaze|razed?|inferno)|\b(?:fire|flames|inferno|blaze)\b.{0,30}\b(?:bus|car|truck|trailer|lorry|vehicle|suv|danfo|tricycle)\b/i },
  { id: "house-fire", label: "House fire", kinds: ["fire"], re: /\b(?:house|home|homes|houses|apartment|flat|flats|residence|residential|bungalow|duplex|mansion)\b/i },
  { id: "building-fire", label: "Building fire", kinds: ["fire"], re: /\b(?:buildings?|storey|palace|church|mosque|offices?|secretariat|hotel|hall|complex)\b/i },
  { id: "bush-fire", label: "Bush fire", kinds: ["fire"], re: /\bbush (?:fire|burning)|\bfarmlands?\b|\bwild ?fire\b/i },
  { id: "explosion", label: "Explosion", kinds: ["fire", "hazard"], re: /\bexplo(?:sion|des?|ded|sions)\b|\bblast\b/i },
  // Roads
  { id: "tanker-crash", label: "Tanker accident", kinds: ROAD, re: /\btanker\b/i },
  { id: "bus-crash", label: "Bus crash", kinds: ROAD, re: /\b(?:bus|buses|danfo|brt|passengers?|commuters?|coaster|hiace|sienna)\b/i },
  { id: "truck-crash", label: "Truck crash", kinds: ROAD, re: /\b(?:trucks?|trailers?|lorry|lorries|tipper|articulated)\b/i },
  { id: "bike-crash", label: "Motorcycle or keke crash", kinds: ROAD, re: /\b(?:motorcycl\w*|okada|keke|tricycl\w*|motorbike|bikers?|dispatch rider)\b/i },
  { id: "crash", label: "Road crash", kinds: ROAD, re: /\b(?:crash\w*|collision|collides?|collided|multiple accident|auto accident|road accident|rams?|rammed|knock(?:s|ed) down|hit[- ]and[- ]run|crush(?:es|ed)|accidents?)\b/i },
  // Attacks
  { id: "bomb", label: "Bomb blast", kinds: HURT, re: /\b(?:bomb\w*|ied|landmine|explosives?|suicide (?:bomb\w*|attack))\b|\bmine (?:blast|explo\w*)/i },
  { id: "cult", label: "Cult clash", kinds: HURT, re: /\bcult(?:ists?|ism| clash\w*| war| group| killing\w*| rivalry)\b/i },
  { id: "communal", label: "Communal clash", kinds: HURT, re: /\bcommunal\b|\b(?:communities|community|ethnic|herder|farmer)s?\b.{0,30}\bclash\w*|\bclash\w*.{0,40}\b(?:communities|herders|farmers)\b/i },
  { id: "political", label: "Political violence", kinds: HURT, re: /\b(?:campaign|rally|political thugs?|political violence|polling|election violence|thugs?|campaigners|senatorial|candidate)\b|\b(?:APC|PDP|NDC|ADC|Labour Party)\b.{0,60}\battack|\battack\w*.{0,50}\b(?:APC|PDP|NDC|ADC)\b/i },
  { id: "bandit", label: "Bandit attack", kinds: HURT, re: /\bbandits?\b/i },
  { id: "terror", label: "Terrorist attack", kinds: HURT, re: /\b(?:terrorists?|boko haram|iswap|insurgents?|lakurawa|ansaru|mahmuda)\b/i },
  { id: "stabbing", label: "Stabbing", kinds: HURT, re: /\b(?:stab(?:s|bed|bing)?|machet\w*|hack(?:s|ed) .{0,25}to death|knifed?)\b/i },
  { id: "mob", label: "Mob attack", kinds: HURT, re: /\b(?:mob|jungle justice|lynch\w*)\b/i },
  { id: "gunmen", label: "Gunmen attack", kinds: HURT, re: /\b(?:gunm[ae]n|armed men|unknown gunmen|assassins?)\b/i },
  { id: "shooting", label: "Shooting", kinds: HURT, re: /\b(?:shot|shoot(?:s|ing)?|gunshots?|gunfire|stray bullet)\b/i },
  { id: "protest", label: "Violent protest", kinds: HURT, re: /\b(?:protest\w*|riot\w*)\b/i },
  { id: "clash", label: "Clash", kinds: HURT, re: /\bclash\w*\b/i },
  { id: "killing", label: "Killing", kinds: HURT, re: /\b(?:kill(?:s|ed|ing|ings)?|murder\w*|beaten to death|slain|massacre\w*)\b/i },
  // Kidnapping
  { id: "school-abduction", label: "School abduction", kinds: ["kidnapping"], re: /\b(?:students?|pupils?|school\w*|undergraduates?|corps members?|seminarians?)\b/i },
  { id: "road-kidnapping", label: "Highway kidnapping", kinds: ["kidnapping"], re: /\b(?:travell?ers?|passengers?|commuters?|motorists?|highway|expressway)\b/i },
  { id: "missing", label: "Missing person", kinds: ["kidnapping"], re: /^(?!.*\b(?:attack\w*|massacre\w*|kill\w*|dead|abduct\w*|kidnap\w*)\b).*\b(?:missing|disappear\w*|whereabouts)\b/i },
  { id: "kidnapping", label: "Kidnapping", kinds: ["kidnapping"], re: /\b(?:kidnap\w*|abduct\w*|hostages?|captives?|ransom|whisked? away|seized?)\b/i },
  // Weather and ground
  { id: "flood", label: "Flood", kinds: ["disaster", "hazard"], re: /\bflood\w*/i },
  { id: "storm", label: "Storm", kinds: ["disaster", "hazard"], re: /\b(?:rain|wind|thunder|sand)storms?\b|\bstorm (?:destroys?|kills?|hits?|damages?|wrecks?|ravages?)\b|\btornado\b|\bheavy (?:rain|downpour)/i },
  { id: "lightning", label: "Lightning strike", kinds: ["disaster", "hazard", "medical", "other"], re: /\blightning\b|\bthunder strikes?\b/i },
  { id: "landslide", label: "Landslide", kinds: ["disaster", "hazard"], re: /\b(?:landslide|mudslide|gully|erosion)\b/i },
  { id: "tremor", label: "Earth tremor", kinds: ["disaster", "hazard"], re: /\b(?:earth ?quake|(?:earth )?tremor)\b/i },
  // Hazards
  { id: "fuel-spill", label: "Fuel or oil spill", kinds: ["hazard"], re: /\b(?:fuel|petrol|diesel|oil|crude)\b.{0,30}\b(?:spill\w*|leak\w*)|\b(?:spill\w*|leak\w*)\b.{0,30}\b(?:fuel|petrol|diesel|oil)\b/i },
  { id: "gas-leak", label: "Gas leak", kinds: ["hazard", "fire"], re: /\b(?:gas|chemical)\b.{0,20}\bleak\w*/i },
  { id: "power-line", label: "Fallen power line", kinds: ["hazard"], re: /\b(?:high[- ]tension|power (?:line|cable)|electric (?:pole|cable))\b/i },
  // Crime
  { id: "bank-robbery", label: "Bank robbery", kinds: ["crime"], re: /\bbanks?\b.{0,40}\brob\w*|\brob\w*.{0,30}\bbanks?\b/i },
  { id: "one-chance", label: "One-chance robbery", kinds: ["crime"], re: /\bone[- ]chance\b/i },
  { id: "robbery", label: "Robbery", kinds: ["crime"], re: /\brobb\w*|\brobs?\b/i },
  { id: "vandalism", label: "Vandalism", kinds: ["crime", "hazard"], re: /\bvandal\w*/i },
  { id: "car-theft", label: "Car theft", kinds: ["crime"], re: /\b(?:car|vehicle|motorcycle|bike)s?\b.{0,25}\b(?:snatch\w*|theft|thie(?:f|ves)|stolen|steal\w*)|\bcar ?jack\w*/i },
  { id: "burglary", label: "Break-in", kinds: ["crime"], re: /\b(?:burgl\w*|break[- ]ins?|broke into)\b/i },
  { id: "theft", label: "Theft", kinds: ["crime"], re: /\b(?:theft|thie(?:f|ves)|stole|stolen|steals?|loot\w*|snatch\w*)\b/i },
];
const BY_ID = new Map(WHATS.map((w) => [w.id, w]));
const fits = (w, kind) => w.kinds.includes(kind);

// From words alone. Texts in order of trust: the headline first.
export function whatFrom(kind, texts) {
  for (const t of [texts].flat()) {
    const w = t && WHATS.find((x) => fits(x, kind) && x.re.test(t));
    if (w) return w.id;
  }
  return null;
}

// How someone died by their own hand is never spelled out on the map.
const PRIVATE = /suicid|self[- ]?harm|hang(?:s|ed|ing)|took (?:his|her|their) (?:own )?li(?:fe|ves)|rape|defile/i;
// The AI's answer (an id from the list, or a few words of its own), only if this story really says so.
export function whatFromAi(answer, kind, text) {
  const a = String(answer || "").replace(/\s+/g, " ").trim();
  if (!a || PRIVATE.test(a)) return null;
  const key = a.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
  const w = BY_ID.get(key) || WHATS.find((x) => x.label.toLowerCase() === a.toLowerCase());
  if (w) return fits(w, kind) && w.re.test(text) ? w.id : null;
  const words = a.toLowerCase().split(/[^a-z]+/).filter((x) => x.length > 2);
  if (a.length > 32 || words.length < 1 || words.length > 4) return null;
  const t = String(text || "").toLowerCase();
  if (!words.every((x) => t.includes(x))) return null;
  return a[0].toUpperCase() + a.slice(1).toLowerCase();
}

// The English name for a saved value, or null when the report was later given another type.
export function whatLabel(what, kind) {
  if (!what) return null;
  const w = BY_ID.get(what);
  return w ? (fits(w, kind) ? w.label : null) : /^[A-Z][A-Za-z' -]{2,31}$/.test(what) ? what : null;
}

// For a report: what the runner saved, else worked out from the headlines. News reports only; people
// describe their own reports themselves.
export function whatOf(r) {
  if (r?.reporterKind !== "news") return null;
  const kind = r.typeValue;
  const s = r.source || {};
  const own = s.what && !(s.whatKind && s.whatKind !== kind) ? whatLabel(s.what, kind) : null;
  return own || whatLabel(whatFrom(kind, [s.headline, ...(s.outlets || []).map((o) => o?.headline)]), kind);
}
