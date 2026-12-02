import { cookies } from "next/headers";
import { verifyToken } from "./auth";

export async function guestSession() {
  const cookie = (await cookies()).get("dining-pass")?.value;
  const grant = cookie && (await verifyToken(cookie));
  return grant &&
    grant.purpose === "dining" &&
    typeof grant.sessionId === "string"
    ? grant.sessionId
    : null;
}
