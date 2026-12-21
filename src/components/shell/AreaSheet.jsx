import AreaPicker from "../AreaPicker";
import Sheet from "./Sheet";
import { tr } from "../../i18n";

export default function AreaSheet({ onChoose, onClose }) {
  return (
    <Sheet labelledBy="area-title" onClose={onClose}>
      <h2 id="area-title" className="text-xl font-bold pr-8">
        {tr("Choose your area")}
      </h2>
      <p className="mt-1 mb-4 text-sm text-slate-600">{tr("We'll show what's happening there first. Saved only on this phone.")}</p>
      <AreaPicker onChoose={onChoose} />
    </Sheet>
  );
}
