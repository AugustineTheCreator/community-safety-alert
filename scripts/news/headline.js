// What a headline alone tells: shared by the news runner (pipeline.js) and the Scout (scripts/scout).
// "Christmas stampedes kill 52", "THE WEEK: … 40 dead, 100 abducted": a total over several incidents,
// each with a report of its own. As one report it puts everybody at one of the places.
const TALLY = /\b(?:stampedes|massacres|explosions|tragedies|disasters|incidents)\b/i;
// "11 killed in Ebonyi stampede as tragedies spread" is still about one: what follows "as" is left out.
export const isTally = (title, t = String(title).replace(/\s+as\s.*$/i, "")) => /^(?:the|this|last) week\b|\bweek in review\b/i.test(t) || (TALLY.test(t) && /\b\d+\b/.test(t) && /\b(?:kill\w*|die[sd]?|dead|deaths?|toll|injur\w*|abduct\w*)\b/i.test(t));
// "Monarch seeks sustained operations on bandits", "Group faults peace claims after abduction": the news
// is what somebody said. "Tinubu condemns killing as bandits murder 12" does say what happened.
const TALKS = /^(?:[^:]{0,40}:\s*)?((?:[\w’'.,&-]+\s+){1,6}?)(?:seeks?|faults?|warns?|calls? (?:for|on)|urges?|demands?|tasks?|laments?|slams?|knocks|wants?|advocates?|decr(?:y|ies)|reacts?|reads? (?:the )?riot act)\b(.*)$/i;
const HAPPENED = /\b(?:kill(?:s|ed|ing|ings)?|die[sd]?|dead|deaths?|murder\w*|abduct(?:s|ed)?|kidnap(?:s|ped)?|attack(?:ed)?|shot|shoot|injured|wounded|burnt|razed?s?|guts?|missing|trapped|collapse[sd]?|drown\w*|crash(?:es|ed)?|hits?|outbreak)\b/i;
const ATTACKERS = /\b(?:bandits|kidnappers|abductors|gunmen|terrorists|herders|cultists|robbers|insurgents|captors)\b/i;
export function onlyTalk(title) {
  const m = TALKS.exec(String(title || ""));
  return Boolean(m) && !ATTACKERS.test(m[1]) && !HAPPENED.test(m[1]) && !HAPPENED.test(m[2]);
}
