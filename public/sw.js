// FamilySocial service worker: push and notification taps only.
// No offline caching of content (private family data stays off the device cache).

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = data.title || "FamilySocial";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "Something new is waiting.",
      icon: "/brand/familysocial-icon-192.png",
      badge: "/brand/familysocial-icon-192.png",
      tag: data.tag,
      data: { url: data.url || "/notifications" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path =
    (event.notification.data && event.notification.data.url) ||
    "/notifications";
  const url = new URL(path, self.location.origin).href;
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windows) => {
        for (const w of windows) {
          if (w.url.startsWith(self.location.origin) && "focus" in w) {
            w.navigate(url);
            return w.focus();
          }
        }
        return self.clients.openWindow(url);
      }),
  );
});
