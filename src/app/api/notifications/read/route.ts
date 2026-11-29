import type { NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { apiUser } from "@/lib/auth";
import { fail, isSameOrigin, json, safe } from "@/lib/http";

export const POST = safe(async (req: NextRequest) => {
  if (!isSameOrigin(req)) return fail(403, "Cross-site request blocked");
  const g = await apiUser();
  if (g.response) return g.response;
  await sql`update notifications set is_read = true where user_id = ${g.user.id} and not is_read`;
  return json({ ok: true });
});
