// Where people can write to about their information. An admin sets it in Admin → Settings.
import { doc, getDoc, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { addLogEntry } from "./adminLog";

export const isEmail = (s) => /^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/.test(s);
export async function getContact() {
  try {
    return (await getDoc(doc(db, "settings", "contact"))).data()?.email || "";
  } catch {
    return "";
  }
}
export async function saveContact(user, email) {
  const batch = writeBatch(db);
  batch.set(doc(db, "settings", "contact"), { email, updatedAt: serverTimestamp() });
  addLogEntry(batch, user, { action: "geocoding", summary: "Contact email", details: email ? "Contact email changed" : "Contact email removed" });
  await batch.commit();
}
