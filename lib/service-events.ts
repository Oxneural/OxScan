import { EventEmitter } from "node:events";
const host = globalThis as typeof globalThis & {
  restaurantUpdates?: EventEmitter;
};
export const updates = (host.restaurantUpdates ??=
  new EventEmitter().setMaxListeners(0));
export function changed(
  restaurantId: string,
  sessionId?: string,
  menu = false,
) {
  updates.emit("staff:" + restaurantId);
  if (sessionId) updates.emit("session:" + sessionId);
  if (menu) updates.emit("menu:" + restaurantId);
}
