import { NextRequest } from "next/server";
import { updates } from "@/lib/service-events";
import { canServe, currentStaff } from "@/lib/staff";
import { guestSession } from "@/lib/dining";

export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const id = p.get("restaurant") || "";
  const kind = p.get("view");
  const channels = ["menu:" + id];
  if (kind === "staff") {
    if (!canServe(await currentStaff(), id, ["kitchen", "reception"]))
      return new Response(null, { status: 403 });
    channels.push("staff:" + id);
  } else {
    const session = await guestSession();
    if (session) channels.push("session:" + session);
  }
  const encoder = new TextEncoder();
  let dispose = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const write = (s: string) => controller.enqueue(encoder.encode(s));
      const notify = () => write("data: refresh\n\n");
      channels.forEach((channel) => updates.on(channel, notify));
      const timer = setInterval(() => write(": heartbeat\n\n"), 15000);
      let stopped = false;
      dispose = () => {
        if (stopped) return;
        stopped = true;
        channels.forEach((channel) => updates.off(channel, notify));
        clearInterval(timer);
        req.signal.removeEventListener("abort", dispose);
        controller.close();
      };
      req.signal.addEventListener("abort", dispose, { once: true });
      notify();
    },
    cancel() {
      dispose();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
      "Content-Encoding": "identity",
    },
  });
}
