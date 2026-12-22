// The report being written, kept for this visit so going back and forth between steps
// (or briefly to another tab) doesn't lose it.
const EMPTY = { typeValue: "", severity: "medium", location: { coords: null, location: "", locationName: "", source: null }, description: "", hideName: false, when: { mode: "now", at: null } };
let draft = { ...EMPTY };

export const getDraft = () => draft;
export const setDraft = (next) => {
  draft = { ...draft, ...next };
  return draft;
};
export const clearDraft = () => {
  draft = { ...EMPTY };
};

// Ready to continue: a map point and a place name.
export const locationReady = (v) => Boolean(v?.coords && v.location?.trim());
