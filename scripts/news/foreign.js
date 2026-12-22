// News from other countries that the feeds and the keyword search bring in ("Fire Service battles
// blaze in Lapaz", from Ghana). The app covers Nigeria only.
const STATES = "Abia|Adamawa|Akwa Ibom|Anambra|Bauchi|Bayelsa|Benue|Borno|Cross River|Delta State|Ebonyi|Edo|Ekiti|Enugu|Gombe|Imo|Jigawa|Kaduna|Kano|Katsina|Kebbi|Kogi|Kwara|Lagos|Nasarawa|Niger State|Ogun|Ondo|Osun|Oyo|Plateau|Rivers|Sokoto|Taraba|Yobe|Zamfara|Abuja|FCT";
const NIGERIA = new RegExp(`\\b(?:Nigerian?s?|${STATES}|Ibadan|Benin City|Port Harcourt|Jos|Maiduguri|Onitsha|Warri|Lokoja)\\b`);
const PLACES = [
  ["Ghana", /\b(?:Ghana(?:ian)?s?|Accra|Kumasi|Tamale|Takoradi|Tema|Cape Coast|Lapaz|Kasoa)\b/],
  ["Kenya", /\b(?:Kenyan?s?|Nairobi|Mombasa|Kisumu|Nakuru)\b/],
  ["South Africa", /\b(?:South Africans?|Johannesburg|Cape Town|Durban|Pretoria|Gauteng|KwaZulu)\b/],
  ["Uganda", /\b(?:Ugandan?s?|Kampala)\b/],
  ["Cameroon", /\b(?:Cameroon(?:ian)?s?|Yaound[eé]|Douala)\b/],
  ["Benin Republic", /\b(?:Benin Republic|Republic of Benin|Cotonou)\b/],
  ["the United States", /\b(?:Texas|California|Florida|Ohio|Chicago|New York|Washington, D\.?C|Louisiana|Los Angeles)\b/],
  ["the United Kingdom", /\b(?:London|Manchester|Birmingham|Scotland|Glasgow)\b/],
  ["Hong Kong", /\b(?:Hong Kong|Chin(?:a|ese)|Beijing)\b/],
  ["the Middle East", /\b(?:Iran(?:ian)?|Iraqi?|Israeli?|Gaza|Lebanon|Beirut|Hezbollah|Yemen|Syrian?|UAE|Dubai|Saudi)\b/],
  ["Sudan", /\b(?:Sudan(?:ese)?|Khartoum)\b/],
  ["Europe", /\b(?:Ital(?:y|ian)|Lampedusa|Spain|France|Germany|Ukraine|Russian?|Serbia)\b/],
  ["Australia", /\b(?:Australian?|Sydney|Melbourne)\b/],
  ["DR Congo", /\b(?:DR Congo|DRC|Congolese|Kinshasa)\b/],
  ["India", /\b(?:Indian?s?|Delhi|Mumbai|Kerala|Uttar Pradesh)\b/],
];
const OUTLETS = [
  ["Ghana", /modern ghana|ghanaweb|my ?joy ?online|citi ?(?:newsroom|97)|graphic online|adomonline|pulse ghana|3news|ghana/i],
  ["Kenya", /kenya|the star, kenya|tuko/i],
  ["South Africa", /news24|iol\b|timeslive|sowetan|sabc/i],
];
// The country, or null when the story could be Nigerian: any mention of Nigeria settles that. A
// Nigerian outlet's story counts as foreign only when the headline names the other country and no
// Nigerian place is found in it (hasPlace), so "Ghanaian trader killed in Aba" stays.
export function foreignCountry({ title, text, outlet = "", hasPlace = () => false }) {
  if (NIGERIA.test(`${title} ${text}`)) return null;
  for (const [c, re] of OUTLETS) if (re.test(outlet)) return c;
  for (const [c, re] of PLACES) if (re.test(title)) return hasPlace() ? null : c;
  return null;
}
