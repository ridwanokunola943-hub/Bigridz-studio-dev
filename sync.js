import { sync } from "./_payments.js";
import { fail } from "./_lib.js";

export const maxDuration = 60;
export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret) return fail("Not authorised.", 401);
  return Response.json(await sync());
}
