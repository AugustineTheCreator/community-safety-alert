// Word lists that decide whether a story is about an incident, and what kind.
// strong: phrases that almost always mean an incident (3 points each)
// weak:   words that point to one (1 point each)
// cancel: phrases that mean it's something else (court cases, sport, politics talk...)
// Categories are tried in order of seriousness, so "robbers killed two" is violence.

const w = (s) => new RegExp(s, "i");

export const CATEGORIES = [
  {
    value: "kidnapping",
    label: "Kidnapping/Missing person",
    strong: [
      w("\\b(?:gunmen|bandits|kidnappers|terrorists|hoodlums)\\b[^.]{0,40}\\b(?:abduct|kidnap|whisk)"),
      w("\\b(?:abducted|kidnapped)\\b"),
      w("\\bheld captive\\b"),
      w("\\bdemand(?:s|ed)? (?:n|₦)?[\\d.,]+ ?(?:m|million|bn|billion)? (?:as )?ransom\\b"),
      w("\\brescue(?:s|d)? (?:\\d+|[a-z]+ )?(?:kidnap|abduct)"),
    ],
    weak: [w("\\bkidnap"), w("\\babduct"), w("\\bransom\\b"), w("\\bmissing\\b")],
    cancel: [w("\\bkidnapping (?:trial|case|charges?|suspects? arraigned)"), w("\\banti-kidnapping\\b"), w("\\bsentenced\\b"), w("\\bconvicted\\b")],
  },
  {
    value: "violence",
    label: "Violence/Unrest",
    strong: [
      w("\\b(?:gunmen|bandits|herders|terrorists|militants|hoodlums|cultists|thugs)\\b[^.]{0,40}\\b(?:attack|kill|invade|raid|shot|shoot|open(?:ed)? fire|ambush|behead)"),
      w("\\bunknown gunmen\\b"),
      w("\\bcult(?:ists)? clash"),
      w("\\b(?:communal|ethnic|farmers?[- ]herders?) (?:clash|crisis|violence|attack)"),
      w("\\bkilled in (?:an? )?(?:attack|clash|ambush|raid)"),
      w("\\b(?:shot|stabbed|hacked|beaten|lynched) to death\\b"),
      w("\\bshot dead\\b"),
      w("\\bmob (?:action|justice|lynch|sets?)"),
      w("\\bjungle justice\\b"),
      w("\\b(?:boko haram|iswap)\\b"),
      w("\\bsuicide bomb"),
      w("\\bkilled (?:during|in|over) (?:an? )?(?:marital|domestic|family|land|boundary) (?:row|dispute|fight|feud|clash)\\b"),
    ],
    weak: [w("\\b(?:\\d+|two|three|four|five|six|seven|eight|nine|ten|scores|several|many) (?:\\w+ ){0,2}(?:killed|murdered|slaughtered)\\b"), w("\\battack(?:ed|s)?\\b"), w("\\bkilled\\b"), w("\\bclash(?:es)?\\b"), w("\\bgunmen\\b"), w("\\bbandits\\b"), w("\\briot")],
    cancel: [w("\\bcease-?fire\\b"), w("\\bunder fire\\b"), w("\\bpolitical violence\\b"), w("\\bcondemn(?:s|ed)?\\b[^.]{0,30}\\bviolence\\b"), w("\\bsentenced\\b"), w("\\barraigned\\b")],
  },
  {
    value: "hazard",
    label: "Infrastructure hazard",
    strong: [
      w("\\b(?:gas|tanker|pipeline|cylinder|bomb|factory|plant) explosion\\b"),
      w("\\bexplosion (?:rocks|hits|kills|injures|at|in)\\b"),
      w("\\bbuilding collapse"),
      w("\\b(?:building|storey|bridge|church|mosque|school|structure|house) (?:collapses|collapsed)\\b"),
      w("\\bcollapsed (?:building|bridge|structure)\\b"),
      w("\\belectrocut"),
      w("\\bgas leak\\b"),
    ],
    weak: [w("\\bexplosion\\b"), w("\\bblast\\b"), w("\\bcollaps")],
    cancel: [w("\\bpopulation explosion\\b"), w("\\bcollapse of (?:talks|the deal|the naira|the economy)"), w("\\beconomic collapse\\b"), w("\\bcollapsed (?:talks|deal|economy)")],
  },
  {
    value: "fire",
    label: "Fire/Explosion",
    strong: [
      w("\\bfire (?:guts|razes|destroys|engulfs|ravages|consumes|outbreak)"),
      w("\\b(?:market|tanker|building|house|shop|plaza|factory|petrol station|filling station) (?:fire|razed|gutted|burnt)\\b"),
      w("\\binferno\\b"),
      w("\\b(?:razed|gutted) by fire\\b"),
      w("\\bfire (?:broke|breaks) out\\b"),
      w("\\bburnt? to (?:death|ashes)\\b"),
      w("\\bset ablaze\\b"),
      w("\\bfire\\b[^.]{0,20}\\b(?:destroys|razes|guts|damages|affects|engulfs)\\b"),
      w("\\b(?:power surge|explosion|spark|candle|mosquito coil)\\b[^.]{0,15}\\b(?:triggers|causes|sparks|starts|ignites)\\b"),
    ],
    weak: [w("\\bfire\\b"), w("\\bablaze\\b"), w("\\bburnt\\b"), w("\\bflames?\\b")],
    cancel: [w("\\bfired\\b"), w("\\bfire (?:coach|manager|minister)\\b"), w("\\bfirebrand\\b"), w("\\bunder fire\\b"), w("\\bcease-?fire\\b"), w("\\bopen(?:s|ed)? fire on (?:critics|criticism)\\b"), w("\\bfirearms?\\b")],
  },
  {
    value: "disaster",
    label: "Natural Disaster",
    strong: [
      w("\\bflood(?:s|ing)? (?:sack|submerge|displace|wreck|ravage|kill|destroy|hit|wash)"),
      w("\\bdisplaced by (?:the )?flood"),
      w("\\b(?:windstorm|rainstorm|landslide|gully erosion)\\b"),
      w("\\b(?:houses|homes|farmlands?|communities) (?:submerged|washed away)\\b"),
    ],
    weak: [w("\\bflood(?:s|ing|ed)?\\b"), w("\\bstorm\\b"), w("\\berosion\\b"), w("\\bdownpour\\b")],
    cancel: [w("\\bflood (?:of|the market)\\b"), w("\\bflooded with (?:applications|calls|messages)\\b"), w("\\bflood (?:alert|forecast|outlook) for (?:20\\d\\d)\\b")],
  },
  {
    value: "accident",
    label: "Road Accident/Traffic",
    strong: [
      w("\\b(?:auto|road|lone|motor|fatal|multiple|ghastly) (?:crash|accident)\\b"),
      w("\\b(?:boat|canoe|ferry) (?:capsize|mishap|accident)"),
      w("\\bcapsized\\b"),
      w("\\b(?:brt|bus|trailer|tanker|truck|lorry|danfo|okada|keke) (?:crash|accident|crushes|rams|somersault|plunge)"),
      w("\\btrain (?:crash|derail|accident)"),
      w("\\bplane crash\\b"),
      w("\\bhead-on collision\\b"),
      w("\\b(?:bus|truck|trailer|tanker|lorry|car|vehicle|danfo|coaster|suv|jeep)\\b[^.]{0,25}\\b(?:overturn(?:s|ed)?|somersault(?:s|ed)?|collid(?:e|es|ed)|falls on|fell on|plunges?|plunged|rams?|rammed)\\b"),
      w("\\b(?:bus|truck|car|tanker|trailer)[- ](?:bus|truck|car|tanker|trailer) (?:collision|crash)\\b"),
      w("\\b(?:expressway|highway|road) (?:crash|accident|mishap)\\b"),
      w("\\b(?:crushed|knocked down) by (?:a |an )?(?:car|bus|truck|trailer|tanker|vehicle)\\b"),
    ],
    weak: [w("\\bcrash(?:ed|es)?\\b"), w("\\baccident\\b"), w("\\bcollision\\b"), w("\\bfrsc\\b")],
    cancel: [w("\\bcrash(?:es|ed)? out\\b"), w("\\b(?:market|stock|price|naira|oil) crash"), w("\\bcrash course\\b"), w("\\baccident(?:al)? (?:insurance|policy)\\b")],
  },
  {
    value: "medical",
    label: "Medical Emergency",
    strong: [
      w("\\b(?:cholera|lassa fever|meningitis|diphtheria|mpox|anthrax|measles) (?:outbreak|kills|cases|deaths)"),
      w("\\boutbreak of (?:cholera|lassa|meningitis|diphtheria|mpox|anthrax|measles)"),
      w("\\bfood poisoning\\b"),
      w("\\bmass poisoning\\b"),
    ],
    weak: [w("\\boutbreak\\b"), w("\\bcholera\\b"), w("\\blassa\\b"), w("\\bepidemic\\b")],
    cancel: [w("\\bbudget\\b"), w("\\bawareness\\b"), w("\\bpolicy\\b"), w("\\bvaccination (?:drive|campaign|exercise)\\b")],
  },
  {
    value: "crime",
    label: "Crime/Theft",
    strong: [
      w("\\barmed robbers?\\b"),
      w("\\b(?:bank|highway|house|church|market) robbery\\b"),
      w("\\bone[- ]chance\\b"),
      w("\\b(?:phone|car|bag) snatch"),
      w("\\bcarjack"),
      w("\\bburglar(?:y|s)\\b"),
      w("\\brobbed\\b"),
    ],
    weak: [w("\\brobber(?:y|s)\\b"), w("\\bthie(?:f|ves)\\b"), w("\\bstole\\b"), w("\\bloot(?:ed|ing)\\b")],
    cancel: [w("\\barraigned\\b"), w("\\bsentenced\\b"), w("\\bremanded\\b"), w("\\bconvicted\\b"), w("\\bjailed\\b"), w("\\b(?:court|trial|tribunal)\\b")],
  },
];

// Stories from these sections, or tagged with these categories, are skipped before matching.
export const SKIP_SECTIONS = /\/(?:sports?|football|entertainment|showbiz|lifestyle|business|economy|opinion|columns?|columnists?|editorial|politics\/opinion|tech(?:nology)?|fashion|music|movies?|celebrit(?:y|ies))\//i;
export const SKIP_TAGS = /^(?:sports?|football|entertainment|showbiz|lifestyle|business|economy|opinion|columns?|columnists?|editorial|tech(?:nology)?|fashion|music|movies?|celebrity|features?)$/i;

// The story is about something long past (anniversary, court case, report on last year).
export const STALE = [
  w("\\b(?:years?|decades?) ago\\b"),
  w("\\banniversary\\b"),
  w("\\blast (?:month|year)\\b"),
  w("\\bremember(?:s|ing|ed)? (?:the )?victims\\b"),
];
