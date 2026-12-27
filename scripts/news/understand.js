// Reading a news story the way a person would, instead of matching a few fixed phrases.
//
// understand(headline, more) looks at the headline (and, when we have it, the summary and the
// article's first paragraphs) and works out:
//   kind      what happened: violence, kidnapping, fire, hazard, accident, disaster, medical, crime
//   score     how sure we are that it's a real incident (3+ = yes)
//   signals   the words that told us
//   actor     who did it (gunmen, bandits, robbers, a wife…), when named
//   counts    people killed, injured, abducted, rescued, released, escaped, missing, displaced
//   phase     where the story is in the incident's life:
//               live       happening, or just happened
//               outcome    it's over: victims rescued or freed, the fire put out
//               aftermath  arrests, court, burial, probes, relief: the danger has passed
//               ongoing    long-running: "100 days in captivity", "still held"
//               reaction   leaders reacting, condemning, visiting
//               stats      figures over months or years, not one incident
//   not       why it isn't an incident at all (sport, politics talk, obituary, figure of speech…)
//
// Verbs are matched in every form ("kill", "kills", "killed", "killing"), with the people they
// hit and how many, so "Man, pregnant wife, toddler murdered in Delta" and "Woman allegedly stabs
// husband to death in Abuja" are understood without a phrase written for each.

const rx = (s, f = "i") => new RegExp(s, f);
// Every form of a regular verb: kill → kill|kills|killed|killing; stab → stab|stabs|stabbed|stabbing.
function forms(base) {
  const out = new Set([base, `${base}s`]);
  if (base.endsWith("e")) {
    out.add(`${base}d`);
    out.add(`${base.slice(0, -1)}ing`);
  } else if (/[^aeiou][aeiou][bgmnpt]$/.test(base) && base.length <= 5) {
    out.add(`${base}${base.slice(-1)}ed`);
    out.add(`${base}${base.slice(-1)}ing`);
  } else {
    out.add(`${base}ed`);
    out.add(`${base}ing`);
  }
  if (/(?:sh|ch|ss|x)$/.test(base)) out.add(`${base}es`);
  return [...out];
}
const verbs = (...bases) => bases.flatMap((b) => (Array.isArray(b) ? b : forms(b)));
const alt = (list) => list.map((x) => x.replace(/\s+/g, "\\s+")).join("|");

// ---- Words ----

const NUMBER = "(?:\\d{1,3}(?:,\\d{3})+|\\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|hundreds?|dozens?|scores?|several|many|some|over \\d+|at least \\d+|about \\d+|nearly \\d+|more than \\d+)";
const PEOPLE =
  "(?:people|persons?|residents?|villagers?|farmers?|worshipp?ers?|students?|pupils?|schoolchildren|school ?children|children|kids|babies|toddlers?|women|wom[ae]n|men|man|boys?|girls?|teen(?:ager)?s?|youths?|passengers?|travell?ers?|motorists?|commuters?|drivers?|riders?|okada riders?|soldiers?|troops|policem[ae]n|police officers?|officers?|operatives?|vigilantes?|hunters?|herders?|traders?|family|families|members?|supporters?|teachers?|corps members?|guests?|miners?|fishermen|labourers?|workers?|civilians?|christians?|muslims?|clerics?|priests?|pastors?|imams?|monarchs?|chiefs?|chairman|councillors?|lawmakers?|doctors?|nurses?|journalists?|husband|wife|son|daughter|father|mother|couple|brothers?|sisters?|siblings?|neighbou?rs?|tenants?|landlords?|victims?|bodies|persons)";
const ACTORS =
  "(?:gunmen|unknown gunmen|bandits?|terrorists?|insurgents?|jihadists?|boko haram|iswap|ansaru|lakurawa|herders?|fulani (?:militia|herdsmen)|militias?|militants?|kidnappers?|abductors?|robbers?|armed robbers?|hoodlums?|thugs?|cultists?|cult members|assailants?|attackers?|suspected (?:bandits|terrorists|herders|kidnappers|robbers|cultists|hoodlums)|mob|irate (?:youths|mob)|suspects?|soldiers?|troops|police(?:men)?|wife|husband|man|woman|son|father|mother|neighbou?r)";

const KINDS = {
  violence: {
    verbs: verbs("kill", "murder", "stab", "behead", "slaughter", "massacre", "butcher", "lynch", "maim", "hack", "machete", ["shoot", "shoots", "shooting", "shot"], "gun down", "ambush", "invade", "raid", ["set ablaze", "sets ablaze", "setting ablaze"], "torture", "strangle", "assassinate", ["beat to death", "beaten to death"], "razes", "raze"),
    nouns: ["killings?", "massacre", "death toll", "fresh attacks?", "attacks? on (?:\\w+ )?(?:communit(?:y|ies)|villages?|farmers|worshipp?ers|travell?ers|passengers|residents)", "bloodbath", "carnage", "mayhem", "gun attacks?", "shootings?", "stabbing", "murders?", "assassination", "ambush", "communal (?:clash|crisis|violence|war)", "farmers?[- ]herders? (?:clash|crisis|conflict)", "cult (?:clash|war|killings?)", "reprisal attacks?", "suicide bomb(?:ing|er)?", "ied", "bomb blast", "jungle justice", "mob action"],
    weak: ["attack(?:s|ed)?", "clash(?:es|ed)?", "violence", "unrest", "riots?", "invasion", "gunmen", "bandits?", "terrorists?", "insurgents?", "cultists?"],
  },
  kidnapping: {
    verbs: verbs("abduct", "kidnap", ["whisk away", "whisked away", "whisks away"], ["carry away", "carried away"], ["take hostage", "took hostage", "taken hostage"], ["hold captive", "held captive", "holding captive"], ["goes missing", "went missing", "gone missing", "declared missing", "reported missing"]),
    nouns: ["mass (?:abduction|kidnapping)", "abductions?", "kidnappings?", "kidnap", "mass abduction", "hostages?", "captivity", "ransom"],
    weak: ["missing", "ransom", "kidnappers?", "abductors?"],
  },
  fire: {
    verbs: verbs("gut", "engulf", "raze", ["burn", "burns", "burnt", "burned", "burning"], ["go up in flames", "goes up in flames", "went up in flames"], ["catch fire", "catches fire", "caught fire"], "ravage"),
    nouns: ["fire", "fires", "inferno", "blazes?", "(?:shop|house|apartment|market|building|warehouse|factory|school|office) (?:fire|blaze)s?", "fire outbreaks?", "fire incidents?", "flames", "burnt (?:market|shops?|houses?|vehicles?)"],
    weak: ["fire", "smoke"],
  },
  hazard: {
    verbs: verbs("explode", ["collapse", "collapses", "collapsed", "collapsing"], "electrocute", ["cave in", "caved in"], "leak"),
    nouns: ["explosion", "blast", "gas (?:leak|leakage|explosion|incident|fire)", "tanker explosion", "pipeline (?:explosion|fire|vandal)", "building collapse", "collapsed (?:building|bridge|structure)", "electrocution", "electric shock", "gas plant fire", "gas station (?:fire|explosion)"],
    weak: ["explosion", "blast", "collapse"],
  },
  accident: {
    verbs: verbs("crash", "collide", "overturn", "somersault", ["run over", "ran over"], ["knock down", "knocked down"], "plunge", "ram", "capsize", "drown", ["fall into", "fell into", "falls into"], ["lose control", "lost control"]),
    nouns: ["train derail(?:s|ed|ment)", "crash", "collision", "accident", "auto crash", "road mishap", "boat mishap", "boat accident", "mishap", "head-on collision", "drowning", "plane crash", "helicopter crash", "train accident", "lone accident", "multiple accident", "pile-up"],
    weak: ["accident", "crash", "mishap", "trailer", "tanker", "truck", "bus"],
  },
  disaster: {
    verbs: verbs(["flood", "floods", "flooded"], "submerge", ["wash away", "washed away", "washes away"], ["wreak havoc", "wreaks havoc", "wreaked havoc"], "displace"),
    nouns: ["floods?", "flooding", "flash floods?", "landslides?", "windstorm", "rainstorm", "storm", "downpour", "erosion", "gully erosion", "sinkhole", "tremor", "earthquake", "drought"],
    weak: ["flood", "rain", "storm", "displaced"],
  },
  medical: {
    verbs: verbs(["die after eating", "died after eating"], ["hospitalised", "hospitalized"]),
    nouns: ["outbreak", "cholera", "lassa(?: fever)?", "meningitis", "diphtheria", "measles", "mpox", "monkeypox", "anthrax", "ebola", "food poisoning", "mass poisoning", "epidemic", "strange (?:illness|disease|ailment)"],
    weak: ["disease", "illness", "infection", "cases"],
  },
  crime: {
    verbs: verbs("rob", "burgle", "steal", "snatch", "carjack", "rape", "defile", "vandalise", "vandalize", "loot", "extort", ["break into", "broke into", "breaks into"]),
    nouns: ["robbery", "armed robbery", "burglary", "theft", "one-chance", "one chance", "rape", "defilement", "ritual(?:ists| killing)?", "car snatching", "phone snatching", "cyber ?crime", "vandalism", "looting"],
    weak: ["robbers?", "thieves", "theft", "stolen", "cultists?"],
  },
};
// Nouns that are an incident on their own ("mass abduction", "inferno", "boat mishap").
const STRONG_NOUNS = /\b(?:massacre|mass (?:abduction|kidnapping|killing|burial)|bloodbath|carnage|inferno|(?:shop|house|apartment|market|building|warehouse|factory|school|office) (?:fire|blaze)s?|building collapse|tanker explosion|gas explosion|boat mishap|boat accident|plane crash|flash floods?|landslide|death toll|outbreak|food poisoning|armed robbery|one-chance|jungle justice|communal clash|cult clash|suicide bomb(?:ing)?)\b/i;
// The order they're tried in when more than one fits: the most serious first.
const ORDER = ["kidnapping", "violence", "hazard", "fire", "accident", "disaster", "medical", "crime"];

// ---- Not an incident at all ----

const NOT = [
  // Sport: "Roughnecks edge Gidirons", "assistant coaches clash", "calms injury fears"
  [/\b(?:football|match|league|cup|coach(?:es)?|striker|goalkeeper|super eagles|super falcons|eagles|falcons|afcon|npfl|fifa|uefa|premier league|laliga|serie a|champions league|olympics?|athletes?|tournament|fixture|derby|semi-?final|final whistle|transfer|tackle football|basketball|boxing|wrestling|marathon)\b/i, "sport"],
  // Words used in another sense
  [/\b(?:under fire|ceasefire|cease-fire|firewall|fireworks?|fire(?:s|d)? (?:the |his |her )?(?:coach|minister|staff|workers|commissioner|aide|ceo|manager))\b/i, "fire in another sense"],
  [/\b(?:flood(?:s|ed)? (?:the )?(?:market|nigeria|lagos|abuja|streets|social media|internet|timeline|stores|shelves)|brands? flood|imports? flood|(?:refugees|migrants|arabs|people|foreigners|herders|worshippers|tourists|shoppers|travellers|visitors) flood|expelled [\w\s]{0,20}flood)\b/i, "flood in another sense"],
  [/\b(?:national grid|power grid|grid)\b[^.]{0,40}\bcollapse|\bcollapse[sd]?\b[^.]{0,20}\b(?:national grid|power grid|grid)\b/i, "power grid, not an incident"],
  [/\b(?:(?:grid|economy|economic|talks|deal|naira|party|structures?|market|stock|currency|business(?:es)?|airlines?|coalition|alliance|negotiations?) (?:collapse[sd]?|collapsing)|collapse(?:s|d)? (?:of |into )?(?:talks|the deal|the naira|the economy|structures? into|into apc|into pdp|into adc))\b/i, "collapse in another sense"],
  // "Huge crowd as Peter Obi, Kwankwaso storm Alaba": people storming a place, not weather.
  [/^(?!.*\b(?:rain|rainfall|winds?|windstorm|rainstorm|flood\w*|roofs?|destroy\w*|damage\w*|thunder\w*|downpour|weather|nimet|uproot\w*)\b)(?=.*\b(?:crowds?|supporters|fans|rally|rallies|campaign\w*|tour|visit|protesters|youths|students|apc|pdp|adc|labour party|governor|senator|aspirant|candidate|obi|tinubu|atiku|kwankwaso|2027|election|police|soldiers|troops|operatives|fans)\b).*\bstorm(?:s|ed|ing)?\b/i, "storm in another sense"],
  [/\b[A-Z][a-z]+(?:,? (?:and )?[A-Z][a-z]+)* storm(?:s|ed)? (?:the )?[A-Z]/, "storm in another sense"],
  [/\b(?:population explosion|price explosion|explosion of (?:talent|colou?r|joy|growth))\b/i, "explosion in another sense"],
  [/\b(?:prices?|costs?|fares?|rates?|inflation|demand|sales|tariffs?|rents?|fees)\s+(?:\w+\s+){0,2}(?:explode[sd]?|exploding|skyrocket(?:s|ed)?|soar(?:s|ed)?|crash(?:es|ed)?|collapse[sd]?)\b/i, "prices, not an incident"],
  [/\bflood(?:s)? of (?!water|rain)\w+/i, "flood in another sense"],
  [/\b(?:crash(?:es|ed)? out|stock market crash|market crash|crash course|crash diet|website crash(?:es|ed)?|app crash(?:es|ed)?|system crash)\b/i, "crash in another sense"],
  [/\b(?:killing (?:the |our |\w+ )?(?:industry|airlines?|business(?:es)?|economy|creativity|music)|kill (?:the |a )?bill|death penalty|death sentence|death rumou?r|debunks? death|faking? (?:his|her) death|heart attack|cyber[- ]?attack|panic attack|asthma attack)\b/i, "a figure of speech"],
  // Politics talk: "Shettima attacks opposition", "ADC slams APC", "do-or-die"
  [/\b(?:attack(?:s|ed)?|slams?|knocks?|blasts?|lambasts?|berates?|fires? back at|hits? back at) (?:the )?(?:opposition|critics|government|govt|fg|presidency|tinubu|atiku|obi|kwankwaso|apc|pdp|adc|lp|ndc|nnpp|inec|senate|governor|president|minister|media|press|party|rivals?|detractors)\b(?!\s+(?:supporters?|members?|campaign\w*|convoy|rally|chieftains?|chairman|secretariat|office|leaders?|candidates?))/i, "politics talk"],
  // "Tinubu wants to steal ADC through court", "votes to be stolen"
  [/\b(?:steal\w*|stolen|rig(?:s|ged|ging)?|hijack\w*|snatch\w*|kill\w*|destroy\w*) (?:the |our |my |his )?(?:apc|pdp|adc|ndc|lp|nnpp|party|mandate|votes?|elections?)\b|\bvotes? (?:to be |being |be )?stolen\b|\bthrough (?:the )?courts?\b|\bsecurity budget\b/i, "politics talk"],
  [/\b(?:do[- ]or[- ]die|rig and die|i(?:'|’)?d rather die|would rather die|ready to die for)\b/i, "politics talk"],
  // Obituaries and life events
  [/^(?!.*\b(?:abduct\w*|kidnap\w*|drown\w*|gunmen|bandits|crash\w*|explosion|capsize\w*|boat|killed)\b).*\b(?:dies at \d+|died at (?:the age of )?\d+|is dead at \d+|passes on|passed on at|bows out|transition(?:ed)? to glory|celebrates|birthday|anniversary|wedding|graduat(?:es|ion)|convocation|award)\b/i, "not an incident (life event)"],
  // Warnings, plans and advice, not something that happened
  [/\b(?:warns? (?:against|residents|motorists|nigerians|people)|tips (?:to|on|for)|how to (?:avoid|prevent|stay)|safety tips|sensiti[sz]ation|campaign against|plans? to (?:disarm|end|curb)|90-day plan|unveils plan|disarm bandits|reintegrate)\b/i, "advice or plans, not an incident"],
  // Government and agency events, operations and preparedness
  [/\b(?:ndlea|illicit drugs|cannabis|tramadol|drug barons?|commission(?:s|ed)? (?:\d+ |new )?(?:security )?(?:vehicles|projects?|roads?|hospital|school)|commissions? (?:[\w-]+ ){0,4}(?:clinic|centre|center|station|unit|facility|office|building|ambulances?)|inaugurat(?:es|ed)|flags? off|unveils?|orders? (?:increased |more )?patrols|deploys? (?:(?:more|over|additional|[\d,]+) )*(?:officers|troops|personnel|policemen)|beef(?:s|ed)? up security|ahead (?:of )?(?:the )?(?:festive|yuletide|christmas|sallah|easter|election)|flood[- ](?:risk|preparedness|outlook|forecast|prediction)|simulation exercise|preparedness|vow(?:s)? to rid|rid (?:the )?forests?)\b/i, "an announcement or plan, not an incident"],
  [/\b(?:won'?t|will not|cannot|can'?t) derail\b|\bderail(?:s|ed)? (?:development|plans?|progress|economy|democracy|elections?|talks|agenda)\b/i, "derail in another sense"],
  // Opinion and explainers
  [/^(?:why|opinion|op-?ed|editorial|analysis|explainer|editorial:|timeline)\b|\btimeline of\b|\bfactcheck\b|\bfact-?check\b/i, "opinion or explainer"],
  // Archive and section pages
  [/\barchives?\b\s*(?:\||$)|\b(?:archives|latest news|live updates?|news today|headlines)\s*$/i, "a section page"],
];

// ---- Where the story is in the incident's life ----

const PHASES = [
  ["stats", /\b(?:in|over|within) (?:the )?(?:\d+|past|last|first|two|three|six|ten|twelve) (?:\w+ )?(?:months|years|weeks)\b|\bevery (?:day|week|month|year)\b|\b(?:annually|so far this year|since january|year[- ]in[- ]review|per cent|percent|statistics|data shows|study finds|survey)\b|[–—-]\s*(?:report|study|survey|data|acled|amnesty|unicef|ncdc|nbs|sbm)\s*$/i],
  ["ongoing", /\b(?:nearly |about |over |almost )?\d+ (?:days|weeks|months|years) (?:in captivity|after|later|on|ago)\b|\b(?:days|weeks|months) in captivity\b|\bafter \d+ (?:days|weeks|months)\b|\bstill (?:held|in captivity|missing|with (?:their|the) (?:abductors|kidnappers))\b|\bremain(?:s|ing)? (?:in captivity|missing|with)\b/i],
  ["outcome", /\b(?:rescue[sd]?|rescuing|free[sd]?|freeing|release[sd]?|releasing|regain(?:ed|s)? (?:their |his |her )?freedom|escape[sd]?|escaping|reunite[sd]?|found (?:alive|safe)|returns? home|returned home|put out|puts out|extinguish(?:ed|es)?|contain(?:s|ed)? (?:the )?(?:fire|blaze|inferno)|quell(?:s|ed)?|brought under control|bodies recovered|recover(?:s|ed)? (?:\d+ )?bodies)\b/i],
  ["aftermath", /\b(?:orders? (?:a )?raids?|disburs(?:es|ed|ement)|support for (?:the )?(?:families|victims)|assess(?:es|ed|ment)|arrest(?:s|ed)?|nab(?:s|bed)?|apprehend(?:s|ed)?|parade[sd]?|arraign(?:s|ed)?|charge[sd]? to court|remand(?:s|ed)?|convict(?:s|ed)?|sentence[sd]?|jail(?:s|ed)?|in custody|court|bur(?:y|ied|ies)|burial|funeral|laid to rest|probes?|investigat(?:es|ion|ing)|inquiry|panel|compensat(?:es|ion)|relief materials|donates?|rebuild(?:s|ing)?|reconstruct(?:s|ion)?|resettle(?:s|ment)?)\b/i],
  ["reaction", /^(?:[\w’'.,:&-]+\s+){0,4}(?:seeks?|disowns?|promises?|pledges?|tasks?|charges|harps on|commends?|praises?|thanks?|lauds?|mourns?|condoles?|commiserates?|sympathi[sz]es?|condemns?|decries|deplores|laments?|reacts?|visits?|vows?|assures?|urges?|calls? for|appeals?|begs?|accuses?|blames?|den(?:y|ies)|debunks?|reveals?|says|tells|explains)\b/i],
];

// ---- Counting people ----

const NUM_WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, several: 3, many: 5, some: 2, scores: 20, dozens: 24, dozen: 12, hundreds: 100, hundred: 100 };
function toNum(s) {
  const t = String(s).toLowerCase().replace(/^(?:over|at least|about|nearly|more than)\s+/, "").replace(/,/g, "");
  return /^\d+$/.test(t) ? Number(t) : NUM_WORDS[t] || 0;
}
// Ages, money and years aren't people: "50-year-old man", "N1.24bn", "2026".
export function cleanForCounting(text) {
  return String(text)
    .replace(/\b(?:\d+|[a-z]+)[- ](?:years?|months?|weeks?|days?)[- ]old\b/gi, "aged")
    // "Months after kidnappers killed man, …", "… days after husband was shot dead": an earlier incident.
    .replace(/^(?:days|weeks|months|years?) after [^,]*,/i, " ")
    .replace(/\b(?:days|weeks|months|a year|years) after (?:\w+ ){0,4}(?:kill\w*|shot|murder\w*|death)\b.*$/i, " ")
    .replace(/\b(?:N|₦|\$|£|€)\s?\d[\d.,]*\s*(?:bn|billion|m|million|k|thousand)?\b/gi, "money")
    .replace(/\b\d[\d.,]*\s*(?:naira|dollars|bn|billion|million)\b/gi, "money")
    .replace(/\b(?:19|20)\d\d\b/g, "year")
    .replace(/\b\d+(?:km|m|kg|%|am|pm)\b/gi, "measure");
}

const COUNTS = {
  killed: ["kill(?:s|ed|ing)?", "murder(?:s|ed)?", "slaughter(?:s|ed)?", "massacre[sd]?", "behead(?:s|ed)?", "die[sd]?", "dead", "drown(?:s|ed)?", "burnt to death", "lose (?:their )?lives", "lost (?:their )?lives", "feared dead", "confirmed dead", "shot dead", "claims? (?:the )?lives? of"],
  injured: ["injur(?:e|es|ed|ing)", "wound(?:s|ed)?", "hurt", "hospitali[sz]ed", "sustain(?:s|ed)? (?:injuries|burns)", "with burns"],
  abducted: ["abduct(?:s|ed|ing)?", "kidnap(?:s|ped|ping)?", "whisk(?:s|ed)? away", "taken hostage", "held captive", "carried away"],
  rescued: ["rescue[sd]?", "rescuing", "free[sd]?", "freeing", "regain(?:s|ed)? (?:their |his |her )?freedom", "reunite[sd]?"],
  released: ["release[sd]?", "releasing", "let go"],
  escaped: ["escape[sd]?", "escaping", "flee captivity", "fled captivity"],
  missing: ["missing", "unaccounted for"],
  displaced: ["displace[sd]?", "homeless", "rendered homeless"],
};

// After a number only the passive counts: "3 killed", not "3 kill".
const DONE = { "kill(?:s|ed|ing)?": "killed", "murder(?:s|ed)?": "murdered", "slaughter(?:s|ed)?": "slaughtered", "massacre[sd]?": "massacred", "behead(?:s|ed)?": "beheaded", "injur(?:e|es|ed|ing)": "injured", "wound(?:s|ed)?": "wounded", "abduct(?:s|ed|ing)?": "abducted", "kidnap(?:s|ped|ping)?": "kidnapped" };
// Words that end the group the number belongs to: "64 escape as three killed", "6 arrested over killed trader".
const NOT_THEM = "(?:as|after|while|when|who|whose|and(?!\\s+(?:a|an|his|her|their)\\b)|but|over|for|by|arrest(?:s|ed)?|nab(?:s|bed)?|held|jailed|remanded|charged|arraigned|convicted|sentenced|escape[sd]?|survive[sd]?|injured|wounded|killed|dead|die[sd]?|missing|rescued|freed|released|suspects?)";

export function countPeople(raw) {
  // "after three weeks", "20 days in captivity": time, not people. "Two of five": as figures.
  const NUMS = Object.entries(NUM_WORDS).filter(([w]) => !["a", "an", "some", "many"].includes(w));
  const text = cleanForCounting(raw)
    .replace(/\b(?:\w+|\d+) (?:hours?|days?|weeks?|months?|years?)\b(?= (?:in|after|later|on|ago|of)\b)|\bafter (?:\w+|\d+) (?:hours?|days?|weeks?|months?|years?)\b/gi, "later")
    .replace(/\b(\w+) (?:out )?of (?:the )?(\w+)\b/gi, (m, a, b) => {
      const n = (w) => (/^\d+$/.test(w) ? w : NUMS.find(([x]) => x === w.toLowerCase())?.[1]);
      return n(a) && n(b) ? `${n(a)} of ${n(b)}` : m;
    });
  const out = { killed: 0, injured: 0, abducted: 0, rescued: 0, released: 0, escaped: 0, missing: 0, displaced: 0 };
  for (const [key, list] of Object.entries(COUNTS)) {
    const v = alt(list);
    // "3 vigilantes kill man", "7 held over murder of trader": those are the ones who did it.
    const done = alt(list.map((x) => DONE[x] || x));
    const patterns = [
      // "gunmen kill 5", "rescue 12 abducted villagers", "abduct 25 students"
      rx(`\\b(?:${v})\\s+(?:at least |over |about |nearly |more than |another |(?!(?:as|after|in|on|at|and|by|for|with|to|from|while|when|near|along|within|since|until)\\b)\\w+ )?(${NUMBER})\\b(?!-)(?!\\s*(?:years?|months?|days?|km|vehicles?|cars?|houses?|shops?|buildings?))`, "gi"),
      // "5 killed", "seven abducted Osun victims", "18 kidnap victims rescued"
      rx(`\\b(${NUMBER})\\s+(?:(?!${NOT_THEM}\\b)[\\w’'-]+\\s+){0,4}(?:${done})\\b`, "gi"),
    ];
    for (const re of patterns) {
      for (const m of text.matchAll(re)) {
        const n = toNum(m[1]);
        if (n > 0 && n < 5000 && n > out[key]) out[key] = n;
      }
    }
  }
  // "Man, pregnant wife, toddler murdered": named people, no number.
  if (!out.killed && rx(`\\b(?:${alt(COUNTS.killed)})\\b`).test(text) && rx(`\\b${PEOPLE}\\b`).test(text)) {
    const named = text.match(rx(`^[^.:;]*?\\b(?:${alt(COUNTS.killed)})\\b`))?.[0] || "";
    const people = named.match(rx(`\\b${PEOPLE}\\b`, "gi")) || [];
    out.killed = Math.max(1, Math.min(people.length, 6));
  }
  // "rescue 7 of 18 abducted travellers": 7 rescued out of 18 taken.
  for (const m of text.matchAll(/\b(\d+) (?:out )?of (?:the )?(\d+) (?:[\w’'-]+ ){0,3}?(?:abducted|kidnapped|kidnap victims|victims|farmers|girls|boys|women|men|children|pupils|hostages|captives|abductees|passengers|travell?ers|students|worshipp?ers|people)\b/gi)) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a > 0 && b >= a && b < 5000) {
      out.abducted = Math.max(out.abducted, b);
      for (const k of ["rescued", "released", "escaped"]) if (out[k] === b || out[k] === a) out[k] = a;
    }
  }
  // A number rescued that's bigger than the number abducted means both are the same group.
  if (out.rescued && !out.abducted && /\b(?:kidnap|abduct)/i.test(text)) out.abducted = out.rescued;
  return out;
}

// ---- Putting it together ----

function scoreKind(kind, text) {
  const k = KINDS[kind];
  const signals = [];
  let score = 0;
  const verbRe = rx(`\\b(?:${alt(k.verbs)})\\b`, "gi");
  const nounRe = rx(`\\b(?:${k.nouns.join("|")})\\b`, "gi");
  const weakRe = rx(`\\b(?:${k.weak.join("|")})\\b`, "gi");
  const v = text.match(verbRe);
  const n = text.match(nounRe);
  const w = text.match(weakRe);
  if (v) {
    score += 3;
    signals.push(...v.slice(0, 2));
  }
  if (n) {
    score += v ? 1 : n.some((x) => STRONG_NOUNS.test(x)) ? 3 : 2;
    signals.push(...n.slice(0, 2));
  }
  if (w && !v && !n) {
    // Two different weak words ("bandit attacks") say more than one.
    const distinct = new Set(w.map((x) => x.toLowerCase().replace(/s$/, "")));
    score += Math.min(2, distinct.size);
    signals.push(...[...distinct].slice(0, 2));
  }
  return { kind, score, signals: [...new Set(signals.map((s) => s.toLowerCase()))] };
}

export function understand(headline, more = "") {
  const head = String(headline || "").replace(/\s+/g, " ").trim();
  const body = String(more || "").replace(/\s+/g, " ").trim();
  const text = body ? `${head}. ${body}` : head;

  const notHit = NOT.find(([re]) => re.test(head));
  const people = rx(`\\b${PEOPLE}\\b`, "i").test(text);
  const actorM = text.match(rx(`\\b${ACTORS}\\b`, "i"));
  const counts = countPeople(text);
  const hurt = counts.killed + counts.injured + counts.abducted + counts.missing;

  // Headline first: it says what the story is about. The article only helps when the headline is vague.
  let ranked = ORDER.map((k) => scoreKind(k, head)).sort((a, b) => b.score - a.score || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  if (ranked[0].score < 3 && body) {
    const deep = ORDER.map((k) => scoreKind(k, text)).sort((a, b) => b.score - a.score || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
    if (deep[0].score > ranked[0].score) ranked = deep.map((r) => ({ ...r, score: Math.max(0, r.score - 1), fromArticle: true }));
  }
  let best = ranked[0];
  // Deaths in a crash are an accident, a death in a fire is a fire, unless attackers are named.
  const acc = ranked.find((r) => r.kind === "accident");
  if (best.kind === "violence" && acc.score >= 3 && !/\b(?:gunmen|bandits|terrorists|attack|herders|cultists|thugs|stab|shot|shoot|machete|murder)/i.test(head)) best = acc;
  const fire = ranked.find((r) => r.kind === "fire");
  if (best.kind === "violence" && fire.score >= 3 && /\b(?:burnt|burned) to death\b/i.test(text) && !/\b(?:gunmen|bandits|attack|set ablaze)/i.test(text)) best = fire;
  // "Measles kills 119": a disease doing the killing is a medical emergency.
  const med = ranked.find((r) => r.kind === "medical");
  if ((best.kind === "violence" || best.kind === "accident") && med.score >= 2 && /\b(?:cholera|lassa|meningitis|diphtheria|measles|mpox|monkeypox|anthrax|ebola|outbreak|epidemic|poisoning|strange (?:illness|disease))\b/i.test(head) && !actorM)
    best = { ...med, score: Math.max(med.score, 3) };
  const kid = ranked.find((r) => r.kind === "kidnapping");
  // "Troops rescue three children from bandits' camp": a rescue from captivity is a kidnapping.
  if (best.kind !== "kidnapping" && /\b(?:rescue[sd]?|free[sd]?)\b[^.]{0,60}\b(?:(?:from|in) (?:the )?(?:bandits’?'?|kidnappers’?'?|terrorists’?'?|abductors’?'?|captivity|camp|den|hideout|enclave)|(?:as )?(?:bandits|kidnappers|terrorists|abductors) (?:flee|escape|run))/i.test(head)) {
    best = { ...kid, score: Math.max(kid.score, 4), signals: ["rescued from captivity"] };
  }
  // Kidnapping beats violence when people were taken, even if someone was also killed.
  if (best.kind === "violence" && kid.score >= 3 && counts.abducted > 0) best = kid;

  let score = best.score;
  if (score >= 1 && people) score += 1;
  if (score >= 1 && hurt > 0) score += 2;
  if (score >= 1 && actorM) score += 1;

  let phase = "live";
  const lead = head.replace(/^[^:]{0,24}:\s*/, "").split(/\s+/).slice(0, 7).join(" ");
  for (const [name, re] of PHASES) {
    // Arrests, probes and reactions count when they're what the headline leads with, not when
    // they trail a fresh attack ("Gunmen kill 6, police begin probe").
    const where = name === "aftermath" || name === "reaction" ? lead : head;
    if (!re.test(where)) continue;
    // "orders rescue operation", "efforts to rescue": the rescue hasn't happened yet.
    if (name === "outcome" && /\b(?:rescue (?:operation|mission|efforts?|bid|plan)|(?:to|will|efforts? to|plans? to|bid to|move to|vow to|vows to) (?:rescue|free|secure the release)|for (?:their |the )?(?:rescue|release))\b/i.test(head) && !/\b(?:rescued|freed|released|regain)/i.test(head)) continue;
    // Rescued from a fire or crash isn't "over"; only "put out", "contained"… are.
    if (name === "outcome" && best.kind !== "kidnapping" && !/\b(?:put out|puts out|extinguish|contain|quell|brought under control|bodies recovered|recover(?:s|ed)? (?:\d+ )?bodies)/i.test(head)) continue;
    phase = name;
    break;
  }
  // "One killed as troops rescue 18 kidnap victims": still an outcome, but with a death.
  if (phase === "live" && best.kind === "kidnapping" && (counts.rescued || counts.released || counts.escaped) && !counts.abducted) phase = "outcome";

  return {
    kind: score >= 3 ? best.kind : null,
    score,
    signals: best.signals,
    actor: actorM ? actorM[0].toLowerCase() : null,
    counts,
    phase,
    not: notHit ? notHit[1] : null,
    fromArticle: Boolean(best.fromArticle),
  };
}

// A quick "might this be an incident?" check, for deciding which articles are worth reading.
export function mightBeIncident(headline) {
  const u = understand(headline);
  return !u.not && u.score >= 1;
}
