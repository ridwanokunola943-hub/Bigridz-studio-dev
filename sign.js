import { createHash } from "node:crypto";
import { getAuth } from "firebase-admin/auth";
import { db, fail, limited } from "./_lib.js";

export async function POST(request) {
  try {
    const store = db();
    let uid;
    try { uid = (await getAuth().verifyIdToken((request.headers.get("authorization") || "").slice(7), true)).uid; }
    catch { return fail("Please log in again.", 401); }
    if ((await store.ref("admins/" + uid).get()).val() !== true) return fail("Not authorised.", 403);
    if (await limited(request, "sign", 30)) return fail("Too many uploads. Try later.", 429);
    const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
    if (!cloud || !key || !secret) return fail("Image storage is not configured.", 500);
    const params = { allowed_formats: "jpg,png,webp", folder: "bigridz", timestamp: Math.floor(Date.now() / 1000) };
    const signature = createHash("sha1").update(Object.entries(params).map(p => p.join("=")).join("&") + secret).digest("hex");
    return Response.json({ url: `https://api.cloudinary.com/v1_1/${cloud}/image/upload`, fields: { ...params, api_key: key, signature } });
  } catch (e) { console.error(e.message); return fail("Upload is unavailable.", 500); }
}
