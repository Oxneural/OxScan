import webpush from "web-push";
import { prisma } from "./prisma";

const EXACT_PUSH_HOSTS = new Set([
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "push.services.mozilla.com",
]);

const SUFFIX_PUSH_HOSTS = [
  ".push.apple.com",
  ".notify.windows.com",
  ".push.samsungosp.com",
];

/** Validates that a Web Push subscription URL uses HTTPS and a known browser push service. */
export function isTrustedPushEndpoint(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    return (
      EXACT_PUSH_HOSTS.has(host) ||
      SUFFIX_PUSH_HOSTS.some((suffix) => host.endsWith(suffix))
    );
  } catch {
    return false;
  }
}

export function pushConfigured(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

export function vapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY || null;
}

let vapidInitialized = false;

function ensureVapid(): boolean {
  if (!pushConfigured()) return false;
  if (!vapidInitialized) {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || "mailto:alerts@menuqr.local",
      process.env.VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!,
    );
    vapidInitialized = true;
  }
  return true;
}

export async function sendRestaurantPush({
  restaurantId,
  roles,
  title,
  body,
  url,
  tag,
  requireInteraction = false,
}: {
  restaurantId: string;
  roles: string[];
  title: string;
  body: string;
  url: string;
  tag: string;
  requireInteraction?: boolean;
}) {
  if (!ensureVapid()) return;

  try {
    const staffRoles = roles.filter((r) => r !== "admin");
    const includeAdmin = roles.includes("admin");

    const subscriptions = await prisma.pushSubscription.findMany({
      where: {
        OR: [
          ...(staffRoles.length
            ? [
                {
                  restaurantId,
                  user: {
                    isActive: true,
                    restaurantId,
                    role: { in: staffRoles },
                  },
                },
              ]
            : []),
          ...(includeAdmin
            ? [
                {
                  user: { isActive: true, role: "admin" },
                  OR: [{ restaurantId }, { restaurantId: null }],
                },
              ]
            : []),
        ],
      },
      select: { id: true, endpoint: true, p256dh: true, auth: true },
    });

    if (!subscriptions.length) return;

    const payload = JSON.stringify({
      title,
      body,
      url,
      tag,
      restaurantId,
      requireInteraction,
    });

    const staleIds: string[] = [];
    await Promise.allSettled(
      subscriptions.map(async (sub) => {
        if (!isTrustedPushEndpoint(sub.endpoint)) {
          staleIds.push(sub.id);
          return;
        }
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload,
            { TTL: 120, timeout: 5000 },
          );
        } catch (err) {
          const status = (err as { statusCode?: number })?.statusCode;
          if (status === 404 || status === 410) {
            staleIds.push(sub.id);
          }
        }
      }),
    );

    if (staleIds.length) {
      await prisma.pushSubscription.deleteMany({
        where: { id: { in: staleIds } },
      });
    }
  } catch (error) {
    console.error("Web Push dispatch error:", error);
  }
}
