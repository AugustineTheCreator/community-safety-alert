import { Phone, Zap } from "lucide-react";
import { Link } from "react-router-dom";
import { isLagos } from "../../lib/area";

// "In danger right now?": Call 112 and Quick report, plus 767 in Lagos.
export default function EmergencyCard({ area }) {
  return (
    <section aria-label="Emergency" className="bg-white border border-red-200 rounded-[20px] p-3.5 space-y-2.5">
      <p className="text-sm font-semibold text-red-800">In danger right now?</p>
      <div className="grid grid-cols-2 gap-2.5">
        <a
          href="tel:112"
          className="h-[52px] rounded-[14px] bg-red-600 text-white font-semibold flex items-center justify-center gap-2 hover:bg-red-700"
        >
          <Phone size={18} aria-hidden="true" />
          Call 112
        </a>
        <Link
          to="/quick"
          className="h-[52px] rounded-[14px] bg-red-50 border border-red-300 text-red-700 font-semibold flex items-center justify-center gap-2 hover:bg-red-100"
        >
          <Zap size={18} aria-hidden="true" />
          Quick report
        </Link>
      </div>
      {(!area || isLagos(area)) && (
        <p className="text-xs text-red-900">
          Lagos emergency line:{" "}
          <a href="tel:767" className="font-semibold text-red-700">
            767
          </a>
        </p>
      )}
    </section>
  );
}
