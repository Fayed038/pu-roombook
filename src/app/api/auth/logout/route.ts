import type { NextRequest } from "next/server";
import { destroySession, getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/security";
import { clientIp, fail, isSameOrigin, json, safe } from "@/lib/http";

export const POST = safe(async (req: NextRequest) => {
  if (!isSameOrigin(req)) return fail(403, "Cross-site request blocked");
  const user = await getCurrentUser();
  await destroySession();
  if (user) await audit({ action: "auth.logout", actorId: user.id, ip: clientIp(req) });
  return json({ ok: true, redirect: "/" });
});
