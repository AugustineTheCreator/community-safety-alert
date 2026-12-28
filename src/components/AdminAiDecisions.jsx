// Admin → News → AI decisions: every story the AI read, what the rules wanted, what the AI said and
// what happened, with Right / Wrong buttons; and the controls that steer it.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, ExternalLink, Send, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import { useAuth } from "../auth/authContext";
import { decisionsFrom, feedbackId, markDecision, saveAiTuning, unmarkDecision, watchAiFeedback, watchAiTuning, watchAiUsage } from "../lib/aiTuning";
import { AI_MAY, AI_SURE, MAX_INSTRUCTIONS } from "../lib/aiTuningRules";
import { applyCorrection, noteWrongPlace } from "../lib/newsFixes";
import { isBinned, restoreReport } from "../lib/bin";
import { whenMs } from "../lib/happenedAt";
import { happenedText } from "../lib/happened";
import { CATEGORIES, getCategory } from "../constants/categories";
import { happenedCell, readText } from "../lib/newsReview";
import { downloadCsv } from "../lib/csv";
import { timeAgo } from "../lib/format";
import Sheet from "./shell/Sheet";
import { PreviewList } from "./FullList";
import { ExportButton, Section, card } from "./StatsParts";

const OUTCOME = {
  publish: { label: "Posted live", tone: "bg-indigo-100 text-indigo-800" },
  record: { label: "On record", tone: "bg-slate-200 text-slate-700" },
  merge: { label: "Joined to a report", tone: "bg-sky-100 text-sky-800" },
  near: { label: "Being checked", tone: "bg-amber-100 text-amber-800" },
  drop: { label: "Skipped", tone: "bg-slate-100 text-slate-600" },
  closed: { label: "Closed", tone: "bg-rose-100 text-rose-800" },
};
const outcome = (d) => OUTCOME[d] || OUTCOME.drop;
const PHASE = { live: "happening now", outcome: "already over", aftermath: "arrest, court or burial", ongoing: "long-running", reaction: "a reaction", stats: "statistics" };
const SHOULD = [
  { value: "live", label: "It's a live incident" },
  { value: "past", label: "It's real, but already over" },
  { value: "not", label: "It's not an incident" },
  { value: "foreign", label: "It didn't happen in Nigeria" },
  { value: "kind", label: "The type is wrong" },
  { value: "place", label: "The place is wrong" },
  { value: "duplicate", label: "We already have this incident" },
];
const kindOf = (v) => (v ? getCategory(v).short : "");

function saidText(ai) {
  if (!ai) return "";
  if (ai.country) return `outside Nigeria (${ai.country})`;
  if (!ai.incident) return "not an incident";
  return ["an incident", PHASE[ai.phase], kindOf(ai.kind), ai.where].filter(Boolean).join(", ");
}
function Pill({ decision }) {
  const o = outcome(decision);
  return <span className={`h-[22px] px-2 rounded-full text-[11px] font-semibold inline-flex items-center whitespace-nowrap ${o.tone}`}>{o.label}</span>;
}

const COLUMNS = [
  { label: "Seen at", value: (d) => (d.at ? new Date(d.at) : null) },
  { label: "Headline", value: (d) => d.title || "" },
  { label: "Outlet", value: (d) => d.outlet || "" },
  { label: "Rules wanted", value: (d) => outcome(d.rules?.decision).label },
  { label: "AI said", value: (d) => saidText(d.ai) },
  { label: "AI: how sure", value: (d) => `${Math.round((d.ai?.sure || 0) * 100)}%` },
  { label: "AI: why", value: (d) => d.ai?.why || "" },
  { label: "Happened", value: (d) => (d.final?.at ? happenedCell(d.final.at, d.final.atPrecision) : d.report?.incidentPrecision ? happenedCell(whenMs(d.report), d.report.incidentPrecision) : "") },
  { label: "Place", value: (d) => d.final?.place || "" },
  { label: "What it read", value: readText },
  { label: "Why", value: (d) => d.final?.reason || "" },
  { label: "Report now", value: (d) => reportNow(d.report) },
  { label: "What happened", value: (d) => outcome(d.final?.decision).label },
  { label: "What the AI changed", value: (d) => (d.changed || []).join(", ") },
  { label: "Your mark", value: (d) => d.mark?.verdict || "" },
  { label: "Should have been", value: (d) => SHOULD.find((s) => s.value === d.mark?.should)?.label || "" },
  { label: "Your note", value: (d) => d.mark?.note || "" },
  { label: "Link", value: (d) => d.url || "" },
];

function changeText(d) {
  const c = d.changed || [];
  const out = [];
  if (c.includes("kind")) out.push(`type ${kindOf(d.rules.category)} → ${kindOf(d.final.category)}`);
  if (c.includes("place")) out.push(`place ${d.rules.place} → ${d.final.place}`);
  return out.join(" · ");
}

// What the report is now, after a mark or anything else.
function reportNow(r) {
  if (!r) return "";
  if (isBinned(r)) return r.mergedInto ? "joined to another report" : "in the Bin";
  return { resolved: "resolved", verified: "verified", false: "marked false" }[r.status] || "live";
}
const REMOVES = ["not", "foreign", "duplicate"];
// What saving a correction does to the report, before you save it.
function effect(should, r) {
  if (!r) return "This story has no report of its own to change.";
  if (isBinned(r)) return r.mergedInto ? "The report was joined to another one about the same incident." : "The report is already in the Bin.";
  if (REMOVES.includes(should)) return "The report moves to the Bin straight away. You can restore it from there.";
  if (should === "past") return r.status === "resolved" ? "The report is already Resolved." : "The report is marked Resolved straight away.";
  if (should === "live") return r.status === "resolved" ? "The report goes live again straight away." : "The report is already live.";
  if (should === "kind") return "The report changes to the type you pick.";
  if (should === "place") return "The edit window opens next, so you can set the right place.";
  return "";
}

function DecisionRow({ d, busy, onRemove, onRight, onWrong, onUndo, onPublish, request }) {
  const changed = d.changed?.length > 0;
  const more = changeText(d);
  const unused = d.ai?.unsure ? "Not sure enough, so the rules decided." : d.ai?.held ? "You switched this kind of change off, so the rules decided." : "";
  return (
    <li className="py-3 space-y-1.5">
      <a href={d.url} target="_blank" rel="noreferrer" className="block text-[13px] font-semibold text-slate-900 hover:underline break-words">
        {d.title}
        <ExternalLink size={12} className="inline ml-1 text-slate-400" aria-hidden="true" />
      </a>
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
        {changed && d.rules?.decision !== d.final?.decision ? (
          <>
            <span>Rules:</span>
            <Pill decision={d.rules.decision} />
            <ArrowRight size={13} aria-hidden="true" />
            <span>AI:</span>
            <Pill decision={d.final.decision} />
          </>
        ) : (
          <>
            <Pill decision={d.final?.decision} />
            <span>{changed ? "The AI corrected it" : d.ai?.unsure || d.ai?.held ? "Decided by the rules" : "The rules and the AI agreed"}</span>
          </>
        )}
        {d.missed && <span className="h-[22px] px-2 rounded-full bg-teal-100 text-teal-800 text-[11px] font-semibold inline-flex items-center">Found by the AI</span>}
        {d.recheck && <span className="h-[22px] px-2 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold inline-flex items-center">Checked again</span>}
      </div>
      <p className="text-[13px] text-slate-700">
        AI: {saidText(d.ai)} <span className="text-slate-500">({Math.round((d.ai?.sure || 0) * 100)}% sure)</span>
        {d.ai?.why && <span className="text-slate-600">. “{d.ai.why}”</span>}
      </p>
      {happenedText(d.final?.at ? { incidentAt: d.final.at, incidentPrecision: d.final.atPrecision } : d.report) && (
        <p className="text-xs text-slate-600">Happened {happenedText(d.final?.at ? { incidentAt: d.final.at, incidentPrecision: d.final.atPrecision } : d.report)}</p>
      )}
      {readText(d) && <p className="text-xs text-slate-600 first-letter:uppercase">{readText(d)}</p>}
      {more && <p className="text-xs font-semibold text-indigo-700">Corrected {more}</p>}
      {unused && <p className="text-xs text-amber-800">{unused}</p>}
      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <span className="text-[11px] text-slate-500 mr-auto">
          {[d.outlet, d.at && timeAgo({ toMillis: () => d.at })].filter(Boolean).join(" · ")}
          {d.id && (
            <>
              {" · "}
              <Link to={`/report/${d.id}`} className="font-semibold text-blue-700">
                Open report
              </Link>
              {d.report && ` (${reportNow(d.report)})`}
            </>
          )}
        </span>
        {d.mark ? (
          <span className={`text-xs font-semibold inline-flex items-center gap-1 ${d.mark.verdict === "right" ? "text-green-700" : "text-rose-700"}`}>
            <Check size={14} aria-hidden="true" />
            {d.mark.verdict === "right" ? "Marked right" : `Marked wrong: ${(SHOULD.find((s) => s.value === d.mark.should)?.label || "").toLowerCase()}`}
            <button type="button" disabled={busy} onClick={() => onUndo(d)} className="ml-1 font-medium text-slate-500 underline">
              Undo
            </button>
          </span>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => onRight(d)} className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-green-50">
              <ThumbsUp size={13} aria-hidden="true" />
              Right
            </button>
            <button type="button" disabled={busy} onClick={() => onWrong(d)} className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-rose-50">
              <ThumbsDown size={13} aria-hidden="true" />
              Wrong
            </button>
          </>
        )}
        {d.mark?.verdict === "wrong" && d.own && !isBinned(d.own) && (REMOVES.includes(d.mark.should) || d.mark.should === "place") && (
          <button type="button" disabled={busy} onClick={() => onRemove(d)} className="h-8 px-2.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-xs font-semibold inline-flex items-center gap-1">
            <Trash2 size={13} aria-hidden="true" />
            Remove the report
          </button>
        )}
        {d.mark?.verdict === "wrong" && d.mark.should === "live" && !d.id && !request && (
          <button type="button" onClick={() => onPublish({ ...d, category: d.final?.category || d.ai?.kind || null })} className="h-8 px-2.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 text-xs font-semibold inline-flex items-center gap-1">
            <Send size={13} aria-hidden="true" />
            Publish it
          </button>
        )}
        {request && <span className="text-xs font-semibold text-indigo-700">{request.status === "done" ? "Posted" : request.status === "failed" ? "Couldn't post" : "Queued: posts on the next run"}</span>}
      </div>
    </li>
  );
}

function WrongSheet({ d, onClose, onSave }) {
  const [should, setShould] = useState("");
  const [note, setNote] = useState("");
  const [toType, setToType] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Sheet title="What should it have been?" onClose={() => !busy && onClose()}>
      <div className="space-y-3 pt-1">
        <h2 className="text-lg font-bold pr-10">What should it have been?</h2>
        <p className="text-[13px] text-slate-600 line-clamp-2">{d.title}</p>
        <div className="grid sm:grid-cols-2 gap-2" role="radiogroup" aria-label="What should it have been?">
          {SHOULD.map((s) => (
            <button
              key={s.value}
              type="button"
              role="radio"
              aria-checked={should === s.value}
              onClick={() => setShould(s.value)}
              className={`min-h-11 px-3 py-2 rounded-xl border text-left text-sm font-semibold ${should === s.value ? "border-blue-600 bg-blue-50 text-blue-800" : "border-slate-200 bg-white"}`}
            >
              {s.label}
            </button>
          ))}
        </div>
        {should === "kind" && d.own && (
          <select aria-label="Right type" value={toType} onChange={(e) => setToType(e.target.value)} className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm bg-white">
            <option value="">Pick the right type…</option>
            {CATEGORIES.filter((c) => c.value !== d.own.typeValue).map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        )}
        <label className="block text-sm font-semibold">
          Why? <span className="font-normal text-slate-500">(optional, helps it learn)</span>
          <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="e.g. this was a military operation" className="mt-1 w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-normal" />
        </label>
        {should && <p className="text-[13px] font-medium text-slate-800 bg-slate-50 rounded-xl px-3 py-2">{effect(should, d.own)}</p>}
        <p className="text-xs text-slate-500">The AI also sees your latest corrections as examples from the next run on.</p>
        {error && <p className="text-sm text-rose-700">{error}</p>}
        <button
          type="button"
          disabled={!should || busy || (should === "kind" && d.own && !toType)}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              await onSave({ should, note }, toType);
            } catch (err) {
              console.error(err);
              setError("That didn't save. Check that the latest rules are published.");
              setBusy(false);
            }
          }}
          className="w-full h-12 rounded-2xl bg-blue-600 text-white font-semibold disabled:opacity-50"
        >
          Save correction
        </button>
      </div>
    </Sheet>
  );
}

const FILTERS = [
  { value: "changed", label: "Changed by the AI" },
  { value: "all", label: "All" },
  { value: "wrong", label: "Marked wrong" },
];

export function AiDecisions({ runs, requests, reports, onEditPlace, onPublish, onNotice }) {
  const { user } = useAuth();
  const [marks, setMarks] = useState({});
  const [filter, setFilter] = useState("all");
  const [wrong, setWrong] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => watchAiFeedback(setMarks), []);
  const all = useMemo(() => {
    const byId = new Map((reports || []).map((r) => [r.id, r]));
    return decisionsFrom(runs || []).map((d) => {
      const report = byId.get(d.id) || null;
      // own: the report made from this very story. A story that only joined another report must not
      // take that report down with it.
      return { ...d, report, own: d.final?.decision === "merge" ? null : report, mark: marks[feedbackId(d.url || d.title)] || null };
    });
  }, [runs, marks, reports]);
  const list = all.filter((d) => (filter === "changed" ? d.changed.length : filter === "wrong" ? d.mark?.verdict === "wrong" : true));
  const right = Object.values(marks).filter((m) => m.verdict === "right").length;
  const bad = Object.values(marks).filter((m) => m.verdict === "wrong").length;

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      console.error(err);
      onNotice({ kind: "error", text: "That didn't save. Check that the latest rules are published." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      title="AI decisions"
      subtitle={right + bad ? `You marked ${right} of ${right + bad} right.` : "Each story the AI read, and why. Mark the ones it got right or wrong."}
      action={all.length ? <ExportButton onClick={() => downloadCsv("ai-decisions", all, COLUMNS)} /> : null}
    >
      <div className={card}>
        <div role="tablist" aria-label="Which decisions" className="inline-flex max-w-full bg-slate-100 rounded-full p-[3px] mb-1">
          {FILTERS.map((f) => (
            <button key={f.value} type="button" role="tab" aria-selected={filter === f.value} onClick={() => setFilter(f.value)} className={`h-8 px-3 rounded-full text-xs font-semibold whitespace-nowrap ${filter === f.value ? "bg-white text-ink shadow-sm" : "text-slate-600"}`}>
              {f.label}
            </button>
          ))}
        </div>
        <PreviewList
          title="AI decisions"
          items={list}
          preview={4}
          searchFields={(d) => [d.title, d.outlet, d.ai?.why, d.final?.place, kindOf(d.final?.category)]}
          empty={<p className="py-3 text-[13px] text-slate-500">{!runs ? "Loading…" : filter === "all" ? "The AI hasn't read any stories in recent runs." : "None in recent runs."}</p>}
          renderItem={(d) => (
            <DecisionRow
              key={d.url || d.title}
              d={d}
              busy={busy}
              request={requests?.[d.url]}
              onRight={(x) => run(() => markDecision(user, x, { verdict: "right", said: saidText(x.ai) }))}
              onWrong={setWrong}
              onRemove={(x) => run(async () => onNotice({ kind: "success", text: await applyCorrection(user, x.own, x.mark.should === "place" ? "foreign" : x.mark.should) }))}
              onUndo={(x) =>
                run(async () => {
                  await unmarkDecision(x);
                  // It was this mark that binned it: bring it back.
                  if (x.own && isBinned(x.own) && x.mark?.verdict === "wrong" && REMOVES.includes(x.mark.should) && / \(news\)$/.test(x.own.binReason || "")) {
                    await restoreReport(user, x.own);
                    onNotice({ kind: "success", text: "Mark removed, and the report is back." });
                  }
                })
              }
              onPublish={onPublish}
            />
          )}
        />
      </div>
      {wrong && (
        <WrongSheet
          d={wrong}
          onClose={() => setWrong(null)}
          onSave={async (v, toType) => {
            await markDecision(user, wrong, { verdict: "wrong", said: saidText(wrong.ai), ...v });
            const r = wrong.own && !isBinned(wrong.own) ? wrong.own : null;
            const did = r ? await applyCorrection(user, r, v.should, toType) : "";
            setWrong(null);
            if (r && v.should === "place") {
              await noteWrongPlace(user, r);
              onEditPlace(r);
              return;
            }
            onNotice({ kind: "success", text: `Saved. ${did || "The AI will see this correction from the next run on."}` });
          }}
        />
      )}
    </Section>
  );
}

const COMPANY = { groq: "Groq", gemini: "Gemini", cloudflare: "Cloudflare", openrouter: "OpenRouter" };
function Usage({ usage }) {
  const today = new Date().toISOString().slice(0, 10);
  const lanes = usage?.day === today ? usage.lanes || [] : [];
  const rows = [...new Set((usage?.lanes || []).map((l) => l.provider))].map((id) => {
    const mine = lanes.filter((l) => l.provider === id);
    const sum = (k) => mine.reduce((n, l) => n + l[k], 0);
    const pct = !mine.length ? 0 : mine.every((l) => l.out) ? 100 : Math.min(100, Math.round(Math.max(sum("req") / sum("rpd"), sum("tokens") / sum("tpd")) * 100));
    return { id, pct, req: sum("req"), problem: mine.length > 0 && mine.every((l) => l.problem) ? mine[0].problem : "" };
  });
  return (
    <div className="space-y-2.5">
      <p className="text-[13px] font-semibold">Free allowance used today</p>
      {!rows.length && <p className="text-xs text-slate-500">Shows after the next run.</p>}
      {rows.map((r) => (
        <div key={r.id}>
          <div className="flex items-baseline justify-between text-[13px]">
            <span>{COMPANY[r.id] || r.id}</span>
            <span className="tabular-nums text-slate-600">
              {r.problem ? "key not accepted" : `${r.req} request${r.req === 1 ? "" : "s"} · ${r.pct}%`}
            </span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-slate-100 overflow-hidden" role="img" aria-label={`${COMPANY[r.id] || r.id}: ${r.pct}% used`}>
            <span className={`block h-full rounded-full ${r.pct >= 85 ? "bg-amber-500" : "bg-teal-600"}`} style={{ width: `${r.pct}%` }} />
          </div>
        </div>
      ))}
      <p className="text-xs text-slate-500">It's spread over the day, and some is kept for auto-moderation. {rows.length > 1 ? "If one runs out, the next carries on." : "If it runs out, the rules carry on alone. Add another company's free key in Settings for more."} It starts again at 1 am.</p>
    </div>
  );
}

export function AiTuning({ on, onNotice }) {
  const { user } = useAuth();
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState(null);
  const [usage, setUsage] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => watchAiTuning(setSaved), []);
  useEffect(() => watchAiUsage(setUsage), []);
  const s = draft || saved;
  const dirty = draft && saved && JSON.stringify({ ...draft, instructions: draft.instructions.trim() }) !== JSON.stringify(saved);
  const change = (patch) => setDraft({ ...s, ...patch });

  async function save() {
    setBusy(true);
    try {
      await saveAiTuning(user, draft, saved);
      setDraft(null);
      onNotice({ kind: "success", text: "AI settings saved. They take effect on the next run." });
    } catch (err) {
      console.error(err);
      onNotice({ kind: "error", text: "Couldn't save the AI settings. Check that the latest rules are published." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Tune the AI" subtitle={on ? "How much say it has over the rules." : "Used once a free key is saved in Settings → AI reader."}>
      <div className={`${card} space-y-5`}>
        <Usage usage={usage} />
        {!s ? (
          <p className="text-[13px] text-slate-500">Loading…</p>
        ) : (
          <>
            <div>
              <label htmlFor="ai-sure" className="flex items-baseline justify-between text-[13px]">
                <span className="font-semibold">How sure it must be to overrule the rules</span>
                <span className="font-bold tabular-nums">{Math.round(s.sure * 100)}%</span>
              </label>
              <input id="ai-sure" type="range" min={AI_SURE.min} max={AI_SURE.max} step={AI_SURE.step} value={s.sure} onChange={(e) => change({ sure: Math.round(Number(e.target.value) * 100) / 100 })} className="mt-1.5 w-full accent-blue-600" />
              <p className="flex justify-between text-xs text-slate-500">
                <span>Changes more</span>
                <span>More careful</span>
              </p>
            </div>
            <fieldset>
              <legend className="text-[13px] font-semibold mb-1">What it may do</legend>
              {AI_MAY.map((m) => (
                <label key={m.id} className="flex items-start gap-2.5 py-1.5 cursor-pointer">
                  <input type="checkbox" checked={s.may[m.id]} onChange={(e) => change({ may: { ...s.may, [m.id]: e.target.checked } })} className="mt-0.5 h-[18px] w-[18px] accent-blue-600 shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium">{m.label}</span>
                    <span className="block text-xs text-slate-500">{m.hint}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <div>
              <label htmlFor="ai-notes" className="block text-[13px] font-semibold">
                Your own instructions
              </label>
              <textarea
                id="ai-notes"
                value={s.instructions}
                maxLength={MAX_INSTRUCTIONS}
                onChange={(e) => change({ instructions: e.target.value })}
                rows={4}
                placeholder={"Plain English, e.g.\nIgnore military operations against bandits.\nTreat fuel tanker accidents as fires if there was an explosion."}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-slate-500">
                {s.instructions.length} of {MAX_INSTRUCTIONS}. Shorter instructions leave more of the free allowance for stories.
              </p>
            </div>
            <div className="flex gap-2">
              <button type="button" disabled={!dirty || busy} onClick={save} className="h-11 px-5 rounded-xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-50">
                Save changes
              </button>
              {dirty && (
                <button type="button" disabled={busy} onClick={() => setDraft(null)} className="h-11 px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold">
                  Cancel
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </Section>
  );
}
