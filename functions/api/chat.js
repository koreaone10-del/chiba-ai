// Cloudflare Pages Function: /api/chat
// Streams responses directly from Cloudflare Workers AI (Qwen 3.8 27B, Gemma 4, Qwen 2.5 Coder, GLM-4.7 Flash).

import { MODEL_CATALOG } from "./models.js";
import { isValidProKey } from "./plan.js";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Chiba-License"
};

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

function estimateTokens(messages) {
  let chars = 0;
  for (const m of messages) {
    if (typeof m.content === "string") chars += m.content.length;
  }
  return Math.ceil(chars / 3.6);
}

function trimMessagesToBudget(messages, maxInputTokens) {
  if (!Array.isArray(messages) || messages.length === 0) return [];
  const systemMsgs = messages.filter((m) => m.role === "system");
  const convoMsgs = messages.filter((m) => m.role !== "system");

  let budgetChars = Math.max(8000, Math.floor(maxInputTokens * 3.4));
  const kept = [];

  for (const s of systemMsgs) {
    budgetChars -= (s.content || "").length;
  }

  // Keep most recent turns first so long context degrades gracefully
  for (let i = convoMsgs.length - 1; i >= 0; i--) {
    const msg = convoMsgs[i];
    const text = typeof msg.content === "string" ? msg.content : "";
    if (kept.length === 0 || text.length <= budgetChars) {
      kept.unshift({
        role: msg.role === "assistant" ? "assistant" : "user",
        content: kept.length === 0 && text.length > budgetChars
          ? text.slice(0, budgetChars) + "\n\n[...trimmed to fit context limit]"
          : text
      });
      budgetChars -= text.length;
    } else {
      break;
    }
  }

  return [...systemMsgs, ...kept];
}

export async function onRequestPost({ request, env }) {
  try {
    const payload = await request.json();
    const {
      messages = [],
      model = "@cf/google/gemma-4-26b-a4b-it",
      temperature = 0.7,
      max_tokens = 4096,
      stream = true
    } = payload || {};

    if (!Array.isArray(messages) || messages.length === 0) {
      return new Response(
        JSON.stringify({ error: "Messages array is required." }),
        { status: 400, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    const licenseKey = request.headers.get("X-Chiba-License") || "";
    const isPro = isValidProKey(licenseKey, env);

    const modelMeta = MODEL_CATALOG.find((m) => m.id === model) || MODEL_CATALOG[0];

    // Enforce Pro tier gating on server side
    if (modelMeta.tier === "pro" && !isPro) {
      return new Response(
        JSON.stringify({
          error: "PRO_REQUIRED",
          message: `Model ${modelMeta.name} requires Chiba-AI Pro.`
        }),
        { status: 403, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    if (!env || !env.AI || typeof env.AI.run !== "function") {
      return new Response(
        JSON.stringify({
          error: "AI_BINDING_MISSING",
          message: "Cloudflare Workers AI binding (AI) is not configured yet in Cloudflare Pages Settings -> Bindings."
        }),
        { status: 503, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    const maxInputTokens = isPro
      ? Math.max(8192, modelMeta.contextWindow - modelMeta.maxOutput)
      : 32000;

    const safeMessages = trimMessagesToBudget(messages, maxInputTokens);
    const clampedMaxTokens = Math.min(
      Math.max(256, Number(max_tokens) || 4096),
      isPro ? modelMeta.maxOutput : 2048
    );

    const aiParams = {
      messages: safeMessages,
      temperature: Math.min(Math.max(Number(temperature) || 0.7, 0), 1.5),
      max_tokens: clampedMaxTokens,
      stream: Boolean(stream)
    };

    const result = await env.AI.run(modelMeta.id, aiParams);

    if (stream && result instanceof ReadableStream) {
      return new Response(result, {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          "Connection": "keep-alive",
          "X-Chiba-Model": modelMeta.id,
          "X-Chiba-Plan": isPro ? "pro" : "free",
          "X-Chiba-Input-Tokens": String(estimateTokens(safeMessages))
        }
      });
    }

    // Handle non-streaming fallback response
    const text =
      result?.response ||
      result?.choices?.[0]?.message?.content ||
      (typeof result === "string" ? result : JSON.stringify(result));

    return new Response(
      JSON.stringify({
        model: modelMeta.id,
        plan: isPro ? "pro" : "free",
        response: text
      }),
      {
        status: 200,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" }
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: "INFERENCE_ERROR",
        message: err?.message || "Workers AI request failed."
      }),
      {
        status: 500,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" }
      }
    );
  }
}
