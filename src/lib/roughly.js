// Where a phone is stays on the phone. When "Around your location" is saved to an account, or for
// notifications, only a rough point goes: to two decimals, about 1 km.
const two = (n) => Math.round(n * 100) / 100;
export const roughArea = (a) => (a?.kind === "gps" && Number.isFinite(a.lat) && Number.isFinite(a.lng) ? { ...a, lat: two(a.lat), lng: two(a.lng) } : a);
export const roughPref = (field, value) => (field === "area" ? roughArea(value) : field === "watched" && Array.isArray(value) ? value.map(roughArea) : value);
