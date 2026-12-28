// Structured area saved on each report for the stats pages: { state, lga, hood }.
//   state: "Lagos"   lga: LGA or city, e.g. "Ikeja"   hood: neighbourhood, e.g. "Allen"
// Filled in best-effort from whichever lookup service found the place.

const MAX = 80;

function clean(s) {
  if (typeof s !== "string") return "";
  return s.replace(/^(?:Federal Capital Territory|Abuja \(FCT\))$/i, "FCT").replace(/\s+State$/i, "").replace(/\s+Local Government Area$/i, "").replace(/\s+LGA$/i, "").trim().slice(0, MAX);
}

export function areaTag({ state, lga, hood } = {}) {
  const out = {};
  const s = clean(state);
  const l = clean(lga);
  const h = clean(hood);
  if (s) out.state = s;
  if (l) out.lga = l;
  if (h && h.toLowerCase() !== l.toLowerCase()) out.hood = h;
  return Object.keys(out).length ? out : null;
}

// OpenStreetMap Nominatim `address` object.
export function fromNominatim(a = {}) {
  return areaTag({
    state: a.state,
    lga: a.county || a.city_district || a.city || a.town,
    hood: a.suburb || a.neighbourhood || a.quarter || a.village || a.town,
  });
}

// Photon (komoot) feature properties.
export function fromPhoton(p = {}) {
  return areaTag({
    state: p.state,
    lga: p.county || p.city,
    hood: p.district || p.locality || (p.county ? p.city : null),
  });
}

// Google geocoder address_components.
export function fromGoogle(comps = []) {
  const pick = (...types) => comps.find((c) => types.some((t) => c.types.includes(t)))?.long_name;
  return areaTag({
    state: pick("administrative_area_level_1"),
    lga: pick("administrative_area_level_2", "locality"),
    hood: pick("neighborhood", "sublocality_level_1", "sublocality"),
  });
}

// Only the three known keys, short strings. Used before saving a report.
export function cleanArea(a) {
  if (!a || typeof a !== "object") return null;
  return areaTag(a);
}
