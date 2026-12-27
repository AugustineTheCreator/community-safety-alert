// Danger spots in words.
import { tr, trn } from "../i18n";
import { dateKnown } from "./dangerRule";
import { happenedText } from "./happened";
import { whenMs } from "./happenedAt";

const KIND = {
  crash: (n) => trn(n, "{0} crash", "{0} crashes"),
  kidnap: (n) => trn(n, "{0} kidnapping", "{0} kidnappings"),
  robbery: (n) => trn(n, "{0} robbery", "{0} robberies"),
  attack: (n) => trn(n, "{0} attack", "{0} attacks"),
  tanker: (n) => trn(n, "{0} tanker fire", "{0} tanker fires"),
  flood: (n) => trn(n, "{0} flood", "{0} floods"),
};
export const kindText = ({ kind, count }) => KIND[kind](count);
export const countText = (d) => d.kinds.map(kindText).join(", ");
export const spotText = (d) => (d.spot ? tr("{0} of them around {1}", d.spot.count, d.spot.name) : "");
export const weekText = (d) => (d.week ? tr("{0} in the past 7 days", d.week) : tr("None in the past 7 days"));
// "Happened Thu 24 Dec", or the day it was in the news when the story didn't say.
export function dayText(r) {
  const day = happenedText(r) || new Date(whenMs(r)).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Lagos" });
  return dateKnown(r) ? tr("Happened {0}", day) : tr("In the news {0}", day);
}
export function adviceText(d) {
  if (d.serious) return tr("Travel in daylight, don't stop in quiet places, and tell someone your route.");
  if (d.kinds[0]?.kind === "flood") return tr("Don't drive through moving water. Turn back and wait.");
  return tr("Slow down, keep your distance, and avoid travelling at night if you can.");
}
export const roadUrl = (id) => `${window.location.origin}${import.meta.env.BASE_URL}?road=${id}`;
