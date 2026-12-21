// News runner settings: the feeds it reads, the GDELT search, and the thresholds.
// Adding an outlet is one line in FEEDS.

export const USER_AGENT = "CommunitySafetyAlert news runner (+https://augustinethecreator.github.io/community-safety-alert/)";

export const FEEDS = [
  { id: "vanguard", name: "Vanguard", url: "https://www.vanguardngr.com/feed/" },
  { id: "premiumtimes", name: "Premium Times", url: "https://www.premiumtimesng.com/feed" },
  { id: "channels", name: "Channels TV", url: "https://www.channelstv.com/feed/" },
  { id: "pmnews", name: "PM News", url: "https://pmnewsnigeria.com/feed/" },
  { id: "dailypost", name: "Daily Post", url: "https://dailypost.ng/feed/" },
  { id: "thecable", name: "TheCable", url: "https://www.thecable.ng/feed" },
  { id: "dailytrust", name: "Daily Trust", url: "https://dailytrust.com/feed/" },
  { id: "guardian", name: "The Guardian Nigeria", url: "https://guardian.ng/feed/" },
  { id: "sahara", name: "Sahara Reporters", url: "https://saharareporters.com/feeds/latest/feed" },
  { id: "punch", name: "Punch", url: "https://punchng.com/feed/" },
  { id: "thenation", name: "The Nation", url: "https://thenationonlineng.net/feed/" },
  { id: "leadership", name: "Leadership", url: "https://leadership.ng/feed/" },
  { id: "tribune", name: "Nigerian Tribune", url: "https://tribuneonlineng.com/feed/" },
  { id: "independent", name: "Independent", url: "https://independent.ng/feed/" },
  { id: "arise", name: "Arise News", url: "https://www.arise.tv/feed/" },
  { id: "tvc", name: "TVC News", url: "https://www.tvcnews.tv/feed/" },
  { id: "humangle", name: "HumAngle", url: "https://humanglemedia.com/feed/" },
  { id: "ripples", name: "Ripples Nigeria", url: "https://www.ripplesnigeria.com/feed/" },
];

// Official agencies have no feeds of their own; their warnings and statements are found by
// this extra Google News search (stories that quote them).
export const AGENCY_QUERY =
  '(NEMA OR LASEMA OR NIHSA OR FRSC OR SEMA OR "Fire Service" OR NSCDC) (flood OR fire OR collapse OR crash OR explosion OR warning OR rescue OR evacuate) Nigeria when:1d';

// Reading the article itself (first paragraphs) for stories that look like incidents.
// Articles read per run: anything that might be an incident (up to 120), 60 of them through
// Google News links at most.
export const ARTICLE = { maxPerRun: 120, maxGooglePerRun: 60, concurrency: 6, timeoutMs: 10000, maxBytes: 1_500_000, paragraphs: 6, maxChars: 2500 };

// One GDELT search per run: emergency words, Nigerian outlets, recent hours.
export const GDELT = {
  url: "https://api.gdeltproject.org/api/v2/doc/doc",
  query:
    '(kidnapped OR abducted OR gunmen OR bandits OR "armed robbers" OR explosion OR "building collapse" OR inferno OR "fire guts" OR flood OR "boat capsized" OR "auto crash" OR "cult clash" OR cholera) sourcecountry:nigeria sourcelang:english',
  timespan: "6h",
  maxrecords: 100,
};

// Google News RSS: a backup route for outlets that block GitHub's servers, and a second
// broad search alongside GDELT. Links go through news.google.com to the outlet's story.
export const GOOGLE_NEWS = {
  url: "https://news.google.com/rss/search",
  params: { hl: "en-NG", gl: "NG", ceid: "NG:en" },
  query:
    '(kidnapped OR abducted OR gunmen OR bandits OR "armed robbers" OR explosion OR "building collapse" OR "fire guts" OR inferno OR flood OR "boat capsized" OR "auto crash" OR "cult clash") Nigeria when:1d',
};

export const MAX_AGE_HOURS = 72; // incidents older than this are dropped
export const SEEN_DAYS = 7; // links remembered for this long, so each story is handled once
export const MERGE_HOURS = 48; // stories this close in time about the same incident are merged
export const PUBLISH_SCORE = 50; // confidence needed to publish
export const NEAR_MISS_SCORE = 30; // below publishing but worth showing admins
export const RUNNER_UID = "news-runner";
