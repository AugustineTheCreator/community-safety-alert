// Auto-moderation job: runs on GitHub Actions every 10 minutes (see .github/workflows/moderation.yml).
//   node scripts/news/moderate.mjs          real run (needs FIREBASE_SERVICE_ACCOUNT)
//   node scripts/news/moderate.mjs --dry    checks, prints, writes nothing
// The logic is in moderate.js.
import { fileURLToPath } from "node:url";
import { firestoreModStore, memoryModStore, moderateOnce } from "./moderate.js";

async function store() {
  const { initializeApp, cert } = await import("firebase-admin/app");
  const { getFirestore, Timestamp } = await import("firebase-admin/firestore");
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT is not set. Add it under Settings → Secrets and variables → Actions.");
  initializeApp({ credential: cert(JSON.parse(raw)) });
  return firestoreModStore({ db: getFirestore(), Timestamp });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dry = process.argv.includes("--dry");
  try {
    await moderateOnce({ store: dry ? memoryModStore() : await store(), dry });
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}
