// What the app keeps about people, who sees it, and what they can do (constants/privacy.js).
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Mail } from "lucide-react";
import { PRIVACY, PRIVACY_UPDATED } from "../constants/privacy";
import { getContact } from "../lib/contact";
import PageHeader from "../components/shell/PageHeader";
import { tr } from "../i18n";

export default function PrivacyPage() {
  const [email, setEmail] = useState("");
  useEffect(() => {
    let off = false;
    getContact().then((e) => !off && setEmail(e));
    return () => {
      off = true;
    };
  }, []);
  const day = new Date(`${PRIVACY_UPDATED}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return (
    <div className="max-w-lg md:max-w-2xl mx-auto px-4 lg:px-8 pt-[calc(16px+env(safe-area-inset-top))] lg:pt-8 pb-12 space-y-7">
      <PageHeader title={tr("Privacy")} subtitle={tr("What we keep about you, and why")} />
      {PRIVACY.map((s) => (
        <section key={s.id} aria-labelledby={`p-${s.id}`} className={s.id === "short" ? "rounded-[20px] bg-blue-700 text-white p-5" : ""}>
          <h2 id={`p-${s.id}`} className="text-[17px] font-bold">
            {tr(s.title)}
          </h2>
          <ul className="mt-2.5 space-y-2.5 text-[15px] leading-relaxed">
            {s.items.map((x) => (
              <li key={x.text} className={x.title ? "" : "flex gap-2.5"}>
                {x.title ? (
                  <>
                    <span className="block font-semibold">{tr(x.title)}</span>
                    <span className="block text-slate-700">{tr(x.text)}</span>
                  </>
                ) : (
                  <>
                    <span aria-hidden="true" className={`mt-[10px] h-1.5 w-1.5 shrink-0 rounded-full ${s.id === "short" ? "bg-white" : "bg-slate-400"}`} />
                    <span className={s.id === "short" ? "" : "text-slate-700"}>{tr(x.text)}</span>
                  </>
                )}
              </li>
            ))}
          </ul>
          {s.id === "choices" && (
            <Link to="/account" className="mt-3 inline-block text-[15px] font-semibold text-blue-700 underline underline-offset-2">
              {tr("Go to Your account")}
            </Link>
          )}
        </section>
      ))}
      <section aria-labelledby="p-ask">
        <h2 id="p-ask" className="text-[17px] font-bold">
          {tr("Ask us")}
        </h2>
        {email && (
          <>
            <p className="mt-2 text-[15px] text-slate-700">{tr("Want to see, correct or remove something about you? Write to us.")}</p>
            <a href={`mailto:${email}`} className="mt-2 inline-flex items-center gap-2 text-[15px] font-semibold text-blue-700 break-all">
              <Mail size={18} className="shrink-0" aria-hidden="true" />
              {email}
            </a>
          </>
        )}
        <p className="mt-2 text-[15px] text-slate-700">{tr("If you're not happy with our answer, you can complain to the Nigeria Data Protection Commission (NDPC).")}</p>
      </section>
      <p className="text-xs text-slate-500">{tr("Last changed: {0}", day)}</p>
    </div>
  );
}
