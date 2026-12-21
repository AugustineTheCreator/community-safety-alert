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
      icon,
      badge: icon,
      data: { url: d.url || "./alerts" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "./", self.registration.scope).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const w of windows) {
        if (w.url.startsWith(self.registration.scope)) {
          await w.focus();
          if ("navigate" in w) await w.navigate(url);
          return;
        }
      }
      await self.clients.openWindow(url);
    })()
  );
});
