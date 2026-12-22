// Admin → Settings → AI reader: a free Groq key, a free Gemini key, or both. Used by the news runner
// (to read stories) and auto-moderation. A key can't be read back from the app once saved.
import { useEffect, useState } from "react";
import { CircleCheck } from "lucide-react";
import { useAuth } from "../auth/authContext";
import { AI_PROVIDERS, removeAiKey, saveAiKey, watchAiSetting } from "../lib/aiSettings";

const card = "bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-5";

function KeyRow({ p, current, run, busy }) {
  const [key, setKey] = useState("");
  const saved = current?.[p.id];
  return (
    <div className="py-3 border-t border-slate-100 first:border-0">
      <div className="flex items-center gap-2 mb-1.5">
        <p className="text-sm font-semibold">{p.label}</p>
        {saved && (
          <span className="text-xs font-semibold text-green-700 inline-flex items-center gap-1">
            <CircleCheck size={14} aria-hidden="true" />
            Key saved
          </span>
        )}
        {saved && (
          <button type="button" disabled={busy} onClick={() => run((u) => removeAiKey(u, current, p.id), `${p.label} key removed.`)} className="ml-auto text-xs text-red-600 underline">
            Remove {p.label} key
          </button>
        )}
      </div>
      <div className="flex gap-2">
        <input
          type="password"
          autoComplete="off"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder={saved ? "Paste a new key to replace it" : "Paste the key here"}
          className="flex-1 min-w-0 px-3 h-10 border border-gray-300 rounded-lg text-sm font-mono bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          aria-label={`${p.label} key`}
        />
        <button
          type="button"
          disabled={busy || !current || key.trim().length < 10}
          onClick={() => run((u) => saveAiKey(u, current, p.id, key), `${p.label} key saved. The next news-runner run (within 30 minutes) will use it.`).then((ok) => ok && setKey(""))}
          className="h-10 px-4 shrink-0 rounded-xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-50"
          aria-label={`Save ${p.label} key`}
        >
          Save
        </button>
      </div>
      <p className="text-xs text-gray-500 mt-1.5">
        Free key:{" "}
        <a href={p.url} target="_blank" rel="noreferrer" className="text-blue-700 underline">{p.url.replace("https://", "")}</a>
      </p>
    </div>
  );
}

export default function AiKeySettings({ onNotice }) {
  const { user } = useAuth();
  const [current, setCurrent] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => watchAiSetting(setCurrent), []);
  const n = current ? Number(current.gemini) + Number(current.groq) : 0;

  async function run(fn, text) {
    setBusy(true);
    try {
      await fn(user);
      onNotice({ kind: "success", text });
      return true;
    } catch (err) {
      console.error(err);
      onNotice({ kind: "error", text: "Couldn't change the AI key. Publish the latest Firestore rules first." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={card}>
      <h3 className="text-sm font-semibold text-gray-700">AI reader</h3>
      <p className="text-xs text-gray-600 mt-0.5 mb-2">
        A free AI key lets the news runner understand stories and lets auto-moderation catch what the rules miss. Save both for the most free use: the work moves between them, and if one runs out the other carries on.
      </p>
      <p className="text-sm">
        {!current ? "Loading…" : n === 2 ? <span className="text-green-700 font-medium">On: using both.</span> : n === 1 ? <span className="text-green-700 font-medium">On: one key saved.</span> : <span className="text-gray-600">Off: no key saved. The rules work alone.</span>}
      </p>
      <div className="mt-1">
        {AI_PROVIDERS.map((p) => (
          <KeyRow key={p.id} p={p} current={current} run={run} busy={busy} />
        ))}
      </div>
      <p className="text-xs text-gray-500 border-t border-slate-100 pt-3">With both keys, people's own reports are only checked by Groq, because Google may use what's sent to its free version to improve its products. Gemini then only reads news stories, which are public.</p>
    </section>
  );
}
