// The address-lookup "switch": one Firestore document, settings/geocoding,
// that admins change from the Admin page. Everyone can read it; only admins can
// write it (see firestore.rules). Changes take effect on the next button press.
import { doc, getDoc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../firebase";

export const GEOCODING_PROVIDERS = ["osm", "google", "off"];
export const DEFAULT_PROVIDER = "osm";

const ref = () => doc(db, "settings", "geocoding");

export async function getGeocodingProvider() {
  try {
    const snap = await getDoc(ref());
    const p = snap.exists() ? snap.data().provider : null;
    return GEOCODING_PROVIDERS.includes(p) ? p : DEFAULT_PROVIDER;
  } catch (err) {
    console.warn("[geocode] couldn't read settings, using default:", err);
    return DEFAULT_PROVIDER;
  }
}

export function watchGeocodingProvider(callback) {
  return onSnapshot(
    ref(),
    (snap) => {
      const p = snap.exists() ? snap.data().provider : null;
      callback(GEOCODING_PROVIDERS.includes(p) ? p : DEFAULT_PROVIDER);
    },
    (err) => {
      console.warn("[geocode] settings listener error:", err);
      callback(DEFAULT_PROVIDER);
    }
  );
}

export function setGeocodingProvider(provider) {
  return setDoc(ref(), { provider, updatedAt: serverTimestamp() });
}
