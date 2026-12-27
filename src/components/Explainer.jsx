// "How it works" pop-ups: a small picture made of the app's own pieces, then numbered steps.
//   <HowLink id="badges">What do badges mean?</HowLink>   a link that opens the pop-up
//   <ExplainerSection id="badges" />                       the same, as a card (Safety tab)
// Text lives in constants/explainers.js.
import { useState } from "react";
import { House, Award, BadgeCheck, Bell, Camera, Car, ChevronDown, ChevronRight, EyeOff, Flag, Hourglass, Info, MapPin, MapPinned, Minus, QrCode, Route, ShieldCheck, TrendingDown, TrendingUp, TriangleAlert, UserRound, UserRoundSearch, UsersRound } from "lucide-react";
import { EXPLAINERS } from "../constants/explainers";
import Sheet from "./shell/Sheet";
import { tr } from "../i18n";

const DOT = {
  blue: "bg-blue-100 text-blue-700",
  violet: "bg-violet-100 text-violet-700",
  slate: "bg-slate-200 text-slate-700",
  amber: "bg-amber-100 text-amber-800",
  green: "bg-green-100 text-green-700",
  red: "bg-red-100 text-red-700",
};
const ICON = { place: House, level: TrendingUp, badges: Award, verified: BadgeCheck, push: Bell, buttons: Flag, approx: MapPin, hideName: EyeOff, roads: Route, trip: Car, missing: UserRoundSearch, groups: UsersRound, watch: MapPinned, held: Hourglass };

function Frame({ label, children, caption }) {
  return (
    <figure aria-label={label} className="rounded-2xl bg-slate-50 border border-slate-200 p-3">
      <div aria-hidden="true">{children}</div>
      {caption && <figcaption className="mt-2 text-center text-[11px] text-slate-500">{tr(caption)}</figcaption>}
    </figure>
  );
}

function LevelPicture() {
  const rows = [
    { label: "Calm", icon: TrendingDown, tone: "bg-green-50 border-green-200 text-green-800", bars: [5, 4, 6, 5, 2] },
    { label: "As usual", icon: Minus, tone: "bg-blue-50 border-blue-200 text-blue-800", bars: [5, 4, 6, 5, 5] },
    { label: "Busier than usual", icon: TrendingUp, tone: "bg-orange-50 border-orange-200 text-orange-800", bars: [5, 4, 6, 5, 9] },
  ];
  return (
    <Frame label={tr("Picture: three weeks compared with the usual weeks")} caption={tr("Grey bars: usual weeks · coloured bar: this week")}>
      <div className="space-y-1.5">
        {rows.map((r) => (
          <div key={r.label} className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 ${r.tone}`}>
            <r.icon size={15} className="shrink-0" />
            <span className="flex-1 text-[12px] font-semibold">{tr(r.label)}</span>
            <span className="flex items-end gap-[3px] h-6">
              {r.bars.map((h, i) => (
                <span key={i} className={`w-2 rounded-sm ${i === r.bars.length - 1 ? "bg-current" : "bg-slate-300"}`} style={{ height: `${h * 2.4}px` }} />
              ))}
            </span>
          </div>
        ))}
      </div>
    </Frame>
  );
}

function BadgesPicture() {
  return (
    <Frame label={tr("Picture: the two reporter badges")} caption={tr("Shown next to the member's name on their reports")}>
      <div className="flex flex-wrap justify-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full h-[26px] px-2.5 text-xs font-semibold bg-blue-100 text-blue-800">
          <BadgeCheck size={14} /> {tr("Trusted reporter")}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full h-[26px] px-2.5 text-xs font-semibold bg-violet-100 text-violet-800">
          <Award size={14} /> {tr("Top reporter this month")}
        </span>
      </div>
      <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
        {[
          ["5+", "reports"],
          ["3+", "verified"],
          ["0", "false"],
        ].map(([n, l]) => (
          <div key={l} className="rounded-xl bg-white border border-slate-200 py-1.5">
            <p className="text-base font-bold text-blue-800">{n}</p>
            <p className="text-[10px] text-slate-500">{l}</p>
          </div>
        ))}
      </div>
    </Frame>
  );
}

function PushPicture() {
  return (
    <Frame label={tr("Picture: a notification on a phone's lock screen")} caption={tr("High and Critical only · up to 3 at once · never your own")}>
      <div className="rounded-2xl bg-slate-800 p-2.5">
        <div className="rounded-xl bg-white/95 px-3 py-2 flex gap-2.5">
          <span className="h-8 w-8 shrink-0 rounded-lg bg-blue-600 text-white flex items-center justify-center">
            <Bell size={16} />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] text-slate-500">{tr("Community Safety Alert · now")}</p>
            <p className="text-[13px] font-semibold text-slate-900 leading-tight">{tr("High: Fire near Ikeja")}</p>
            <p className="text-[12px] text-slate-600 truncate">{tr("Fire at a shop on Allen Avenue · Allen Avenue, Ikeja")}</p>
          </div>
        </div>
      </div>
    </Frame>
  );
}

function ButtonsPicture() {
  return (
    <Frame label={tr("Picture: the three buttons and what each does")}>
      <div className="grid grid-cols-3 gap-1.5 text-center">
        <div>
          <span className="block h-9 leading-9 rounded-xl border bg-blue-50 border-blue-200 text-blue-700 text-[11px] font-semibold">{tr("Yes, still there")}</span>
          <p className="mt-1 text-[10px] text-slate-500 leading-tight">{tr("counted as confirmed")}</p>
        </div>
        <div>
          <span className="block h-9 leading-9 rounded-xl border bg-white border-slate-200 text-slate-700 text-[11px] font-semibold">{tr("It's over")}</span>
          <p className="mt-1 text-[10px] text-slate-500 leading-tight">{tr("2 people: it fades")}</p>
        </div>
        <div>
          <span className="flex h-9 items-center justify-center gap-1 rounded-xl text-slate-500 text-[11px] font-semibold">
            <Flag size={12} /> {tr("Seems false")}
          </span>
          <p className="mt-1 text-[10px] text-slate-500 leading-tight">{tr("moderators check")}</p>
        </div>
      </div>
    </Frame>
  );
}

function ApproxPicture() {
  return (
    <Frame label={tr("Picture: an exact pin next to an approximate dashed circle")}>
      <div className="grid grid-cols-2 gap-2">
        {[false, true].map((approx) => (
          <div key={String(approx)} className="rounded-xl bg-[#E8F0E3] h-24 relative overflow-hidden">
            <span className="absolute inset-x-0 top-1/2 h-2 bg-white/80" />
            <span className="absolute inset-y-0 left-1/3 w-1.5 bg-white/80" />
            {approx ? (
              <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-16 w-16 rounded-full border-2 border-dashed border-orange-500 bg-orange-400/15" />
            ) : (
              <MapPin size={28} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full text-red-600 fill-red-200" />
            )}
            <span className="absolute bottom-1 inset-x-1 text-center text-[10px] font-semibold text-slate-700 bg-white/85 rounded-md">{approx ? tr("Approximate area") : tr("Exact spot")}</span>
          </div>
        ))}
      </div>
    </Frame>
  );
}

function HideNamePicture() {
  return (
    <Frame label={tr("Picture: what the public sees and what moderators see")}>
      <div className="grid grid-cols-2 gap-2">
        {[
          ["Everyone sees", "Verified member", false],
          ["Moderators see", "Ada Okafor", true],
        ].map(([who, name, mod]) => (
          <div key={who} className="rounded-xl bg-white border border-slate-200 p-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{who}</p>
            <div className="mt-1 flex items-center gap-1.5">
              <span className={`h-6 w-6 rounded-full flex items-center justify-center ${mod ? "bg-amber-100 text-amber-800" : "bg-blue-100 text-blue-700"}`}>
                {mod ? <UserRound size={13} /> : <BadgeCheck size={13} />}
              </span>
              <span className="text-[12px] font-semibold truncate">{name}</span>
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
}

// Three small tiles with arrows between them.
function Flow({ label, steps, tone }) {
  return (
    <Frame label={label}>
      <div className="flex items-start justify-between gap-1">
        {steps.map(({ icon: Icon, text }, i) => (
          <div key={text} className="contents">
            {i > 0 && <ChevronRight size={16} className="mt-3 shrink-0 text-slate-400" />}
            <div className="flex-1 min-w-0 text-center">
              <span className={`mx-auto h-10 w-10 rounded-xl flex items-center justify-center ${DOT[tone]}`}>
                <Icon size={19} />
              </span>
              <p className="mt-1 text-[11px] font-semibold leading-tight text-slate-700">{tr(text)}</p>
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
}

// What the colours on the Roads page mean: in its pop-up and on the page itself.
export function RoadColours() {
  return (
    <ul className="grid gap-1.5 sm:grid-cols-3">
      {[
        { icon: TriangleAlert, tone: "bg-amber-50 border-amber-200 text-amber-900", text: "3 or more incidents" },
        { icon: TriangleAlert, tone: "bg-red-50 border-red-200 text-red-900", text: "People attacked 2 or more times" },
        { icon: Route, tone: "bg-white border-slate-200 text-slate-600", text: "Fewer than that" },
      ].map((x) => (
        <li key={x.text} className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[12px] font-semibold ${x.tone}`}>
          <x.icon size={15} className="shrink-0" aria-hidden="true" />
          {tr(x.text)}
        </li>
      ))}
    </ul>
  );
}
const RoadsPicture = () => (
  <Frame label={tr("Picture: the three colours on the Roads page")}>
    <RoadColours />
  </Frame>
);
const TripPicture = () => <Flow label={tr("Picture: pick a road, get its alerts, arrive")} tone="blue" steps={[{ icon: Route, text: "Pick a road" }, { icon: Bell, text: "Get its alerts" }, { icon: BadgeCheck, text: "Say you've arrived" }]} />;
const MissingPicture = () => <Flow label={tr("Picture: post, check, people nearby are told")} tone="red" steps={[{ icon: Camera, text: "Family posts" }, { icon: ShieldCheck, text: "We check it" }, { icon: Bell, text: "People nearby are told" }]} />;
const GroupsPicture = () => <Flow label={tr("Picture: approved, shared, people join")} tone="blue" steps={[{ icon: ShieldCheck, text: "We approve it" }, { icon: QrCode, text: "Share the code" }, { icon: UsersRound, text: "People join" }]} />;

const PICTURES = {
  roads: RoadsPicture,
  trip: TripPicture,
  missing: MissingPicture,
  groups: GroupsPicture,
  level: LevelPicture,
  badges: BadgesPicture,
  push: PushPicture,
  buttons: ButtonsPicture,
  approx: ApproxPicture,
  hideName: HideNamePicture,
};

export function ExplainerBody({ id }) {
  const e = EXPLAINERS[id];
  const Picture = PICTURES[id];
  return (
    <div className="space-y-3">
      {Picture && <Picture />}
      <ol className="space-y-3">
        {e.steps.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className={`h-7 w-7 shrink-0 rounded-full text-sm font-bold flex items-center justify-center ${DOT[e.tone] || DOT.slate}`}>{i + 1}</span>
            <div>
              <p className="text-sm font-semibold">{tr(s.title)}</p>
              <p className="text-[13px] text-slate-600 leading-snug">{tr(s.text)}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function ExplainerSheet({ id, onClose }) {
  const e = EXPLAINERS[id];
  const Icon = ICON[id] || Info;
  return (
    <Sheet title={tr(e.title)} onClose={onClose}>
      <div className="space-y-4 pt-1">
        <div className="pr-10">
          <h2 className="text-lg font-bold flex items-start gap-2 leading-snug">
            <Icon size={20} className="text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
            {tr(e.title)}
          </h2>
          <p className="mt-1 text-sm text-slate-600">{tr(e.summary)}</p>
        </div>
        <ExplainerBody id={id} />
        <button type="button" onClick={onClose} className="w-full h-12 rounded-2xl bg-slate-900 text-white font-semibold">
          {tr("Got it")}
        </button>
      </div>
    </Sheet>
  );
}

// A small link that opens the pop-up. Stops the click reaching a surrounding card or link.
export function HowLink({ id, children = "How it works", className = "" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={(ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          setOpen(true);
        }}
        className={`inline font-semibold underline underline-offset-2 ${className}`}
      >
        {children}
      </button>
      {open && <ExplainerSheet id={id} onClose={() => setOpen(false)} />}
    </>
  );
}

// A card that folds open, for the Safety tab.
export function ExplainerSection({ id }) {
  const e = EXPLAINERS[id];
  const Icon = ICON[id] || Info;
  const [open, setOpen] = useState(() => typeof location !== "undefined" && location.hash === `#${id}`);
  return (
    <section id={id} className="bg-white border border-slate-200 rounded-[20px]">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="w-full px-3.5 py-3 flex items-center gap-3 text-left">
        <span className={`h-9 w-9 shrink-0 rounded-xl flex items-center justify-center ${DOT[e.tone] || DOT.slate}`}>
          <Icon size={18} aria-hidden="true" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-bold leading-snug">{tr(e.title)}</span>
          <span className="block text-[13px] text-slate-600 leading-snug">{tr(e.summary)}</span>
        </span>
        <ChevronDown size={18} className={`text-slate-400 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="px-3.5 pb-3.5">
          <ExplainerBody id={id} />
        </div>
      )}
    </section>
  );
}
