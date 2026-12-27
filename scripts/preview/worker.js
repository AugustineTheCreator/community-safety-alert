// The app's short address: a small free helper on Cloudflare Pages (safetyalert.pages.dev).
//   /r/<id>  a report    /g/<id>  a group    /m/<id>  a missing person    /road/<id>  a road    /app  the app
//   Everything else is the app itself: the copy built for this address, read from GitHub Pages (web/), so it
//   updates by itself with every deploy.
//   WhatsApp, Facebook, X… get the report's title, words and picture, read live from the database.
//   People go straight on to the report in the app.
// Hidden, binned and deleted reports can't be read here (the database rules decide), so they only show
// the app's own card. It holds no keys and saves nothing.
//
// Cloudflare runs the bundled copy: npm run build:preview → scripts/preview/dist/worker.txt (on Pages it's
// uploaded as _worker.js).
import { cardFacts, cardSig, cut, kindOf } from "../../src/lib/cardRule.js";

const APP = "https://augustinethecreator.github.io/community-safety-alert/";
const SITE = `${APP}web/`;
const BOTS = /whatsapp|facebookexternalhit|facebot|twitterbot|telegrambot|slackbot|slack-img|discordbot|linkedinbot|skypeuripreview|pinterest|redditbot|snapchat|instagram.*bot|applebot|googlebot|bingbot|embedly|iframely|vkshare|viber|signal|mastodon|bluesky|cardyb|\bbot\b|crawler|spider|preview/i;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Firestore's REST answer → plain values.
const plain = (v) => {
  if (!v) return null;
  if ("mapValue" in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, plain(x)]));
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(plain);
  if ("timestampValue" in v) return Date.parse(v.timestampValue);
  if ("integerValue" in v) return Number(v.integerValue);
  return Object.values(v)[0];
};

let project = null; // the database's name, from the app's own site
async function read(path, fields) {
  if (!project) {
    const r = await fetch(`${APP}preview.json`, { cf: { cacheTtl: 3600, cacheEverything: true } });
    if (!r.ok) throw new Error("preview.json is missing");
    project = (await r.json()).projectId;
  }
  const url = new URL(`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/${path}`);
  for (const f of fields) url.searchParams.append("mask.fieldPaths", f);
  const r = await fetch(url);
  if (!r.ok) return null;
  return plain({ mapValue: { fields: (await r.json()).fields } });
}
const FIELDS = ["typeValue", "severity", "description", "location", "locationName", "area", "status", "hidden", "createdAt", "incidentAt", "reporterKind", "source", "mergedInto"];
async function report(id) {
  let r = await read(`incidents/${id}`, FIELDS);
  // Joined to another report of the same incident: show that one.
  if (r?.mergedInto && /^[\w-]{1,64}$/.test(r.mergedInto)) r = await read(`incidents/${r.mergedInto}`, FIELDS).then((x) => x && { ...x, id: r.mergedInto });
  return r && r.hidden === false ? { id, ...r } : null;
}

// Groups, missing persons and roads: what the preview says. Only what anyone can already see in the app
// (the rules refuse the rest); a missing person's photo is never put in a preview.
const LINKS = {
  g: {
    param: "g",
    async card(id) {
      const g = await read(`groups/${id}`, ["name", "place", "status"]).catch(() => null);
      return g?.name && g.status === "open" ? { title: `Join ${cut(g.name, 60)}`, text: `Get safety alerts for ${cut(g.place || "your area", 80)}. Free, and you join in one tap.` } : null;
    },
  },
  m: {
    param: "m",
    async card(id) {
      const m = await read(`missing/${id}`, ["name", "age", "place", "status", "public"]).catch(() => null);
      if (!m?.name || !m.public) return null;
      if (m.status === "found") return { title: `${cut(m.name, 60)} has been found`, text: "Thank you for looking out." };
      return { title: `Missing: ${cut(m.name, 60)}${Number.isFinite(m.age) ? `, ${m.age}` : ""}`, text: `Last seen: ${cut(m.place || "", 80)}. Open to see the photo, or to send information.` };
    },
  },
  road: { param: "road", card: async () => ({ title: "Check this road before you travel", text: "Crashes, kidnappings and attacks reported on it in the past 30 days." }) },
};
const HOME = { title: "Community Safety Alert", text: "See and report fires, accidents, crime and other emergencies near you, in real time. Free." };

function page({ url, go, title, text, image }) {
  return `<!doctype html><html lang="en" prefix="og: https://ogp.me/ns#"><head><meta charset="utf-8"><title>${esc(title)}</title>
<meta name="robots" content="noindex"><meta name="description" content="${esc(text)}">
<meta property="og:type" content="article"><meta property="og:site_name" content="Community Safety Alert">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(text)}"><meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(image)}"><meta property="og:image:type" content="image/png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(title)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(text)}"><meta name="twitter:image" content="${esc(image)}">
</head><body><h1>${esc(title)}</h1><p>${esc(text)}</p><p><a href="${esc(go)}">Open in Community Safety Alert</a></p></body></html>`;
}

const png = (body, seconds) => new Response(body, { headers: { "content-type": "image/png", "cache-control": `public, max-age=${seconds}`, "x-content-type-options": "nosniff" } });

async function picture(id, sig) {
  // Read the report first, so a hidden one's picture is never given out.
  const r = await report(id).catch(() => null);
  if (r && cardSig(cardFacts(r)) === sig) {
    const c = await read(`cards/${r.id}`, ["sig", "img"]).catch(() => null);
    if (c?.img && c.sig === sig) {
      const raw = atob(c.img);
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      return png(bytes, 86400);
    }
  }
  // Not drawn yet: the plain one for its type.
  const res = await fetch(r ? `${APP}cards/${kindOf(r)}.png` : `${APP}og-image.png`, { cf: { cacheTtl: 86400, cacheEverything: true } });
  return res.ok ? png(res.body, 300) : new Response("Not found", { status: 404 });
}

// The app's own files. A page address (/alerts, /report/x) gets the front page: the app shows the right one.
async function site(url, request) {
  const file = /\.\w+$/.test(url.pathname);
  const kept = url.pathname.startsWith("/assets/"); // named after their contents, so they never change
  const from = file ? `${SITE}${url.pathname.slice(1)}${url.search}` : `${SITE}index.html`;
  const get = (address, cf) => fetch(address, { method: request.method, cf }).catch(() => null);
  let res = await get(from, { cacheTtl: 60, cacheEverything: true });
  // Right after an update a new file can be a moment late.
  if (kept && !res?.ok) res = await get(`${from}?again=${Date.now()}`, { cacheTtl: 0 });
  if (!res?.ok) {
    const gone = file && res?.status === 404;
    return new Response(gone ? "Not found" : "Safety Alert can't be reached right now. Please try again in a minute.", { status: gone ? 404 : 503, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  }
  const headers = new Headers({ "cache-control": kept ? "public, max-age=31536000, immutable" : "no-cache", "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin" });
  for (const h of ["content-type", "etag", "last-modified"]) if (res.headers.get(h)) headers.set(h, res.headers.get(h));
  return new Response(res.body, { status: 200, headers });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Not allowed", { status: 405 });
    const img = url.pathname.match(/^\/i\/([\w-]{1,64})\/(\w{1,12})\.png$/);
    if (img) return picture(img[1], img[2]);
    const id = url.pathname.match(/^\/r\/([\w-]{1,64})\/?$/)?.[1];
    const [, kind, key] = url.pathname.match(/^\/(g|m|road)\/([\w-]{1,64})\/?$/) || [];
    const invite = /^\/app\/?$/.test(url.pathname); // the link that invites people to the app
    if (!id && !kind && !invite) return site(url, request);
    const go = `${url.origin}/?${invite ? "s=invite" : id ? `r=${encodeURIComponent(id)}` : `${LINKS[kind].param}=${encodeURIComponent(key)}`}`;
    if (!BOTS.test(request.headers.get("user-agent") || "")) return new Response(null, { status: 302, headers: { location: go, "cache-control": "no-store" } });
    const other = kind ? await LINKS[kind].card(key) : null;
    const r = id ? await report(id).catch(() => null) : null;
    const f = r && cardFacts(r);
    const html = page(
      f
        ? {
            url: `${url.origin}/r/${id}`,
            go,
            title: `${f.state === "false" ? "False report: " : f.state === "resolved" ? "Resolved: " : ""}${f.title}, ${f.place}`,
            text: `${[!["false", "resolved", "record"].includes(f.state) && f.severity, f.stateText, f.day, f.from].filter(Boolean).join(" · ")}. ${cut(f.text, 200)}`,
            image: `${url.origin}/i/${id}/${cardSig(f)}.png`,
          }
        : { url: `${url.origin}${url.pathname}`, go, ...(other || HOME), image: `${url.origin}/og-image.png` },
    );
    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60", "content-security-policy": "default-src 'none'" } });
  },
};
