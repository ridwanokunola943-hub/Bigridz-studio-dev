import { db, sha, fail, isEmail, body, limited, catalog } from "./_lib.js";
import { notify } from "./_payments.js";

const LIMITS = { name: 120, email: 120, phone: 30, business: 120, service: 60, budget: 120, message: 2000, extra: 1000 };

export async function POST(request) {
  try {
    const input = await body(request);
    if (input.company_site) return fail("Enquiry rejected.");
    const d = {};
    for (const [k, max] of Object.entries(LIMITS)) {
      const v = input[k] ?? "";
      if (typeof v !== "string" || v.length > max) return fail("Check the " + k + " field.");
      d[k] = v.trim();
    }
    if (!d.name || !d.message || !isEmail(d.email) || !/^\+?[\d\s()-]{7,30}$/.test(d.phone) || !Object.values(await catalog()).some(s => s.available && s.name === d.service)) return fail("Please complete the required fields correctly.");
    if (await limited(request, "enquiry", 5)) return fail("Too many enquiries. Try again in 10 minutes.", 429);
    const reference = "BR-" + sha([d.email.toLowerCase(), d.service, d.message].join("|")).slice(0, 12);
    await db().ref("enquiries/" + reference).transaction(c => c ? undefined : { ...d, status: "new", createdAt: Date.now() });
    await Promise.all([
      notify("enquiries/" + reference, "admin", process.env.ADMIN_EMAIL, "New enquiry " + reference, `${d.name}\n${d.email}\n${d.phone}\n${d.service}\n\n${d.message}`),
      notify("enquiries/" + reference, "customer", d.email, "We received your enquiry", `Thank you. Your Bigridz Studio reference is ${reference}.`)
    ]);
    return Response.json({ reference });
  } catch (e) { console.error(e.message); return fail("Your enquiry was not saved. Please use WhatsApp.", 500); }
}
