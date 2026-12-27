import { createHmac, timingSafeEqual } from "node:crypto";
import { verify } from "./pay.js";

export async function POST(request) {
  try {
    const raw = await request.text();
    const good = Buffer.from(createHmac("sha512", process.env.PAYSTACK_SECRET_KEY).update(raw).digest("hex"));
    const got = Buffer.from(request.headers.get("x-paystack-signature") || "");
    if (good.length !== got.length || !timingSafeEqual(good, got)) return new Response("", { status: 401 });
    const { event, data } = JSON.parse(raw);
    // A non-2xx reply makes Paystack retry until verification gives a final answer.
    const reference = event?.startsWith("refund.") ? data?.transaction_reference : event === "charge.success" ? data?.reference : null;
    if (reference && await verify(reference) === "pending") return new Response("", { status: 503 });
    return new Response("ok");
  } catch (e) { console.error(e.message); return new Response("", { status: 500 }); }
}
