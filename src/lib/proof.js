// Why a report was verified automatically (scripts/news/verify.js), in words.
//   autoVerify: { on, at, proof: [{ kind: "outlets"|"official"|"news"|"people"|"members"|"trusted", n?, outlet? }] }
import { tr, trn } from "../i18n";

export const isAutoVerified = (r) => r?.status === "verified" && r.autoVerify?.on === true;

function one(p) {
  if (p.kind === "outlets") return tr("reported by {0} news outlets", p.n);
  if (p.kind === "official") return tr("confirmed by {0} in {1} news outlets", p.names, p.n);
  if (p.kind === "news") return tr("matches a news report from {0}", p.outlet);
  if (p.kind === "people") return tr("reported by {0} different people", p.n);
  if (p.kind === "members") return tr("confirmed by {0} members", p.n);
  if (p.kind === "trusted") return trn(p.n, "from a trusted reporter, confirmed by {0} member", "from a trusted reporter, confirmed by {0} members");
  return "";
}
export const proofText = (r) => (r?.autoVerify?.proof || []).map(one).filter(Boolean).join("; ");
