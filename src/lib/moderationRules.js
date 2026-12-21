// Moderation rules, shared by the app (checks while people type) and the auto-moderation job
// (scripts/moderation, which checks again after posting and can also ask the AI).
// No imports: the job runs in Node.
//
// checkText(text) → { block: [{ code, text }], warn: [{ code, text }] }
//   block: the report can't be sent as it is (and the job hides it if it was).
//   warn:  it can be sent, but the job sends it to the Review tab.

const PHONE = /(?:\+?234[\s-]?|\b0)[789][01]\d(?:[\s-]?\d){7}\b|\b\d(?:[\s-]?\d){10,13}\b/;
const LINK = /\bhttps?:\/\/|\bwww\.[a-z0-9-]+\.[a-z]{2,}|\b[a-z0-9-]{2,}\.(?:com|ng|net|org|io|xyz|info|link|ly|me|co)(?:\/\S*)?\b/i;
const EMAIL = /\b[\w.+-]+@[\w-]+\.[\w.]{2,}\b/;
// Insults and slurs in English and Nigerian Pidgin/slang (word boundaries; kept short on purpose).
const INSULTS = /\b(?:f+u+c+k+\w*|motherf\w+|sh[i1]t+(?:ty|head)?|bastards?|bitch(?:es)?|whores?|ashawo|dickheads?|assholes?|cunts?|your (?:mama|papa|mother|father) (?:dey|is)|oloshi|weyrey|werey|ode buruku)\b/i;
// Milder words: allowed, but the report goes to Review.
const RUDE = /\b(?:olodo|mumu|idiots?|imbeciles?|morons?|stupid(?:ity)?|fools?|nonsense people|useless (?:man|woman|people|boy|girl)|onye ara|ewu)\b/i;
// Hate against a people or faith.
const HATE = /\b(?:hausas?|fulanis?|igbos?|ibos?|yorubas?|muslims?|christians?|northerners?|southerners?)\s+(?:are|be|na)\s+(?:all\s+)?(?:animals?|goats?|dogs?|thieves|terrorists|killers|criminals|devils?|evil|useless|cockroaches|parasites)\b|\b(?:kill|chase|drive)\s+(?:all\s+)?(?:the\s+)?(?:hausas?|fulanis?|igbos?|ibos?|yorubas?|muslims?|christians?)\b/i;
// Naming someone as a criminal: "Musa Bello is the thief", "it was Chika that stole".
const ACCUSE = /\b(?:[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?)\s+(?:is|was|na|be)\s+(?:the|a|one of the)?\s*(?:thief|robber|kidnapper|killer|murderer|cultist|yahoo boy|fraudster|rapist|witch|wizard|informant)s?\b|\bit (?:was|is) ([A-Z][a-z]{2,})(?:\s+[A-Z][a-z]{2,})? (?:that|who) (?:stole|killed|kidnapped|robbed|attacked|raped)\b/;

const letters = (t) => (t.match(/[a-zA-Z]/g) || []).length;

export function checkText(raw) {
  const text = String(raw || "");
  const block = [];
  const warn = [];
  if (PHONE.test(text)) block.push({ code: "phone", text: "Remove the phone number. Reports are public, so numbers can be misused. Tell people to call 112 instead." });
  if (LINK.test(text) || EMAIL.test(text)) block.push({ code: "link", text: "Remove the link or email address. Reports can't contain links." });
  if (INSULTS.test(text)) block.push({ code: "insult", text: "Remove the insult or swear word. Describe what happened." });
  if (HATE.test(text)) block.push({ code: "hate", text: "Reports can't attack a people or a faith." });
  if (ACCUSE.test(text)) block.push({ code: "accuse", text: "Don't name people as suspects. Describe what you saw and let the police investigate." });
  // Spam: the same word over and over, or long runs of one letter.
  const words = text.toLowerCase().match(/[a-z']+/g) || [];
  const most = Math.max(0, ...Object.values(words.reduce((m, w) => ((m[w] = (m[w] || 0) + 1), m), {})));
  if ((words.length >= 6 && most / words.length > 0.5) || /(.)\1{7,}/.test(text)) block.push({ code: "spam", text: "That looks like spam. Describe what happened in a few words." });
  if (RUDE.test(text)) warn.push({ code: "rude", text: "Rude words" });
  // Shouting and keyboard-mashing: allowed in an emergency, but worth a look.
  const caps = (text.match(/[A-Z]/g) || []).length;
  if (letters(text) >= 25 && caps / letters(text) > 0.85) warn.push({ code: "caps", text: "Written in capitals" });
  if (words.length >= 2 && !words.some((w) => /[aeiou]/.test(w) && w.length > 1)) warn.push({ code: "gibberish", text: "Doesn't read as words" });
  return { block, warn };
}

export const firstProblem = (text) => checkText(text).block[0]?.text || null;
