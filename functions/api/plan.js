// Cloudflare Pages Function: /api/plan
// Validates Pro license keys against Cloudflare environment variable PRO_ACCESS_KEYS.

function parseKeys(env) {
  const raw = env?.PRO_ACCESS_KEYS || "CHIBA-PRO-2026,CHIBA-VIP-MATRIX";
  return raw
    .split(",")
    .map((k) => k.trim().toUpperCase())
    .filter(Boolean);
}

export function isValidProKey(key, env) {
  if (!key || typeof key !== "string") return false;
  const normalized = key.trim().toUpperCase();
  return parseKeys(env).includes(normalized);
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json().catch(() => ({}));
    const key = (body.licenseKey || "").trim();

    if (!key) {
      return new Response(
        JSON.stringify({ valid: false, plan: "free", message: "License key is required." }),
        { status: 400, headers: { "Content-Type": "application/json; charset=utf-8" } }
      );
    }

    const valid = isValidProKey(key, env);
    if (!valid) {
      return new Response(
        JSON.stringify({ valid: false, plan: "free", message: "Invalid license key." }),
        { status: 401, headers: { "Content-Type": "application/json; charset=utf-8" } }
      );
    }

    return new Response(
      JSON.stringify({
        valid: true,
        plan: "pro",
        limits: {
          dailyMessages: -1,
          maxContextTokens: 262144,
          maxFileSizeMB: 20
        }
      }),
      { status: 200, headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ valid: false, error: err?.message || "Verification failed" }),
      { status: 500, headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }
}
