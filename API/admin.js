import { getAuth } from "firebase-admin/auth";
import { db, fail, body, isEmail, limited } from "./_lib.js";
import { verify, sync } from "./_payments.js";
import { filterEnquiries, filterPayments, stats } from "../reports.js";

const STATUSES = ["new","contacted","in progress","awaiting payment","completed","cancelled"];
const PATHS = { enquiries: filterEnquiries, payments: filterPayments };

// Reads newest first in batches and filters on the server until the page is full.
async function search(kind, input, want) {
  const f = {};
  for (const k of ["q","service","status","from","to","min","max"]) f[k] = String(input.filters?.[k] ?? "").slice(0, 120);
  for (const k of ["from","to"]) if (!/^\d{4}-\d\d-\d\d$/.test(f[k])) f[k] = "";
  const { from, to, ...rest } = f, items = [];
  let cursor = Number.isFinite(input.cursor?.t) && /^[\w-]{1,60}$/.test(input.cursor?.k) ? input.cursor : null, scanned = 0;
  while (true) {
    let query = db().ref(kind).orderByChild("createdAt");
    if (from) query = query.startAt(Date.parse(from + "T00:00:00+01:00"));
    if (cursor) query = query.endBefore(cursor.t, cursor.k);
    else if (to) query = query.endAt(Date.parse(to + "T23:59:59.999+01:00"));
    const rows = [];
    (await query.limitToLast(200).get()).forEach(s => { rows.push({ ...s.val(), reference: s.key }); });
    for (const row of rows.reverse()) {
      cursor = { t: row.createdAt, k: row.reference };
      scanned++;
      if (PATHS[kind]([row], rest).length) items.push(row);
      if (items.length === want) return { items, cursor };
    }
    if (rows.length < 200) return { items, cursor: null };
    if (scanned >= 5000) return { items, cursor, partial: true };
  }
}

export async function POST(request) {
  try {
    const store = db();
    let user;
    try { user = await getAuth().verifyIdToken((request.headers.get("authorization") || "").slice(7), true); }
    catch { return fail("Please log in again.", 401); }
    if ((await store.ref("admins/" + user.uid).get()).val() !== true) return fail("Not authorised.", 403);
    if (await limited(request, "admin", 200)) return fail("Too many actions. Try again soon.", 429);
    const input = await body(request), { action, id } = input;
    if (action === "reverify") return Response.json({ status: await verify(id) });
    if (action === "sync") return Response.json(await sync());
    if ((action === "list" || action === "export") && Object.hasOwn(PATHS, input.kind)) return Response.json(await search(input.kind, input, action === "list" ? 20 : 5000));
    if (action === "stats") {
      const all = async k => Object.values((await store.ref(k).get()).val() || {});
      const [p, e] = await Promise.all([all("payments"), all("enquiries")]);
      return Response.json({ ...stats(p), enquiries: e.length, newEnquiries: e.filter(x => x.status === "new").length });
    }
    if (!/^BR-[a-f0-9]{12}$/.test(id || "")) return fail("Unknown enquiry.");
    const node = store.ref("enquiries/" + id), old = (await node.get()).val();
    if (!old) return fail("Enquiry not found.", 404);
    const by = user.email || user.uid, at = Date.now();
    const log = change => store.ref(`enquiries/${id}/history`).push({ by, at, change });
    if (action === "status" && STATUSES.includes(input.status)) {
      await node.update({ status: input.status });
      await log(`Status: ${old.status} → ${input.status}`);
    } else if (action === "note" && typeof input.note === "string" && input.note.trim() && input.note.length <= 2000) {
      await store.ref(`enquiries/${id}/notes`).push({ by, at, text: input.note.trim() });
      await log("Note added");
    } else if (action === "contact") {
      const d = {};
      for (const k of ["name","email","phone"]) d[k] = String(input[k] || "").trim().slice(0, 120);
      if (!d.name || !isEmail(d.email) || !/^\+?[\d\s()-]{7,30}$/.test(d.phone)) return fail("Check the name, email and phone.");
      await node.update(d);
      await log(`Contact changed from: ${old.name}, ${old.email}, ${old.phone}`);
    } else if (action === "delete") {
      await store.ref("audit").push({ by, at, change: "Deleted enquiry " + id });
      await node.remove();
    } else return fail("Invalid action.");
    return Response.json({ ok: true });
  } catch (e) { console.error(e.message); return fail("The action failed.", 500); }
}
