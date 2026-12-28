// Cloudflare Pages Function: /api/models
// Lists available Cloudflare Workers AI cloud models, context limits, and live binding status.

export const MODEL_CATALOG = [
  {
    id: "@cf/google/gemma-4-26b-a4b-it",
    name: "Gemma 4 (4B Active)",
    provider: "Google · Workers AI",
    tier: "free",
    contextWindow: 131072,
    maxOutput: 4096,
    speed: "ultra",
    badge: "FAST · 4B ACTIVE",
    description: {
      ar: "سريع جداً وسلس (4B نشط) للمحادثات اليومية والبرمجة السريعة",
      en: "Ultra-fast MoE (4B active params) for smooth daily chat & quick coding",
      fr: "Ultra-rapide (4B actifs) pour le chat quotidien et le code rapide",
      es: "Ultra rápido (4B activos) para chat diario y programación ágil"
    }
  },
  {
    id: "@cf/zai-org/glm-4.7-flash",
    name: "GLM-4.7 Flash",
    provider: "Zhipu · Workers AI",
    tier: "free",
    contextWindow: 131072,
    maxOutput: 4096,
    speed: "ultra",
    badge: "MULTILINGUAL",
    description: {
      ar: "دعم ممتاز لأكثر من 100 لغة بما فيها العربية مع استجابة فورية",
      en: "Instant multilingual reasoning across 100+ languages",
      fr: "Raisonnement multilingue instantané sur plus de 100 langues",
      es: "Razonamiento multilingüe instantáneo en más de 100 idiomas"
    }
  },
  {
    id: "@cf/qwen/qwen3.8-27b",
    name: "Qwen 3.8 27B",
    provider: "Alibaba · Workers AI",
    tier: "pro",
    contextWindow: 262144,
    maxOutput: 8192,
    speed: "fast",
    badge: "262K CONTEXT · FLAGSHIP",
    description: {
      ar: "النموذج الأقوى: نطاق سياق طويل 262K توكن، تفكير عميق، وتحليل ملفات ضخمة",
      en: "Flagship model: 262K long context, deep reasoning & massive file analysis",
      fr: "Modèle phare : contexte long 262K, raisonnement profond et gros fichiers",
      es: "Modelo insignia: contexto largo de 262K, razonamiento profundo y archivos grandes"
    }
  },
  {
    id: "@cf/qwen/qwen2.5-coder-32b-instruct",
    name: "Qwen 2.5 Coder 32B",
    provider: "Alibaba · Workers AI",
    tier: "pro",
    contextWindow: 131072,
    maxOutput: 8192,
    speed: "fast",
    badge: "EXPERT CODER",
    description: {
      ar: "متخصص في قراءة المشاريع البرمجية الكبيرة وكتابة وتصحيح الأكواد المعقدة",
      en: "Specialized for reading large codebases, architecture & debugging",
      fr: "Spécialisé dans la lecture de gros dépôts et le débogage avancé",
      es: "Especializado en leer grandes bases de código y depuración avanzada"
    }
  }
];

export async function onRequestGet({ env }) {
  const aiBound = Boolean(env && env.AI && typeof env.AI.run === "function");
  return new Response(
    JSON.stringify({
      app: env?.APP_NAME || "Chiba-AI",
      aiBound,
      freeDailyLimit: Number(env?.FREE_DAILY_LIMIT || 25),
      models: MODEL_CATALOG
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
      }
    }
  );
}
