import { sendNotification, setVapidDetails } from "web-push";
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
    setVapidDetails(
      process.env.VAPID_SUBJECT || "mailto:alerts@menuqr.local",
      process.env.VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!,
    );
    vapidInitialized = true;
  }
  return true;
}

/** Sends a single Web Push payload directly (used for subscription verification/testing). */
export async function sendDirectPush(
  sub: { endpoint: string; p256dh: string; auth: string },
  payload: Record<string, unknown>,
): Promise<{ ok: boolean; statusCode?: number; error?: string }> {
  if (!ensureVapid()) {
    return { ok: false, error: "VAPID keys not configured." };
  }
  if (!isTrustedPushEndpoint(sub.endpoint)) {
    return { ok: false, error: "Untrusted push endpoint." };
  }
  try {
    await sendNotification(
      {
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth },
      },
      JSON.stringify(payload),
      { TTL: 120, timeout: 5000 },
    );
    return { ok: true };
  } catch (err) {
    const pushErr = err as { statusCode?: number; body?: string; message?: string };
    return {
      ok: false,
      statusCode: pushErr?.statusCode,
      error: pushErr?.body || pushErr?.message || "Push delivery failed.",
    };
  }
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
          await sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload,
            { TTL: 120, timeout: 5000 },
          );
        } catch (err) {
          const status = (err as { statusCode?: number; message?: string })?.statusCode;
          if (status === 404 || status === 410) {
            staleIds.push(sub.id);
          } else {
            console.error("Push delivery failure:", status ?? "unknown", err);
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
