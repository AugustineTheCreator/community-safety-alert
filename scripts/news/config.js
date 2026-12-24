// News runner settings: the feeds it reads, the Google News searches, and the thresholds.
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
  // An outlet whose own feed doesn't answer is read through Google News instead (fetch.js).
  { id: "legit", name: "Legit.ng", url: "https://www.legit.ng/rss/all.rss" },
  { id: "whistler", name: "The Whistler", url: "https://thewhistler.ng/feed/" },
  { id: "gazette", name: "Peoples Gazette", url: "https://gazettengr.com/feed/" },
  { id: "dailynigerian", name: "Daily Nigerian", url: "https://dailynigerian.com/feed/" },
  { id: "truthnigeria", name: "Truth Nigeria", url: "https://truthnigeria.com/feed/" },
];

// Official agencies have no feeds of their own; their warnings and statements are found by
// this extra Google News search (stories that quote them).
export const AGENCY_QUERY =
  '(NEMA OR LASEMA OR NIHSA OR FRSC OR SEMA OR "Fire Service" OR NSCDC) (flood OR fire OR collapse OR crash OR explosion OR warning OR rescue OR evacuate) Nigeria when:1d';

// Reading the article itself (first paragraphs) for stories that look like incidents.
// Articles read per run: anything that might be an incident (up to 120), 60 of them through
// Google News links at most.
export const ARTICLE = { maxPerRun: 120, maxGooglePerRun: 60, concurrency: 6, timeoutMs: 10000, maxBytes: 1_500_000, paragraphs: 6, maxChars: 2500 };

// Google News RSS: a backup route for outlets that block GitHub's servers, and three
// broad searches of any Nigerian outlet. Links go through news.google.com to the outlet's story.
export const GOOGLE_NEWS = {
  url: "https://news.google.com/rss/search",
  params: { hl: "en-NG", gl: "NG", ceid: "NG:en" },
  query:
    '(kidnapped OR abducted OR gunmen OR bandits OR "armed robbers" OR explosion OR "building collapse" OR "fire guts" OR inferno OR flood OR "boat capsized" OR "auto crash" OR "cult clash") Nigeria when:1d',
};

// Incidents the first search misses: drownings, robberies, stabbings, mobs, people trapped or missing.
// Short ones on purpose: a long list of words makes Google ignore "Nigeria" (and read OR as Oregon).
export const MORE_QUERIES = [
  'Nigeria (drowned OR "feared dead" OR "burnt to death" OR "stabbed to death") when:1d',
  'Nigeria ("robbers attack" OR "beaten to death" OR "goes missing" OR electrocuted) when:1d',
  'Nigeria ("tanker explosion" OR "razed by fire" OR "food poisoning" OR "building collapses") when:1d',
];

// Statements by the agencies themselves (police, road safety, fire service, NEMA): their own sites
// are updated too rarely to rely on, so they're found where outlets quote them, plus anything new on
// government sites. official.js then notes which agency confirmed it.
export const OFFICIAL_QUERIES = [
  '("police spokesperson" OR "police public relations officer" OR PPRO OR "sector commander" OR "fire service" OR LASEMA OR LASTMA) (confirmed OR statement) (killed OR injured OR crash OR fire OR attack OR abducted OR rescued OR collapsed) Nigeria when:1d',
  'site:gov.ng (crash OR fire OR flood OR collapse OR explosion OR "boat mishap" OR rescued OR evacuated) when:2d',
];

export const MAX_AGE_HOURS = 72; // incidents older than this are dropped
export const SEEN_DAYS = 7; // links remembered for this long, so each story is handled once
export const MERGE_HOURS = 48; // stories this close in time about the same incident are merged
export const PUBLISH_SCORE = 50; // confidence needed to publish
export const NEAR_MISS_SCORE = 30; // below publishing but worth showing admins
export const RUNNER_UID = "news-runner";

// The AI reader (ai.js). Off unless a key is set as a GitHub Actions secret:
//   GEMINI_API_KEY (Google AI Studio, free tier) or GROQ_API_KEY (console.groq.com, free tier).
// or as a key saved in Admin → Settings → AI reader. AI_MODEL overrides the model. aiClient.js keeps
// each day's use inside the free limits below.
// The second check for doubtful stories (settle.js): done by the runner itself, nothing for admins to do.
export const SETTLE = {
  post: 70, // how sure (0 to 100) before it's posted
  perRun: 20, // stories checked again in one run
  maxCalls: 5, // AI requests for them
  others: 3, // other outlets' stories opened for each
  tries: 6, // runs (about 3 hours) before a story nobody confirms is dropped
};

export const AI = {
  maxCallsPerRun: 5, // news requests in one run (moderation has its own); 2 more for each extra company, 11 at most
  maxHeadlines: 40, // headlines the rules threw out, scanned for missed incidents
  maxRecheck: 8, // reports not checked yet (or checked under older rules), looked at again per run
  timeoutMs: 45000,
  maxRunMs: 240e3, // answers and waiting together, in one run
  articleChars: 1400,
  maxOutput: 2200, // tokens for the answer (thinking included)
  sure: 0.7, // how sure the AI must be before its verdict changes a decision (Admin → News)
  // Share of the day's free allowance kept back for auto-moderation and "Publish anyway" days.
  reserve: 0.15,
  // Which model to try first while it has room. With more than one key saved, work moves between them.
  order: ["openai/gpt-oss-120b", "gemini-flash-lite-latest", "@cf/openai/gpt-oss-120b", "openai/gpt-oss-20b", "openrouter/free"],
  // Free limits, per model (checked December 2026). rpd = requests a day, tpm/tpd = tokens a
  // minute/day. The second model has its own allowance and takes over when the first runs out.
  // private: it may be sent people's own reports (the others may keep or learn from what's sent to
  // their free versions, so they only read news). Limits are per account, so a second key from the
  // same company adds nothing: a different company does.
  providers: {
    gemini: {
      env: "GEMINI_API_KEY",
      url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      models: ["gemini-flash-lite-latest"],
      limits: { rpd: 400, tpm: 100000, tpd: 2000000 },
    },
    groq: {
      env: "GROQ_API_KEY",
      url: "https://api.groq.com/openai/v1/chat/completions",
      models: ["openai/gpt-oss-120b", "openai/gpt-oss-20b"],
      limits: { rpd: 100, tpm: 8000, tpd: 200000 },
      extra: { reasoning_effort: "low" },
      private: true,
    },
    // 10,000 "neurons" a day: about 200,000 tokens of this model. The address holds the account ID.
    cloudflare: {
      env: "CLOUDFLARE_AI_KEY",
      url: "https://api.cloudflare.com/client/v4/accounts/{account}/ai/v1/chat/completions",
      models: ["@cf/openai/gpt-oss-120b"],
      limits: { rpd: 100, tpm: 30000, tpd: 190000 },
      maxField: "max_tokens",
      private: true,
    },
    // 50 requests a day over all its free models; "openrouter/free" picks one that's available.
    openrouter: {
      env: "OPENROUTER_API_KEY",
      url: "https://openrouter.ai/api/v1/chat/completions",
      models: ["openrouter/free"],
      limits: { rpd: 45, tpm: 60000, tpd: 1000000 },
      maxField: "max_tokens",
    },
  },
};
