// Phone notifications, added to the app's service worker (see vite.config.js importScripts).
// The news runner sends data-only Firebase Cloud Messaging pushes:
//   { data: { title, body, url, tag } }
// and this shows them, then opens the report when the notification is tapped.
self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { data: { body: event.data ? event.data.text() : "" } };
  }
  const d = payload.data || payload.notification || payload;
  const icon = new URL("icons/pwa-192.png", self.registration.scope).href;
  event.waitUntil(
    self.registration.showNotification(d.title || "Community Safety Alert", {
      body: d.body || "",
      tag: d.tag || undefined,
      // An update takes the place of the first alert, and still makes a sound.
      renotify: Boolean(d.tag && d.renotify),
      icon,
      badge: icon,
      data: { url: d.url || "./alerts" },
    })
  );
});

// A tap opens the page the notification is about.
//
// On Android it always opens the address itself. Chrome shows it in the installed app when there
// is one. Asking an already open copy to come forward instead doesn't work in Firefox: Firefox
// comes to the front on whatever tab was used last.
// Elsewhere (iPhone, computers) an open copy is brought forward and moves to the page by itself
// (src/lib/openFromPush.js), or is sent there if it doesn't answer.
const ANDROID = /Android/i.test(self.navigator?.userAgent || "");
const ANSWER_MS = 1500;

function askToOpen(client, url) {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(false), ANSWER_MS);
    channel.port1.onmessage = () => {
      clearTimeout(timer);
      resolve(true);
    };
    client.postMessage({ type: "csa.open", url }, [channel.port2]);
  });
}

async function openPage(url) {
  if (ANDROID) return self.clients.openWindow(url);
  const windows = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).filter((w) => w.url.startsWith(self.registration.scope));
  const client = windows.find((w) => w.focused) || windows.find((w) => w.visibilityState === "visible") || windows[0];
  if (!client) return self.clients.openWindow(url);
  try {
    await client.focus();
  } catch {
    return self.clients.openWindow(url);
  }
  if (!(await askToOpen(client, url))) await client.navigate(url);
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // The runner writes addresses for GitHub Pages; on the short address the same page has no folder in front.
  const page = String(event.notification.data?.url || "./").replace(/^\/community-safety-alert\//, "./");
  const url = new URL(page, self.registration.scope).href;
  event.waitUntil(openPage(url).catch((err) => console.warn("[push] couldn't open the page:", err)));
});
