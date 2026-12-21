// Admin → Settings → AI reader: paste a free Gemini or Groq key. It is used by the news runner
// (to read stories) and auto-moderation. The key can't be read back from the app once saved.
import { useEffect, useState } from "react";
import { useAuth } from "../auth/authContext";
import { AI_PROVIDERS, removeAiKey, saveAiKey, watchAiSetting } from "../lib/aiSettings";

const card = "bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-5";

export default function AiKeySettings({ onNotice }) {
  const { user } = useAuth();
  const [current, setCurrent] = useState(null);
  const [provider, setProvider] = useState("gemini");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => watchAiSetting(setCurrent), []);
  const p = AI_PROVIDERS.find((x) => x.id === provider);
  const label = AI_PROVIDERS.find((x) => x.id === current)?.label;

  async function run(fn, text) {
    setBusy(true);
    try {
      await fn();
      setKey("");
      onNotice({ kind: "success", text });
    } catch (err) {
      console.error(err);
      onNotice({ kind: "error", text: "Couldn't change the AI key. Publish the latest Firestore rules first." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={card}>
      <h3 className="text-sm font-semibold text-gray-700">AI reader</h3>
      <p className="text-xs text-gray-600 mt-0.5 mb-2">
        A free AI key lets the news runner understand stories (for example a kidnapping where the victim was already rescued) and lets auto-moderation catch what the rules miss. Without one, both use rules only.
      </p>
      <p className="text-sm mb-3">
        {current === null ? "Loading…" : label ? <span className="text-green-700 font-medium">On: {label} key saved.</span> : <span className="text-gray-600">Off: no key saved.</span>}
      </p>
      <div className="flex flex-col sm:flex-row gap-2">
        <select value={provider} onChange={(e) => setProvider(e.target.value)} className="px-2 py-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500" aria-label="AI provider">
          {AI_PROVIDERS.map((x) => (
            <option key={x.id} value={x.id}>{x.label}</option>
          ))}
        </select>
        <input
          type="password"
          autoComplete="off"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder={label ? "Paste a new key to replace it" : "Paste the key here"}
          className="flex-1 px-3 py-2.5 border border-gray-300 rounded-lg text-sm font-mono bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          aria-label="AI key"
        />
        <button
          type="button"
          disabled={busy || key.trim().length < 10}
          onClick={() => run(() => saveAiKey(user, provider, key), "AI key saved. The next news-runner run (within 30 minutes) will use it.")}
          className="h-10 px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-50"
        >
          Save AI key
        </button>
      </div>
      <p className="text-xs text-gray-500 mt-2">
        Get a free key at{" "}
        <a href={p.url} target="_blank" rel="noreferrer" className="text-blue-700 underline">{p.url.replace("https://", "")}</a>
        . Once saved, the key can't be shown again here, only replaced or removed.
      </p>
      {label && (
        <button type="button" disabled={busy} onClick={() => run(() => removeAiKey(user), "AI key removed.")} className="mt-2 text-xs text-red-600 underline">
          Remove AI key
        </button>
      )}
    </section>
  );
}
