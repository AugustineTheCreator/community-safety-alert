// Home: people missing around your area. Nothing shows when there's nobody.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listMissing } from "../../lib/missing";
import { MISSING, isNear } from "../../lib/missingRule";
import MissingRow from "../MissingRow";
import { tr } from "../../i18n";

export default function MissingCard({ area }) {
  const [list, setList] = useState([]);
  useEffect(() => {
    let off = false;
    listMissing()
      .then((l) => !off && setList(l))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, []);
  const near = list.filter((m) => m.status === "open" && (!area || isNear(m, area, MISSING.nearKm)));
  if (!near.length) return null;
  return (
    <section aria-labelledby="missing-title" className="bg-white border border-red-200 rounded-[20px] overflow-hidden">
      <div className="flex items-baseline justify-between px-3.5 pt-3">
        <h2 id="missing-title" className="text-[15px] font-bold text-red-800">
          {area ? tr("Missing near you") : tr("Missing persons")}
        </h2>
        <Link to="/missing" className="text-[13px] font-semibold text-blue-700">
          {tr("See all")}
        </Link>
      </div>
      <div className="divide-y divide-slate-100">
        {near.slice(0, 2).map((m) => (
          <MissingRow key={m.id} m={m} />
        ))}
      </div>
    </section>
  );
}
