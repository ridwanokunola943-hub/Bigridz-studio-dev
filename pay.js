import { randomUUID } from "node:crypto";
import { db, fail, isEmail, body, limited, catalog } from "./_lib.js";
import { paystack, verify } from "./_payments.js";

export { verify };

export async function POST(request) {
  try {
    const { email, amount, service = "" } = await body(request);
    const item = service ? Object.entries(await catalog()).find(([id]) => id === service)?.[1] : null;
    if (!isEmail(email) || (service && !item?.available)) return fail("Enter a valid email and service.");
    const site = process.env.SITE_URL;
    if (!site) throw new Error("SITE_URL missing");
    if (await limited(request, "pay", 10)) return fail("Too many attempts. Try again in 10 minutes.", 429);
    const price = item?.mode === "fixed" ? item.price : null;
    const kobo = Math.round(Number(price || amount) * 100);
    if (!Number.isSafeInteger(kobo) || kobo < 10000 || kobo > 1000000000) return fail("Amount must be from ₦100 to ₦10,000,000.");
    const reference = "BRP-" + randomUUID();
    await db().ref("payments/" + reference).set({ email, expected: kobo, service: service || "other", status: "pending", createdAt: Date.now() });
    const res = await paystack("transaction/initialize", { email, amount: kobo, currency: "NGN", reference, callback_url: site });
    if (!res.status) {
      await db().ref("payments/" + reference + "/status").set("not started");
      throw new Error("Paystack initialize refused");
    }
    return Response.json({ url: res.data.authorization_url });
  } catch (e) { console.error(e.message); return fail("Could not start payment.", 500); }
}

export async function GET(request) {
  try {
    if (await limited(request, "check", 30)) return fail("Too many checks.", 429);
    return Response.json({ status: await verify(new URL(request.url).searchParams.get("reference")) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { console.error(e.message); return fail("Could not check payment.", 500); }
}
