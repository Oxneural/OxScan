self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

function queryClientHandled(client, payload) {
  return new Promise((resolve) => {
    if (client.visibilityState !== "visible") {
      resolve(false);
      return;
    }

    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(false), 300);

    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      resolve(Boolean(event.data && event.data.handled));
    };

    try {
      client.postMessage(
        {
          type: "menuqr-push",
          restaurantId: payload.restaurantId || null,
          payload,
        },
        [channel.port2],
      );
    } catch {
      clearTimeout(timer);
      resolve(false);
    }
  });
}

self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { title: "Noiza Alert", body: event.data.text() };
  }

  const title = payload.title || "Noiza Service Alert";
  const options = {
    body: payload.body || "New update on your service board.",
    tag: payload.tag || "noiza-service",
    renotify: true,
    silent: false,
    timestamp: Date.now(),
    requireInteraction: Boolean(payload.requireInteraction),
    vibrate: [220, 100, 220, 100, 220],
    data: {
      url: payload.url || "/service",
    },
  };

  event.waitUntil(
    (async () => {
      if (payload.forceNotification) {
        return self.registration.showNotification(title, options);
      }
      try {
        const clients = await self.clients.matchAll({
          type: "window",
          includeUncontrolled: true,
        });
        const serviceClients = clients.filter((client) => client.url.includes("/service"));
        const results = await Promise.all(
          serviceClients.map((client) => queryClientHandled(client, payload)),
        );

        // Suppress system notification only if a matching visible board confirmed handling it.
        if (results.some(Boolean)) {
          return undefined;
        }
      } catch {
        // Fallback to showing system notification
      }

      return self.registration.showNotification(title, options);
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/service";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client && client.url.includes("/service")) {
          return client.focus().then(() => {
            if ("navigate" in client && client.url !== new URL(targetUrl, self.location.origin).href) {
              return client.navigate(targetUrl);
            }
            return client;
          });
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
