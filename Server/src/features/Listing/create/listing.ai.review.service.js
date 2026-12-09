import { readFileSync } from "node:fs";
import path from "node:path";
import { cleanLlmText, groqChatCompletion } from "../../../utils/groq.client.js";

const DEFAULT_AI_URL = "https://bikia-ai.livelyplant-d5aa6c4e.francecentral.azurecontainerapps.io";
const VISION_TIMEOUT_MS = 22_000;

let cachedAiKey = null;
function resolveAiApiKey() {
  const fromEnv = (process.env.AI_SERVICE_API_KEY || "").trim();
  if (fromEnv) return fromEnv;
  if (cachedAiKey !== null) return cachedAiKey;
  for (const rel of ["../chatbot/keys/ai_key.txt", "chatbot/keys/ai_key.txt"]) {
    try {
      const val = readFileSync(path.resolve(process.cwd(), rel), "utf8").trim();
      if (val) {
        cachedAiKey = val;
        return val;
      }
    } catch {}
  }
  cachedAiKey = "";
  return "";
}

const CATEGORY_FAMILIES = {
  metals: new Set(["iron", "steel", "copper", "aluminum", "aluminium", "metal", "metals", "brass", "stainless", "zinc", "lead", "scrap_metal"]),
  wood: new Set(["wood", "timber", "pallet", "pallets", "lumber", "plywood"]),
  plastics: new Set(["plastic", "plastics", "pet", "hdpe", "ldpe", "pvc", "pp", "polymer"]),
  "paper & cardboard": new Set(["paper", "cardboard", "carton", "kraft", "pulp"]),
  glass: new Set(["glass", "cullet"]),
  textiles: new Set(["textile", "textiles", "fabric", "cotton", "cloth", "leather"]),
};

const FAMILY_AR = {
  iron: "حديد",
  steel: "صلب/حديد",
  copper: "نحاس",
  aluminum: "ألومنيوم",
  aluminium: "ألومنيوم",
  metal: "معادن",
  metals: "معادن",
  wood: "خشب",
  plastic: "بلاستيك",
  plastics: "بلاستيك",
  paper: "ورق",
  cardboard: "كرتون",
  glass: "زجاج",
  textile: "أقمشة",
  rubber: "مطاط",
};

function isFamilyCompatible(categoryName, family) {
  if (!family) return null;
  const normCat = String(categoryName ?? "").trim().toLowerCase();
  const normFam = String(family).trim().toLowerCase();
  if (normCat === "others") return true;
  const allowed = CATEGORY_FAMILIES[normCat];
  if (!allowed) return null;
  if (allowed.has(normFam)) return true;
  // Partial match (e.g. "iron_steel" matches metals)
  for (const token of allowed) {
    if (normFam.includes(token) || token.includes(normFam)) return true;
  }
  return false;
}

async function inspectImageWithAzure(file) {
  const aiUrl = (process.env.AI_SERVICE_URL || DEFAULT_AI_URL).replace(/\/+$/, "");
  const apiKey = resolveAiApiKey();
  if (!apiKey || !file?.buffer) return null;

  const mime = file.mimetype || "image/jpeg";
  const filename = file.originalname || "listing-photo.jpg";
  const form = new FormData();
  form.append("image", new Blob([file.buffer], { type: mime }), filename);
  form.append("top_k", "5");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), VISION_TIMEOUT_MS);

  try {
    const res = await fetch(`${aiUrl}/ai/image-search`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const payload = await res.json().catch(() => null);
    const info = payload?.image;
    if (!info || typeof info !== "object") return null;

    return {
      family: info.family ? String(info.family).trim().toLowerCase() : null,
      confidence: Number(info.family_confidence ?? 0) || 0,
      material: info.material ? String(info.material).trim() : null,
      rust: info.rust === true || String(info.rust ?? "").toLowerCase() === "heavy" || String(info.rust ?? "").toLowerCase() === "moderate",
      rustRaw: info.rust ?? null,
      form: info.form ? String(info.form).trim().toLowerCase() : null,
      abstained: Boolean(info.abstained),
      messageAr: info.message_ar ?? null,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function generateProfessionalProposal({ data, categoryName }) {
  const rawTitle = String(data.title ?? "").trim();
  const rawDesc = String(data.description ?? "").trim();
  const isArabic = /[\u0600-\u06FF]/.test(`${rawTitle} ${rawDesc}`);

  const msg = await groqChatCompletion({
    temperature: 0.25,
    maxTokens: 450,
    responseFormat: { type: "json_object" },
    timeoutMs: 14_000,
    messages: [
      {
        role: "system",
        content: `You are a senior B2B industrial marketplace editor for BIKIA.
Rewrite the seller's casual listing into a clean, professional B2B commercial proposal in ${isArabic ? "clear professional Arabic" : "clear professional English"}.
STRICT RULES:
1. Fix all typos and slang (e.g. "قماة السويس" -> "قناة السويس", "حلو للبيع وكده" -> professional phrasing).
2. NEVER invent specs, certifications, or numbers. Use ONLY the exact official price (${data.price} SPX/${data.unit}), quantity (${data.totalQuantity} ${data.unit}), condition (${data.condition}), category (${categoryName}), location (${[data.city, data.governorate].filter(Boolean).join(", ")}), and shipping (${data.shippingResponsibility}). If the seller's raw description mentioned a conflicting price, use the official price (${data.price} SPX/${data.unit}) ONLY.
3. Title: concise, professional B2B title (max 85 chars).
4. Description: well-structured professional commercial listing description (3-5 clean lines covering material overview, condition, available quantity, pricing & delivery terms).
5. Return ONLY JSON: {"title": "...", "description": "..."}. /no_think`,
      },
      {
        role: "user",
        content: JSON.stringify({
          rawTitle,
          rawDescription: rawDesc,
          category: categoryName,
          condition: data.condition,
          type: data.type,
          totalQuantity: data.totalQuantity,
          minimumOrderQuantity: data.minimumOrderQuantity ?? null,
          unit: data.unit,
          price: data.price,
          city: data.city,
          governorate: data.governorate,
          fullAddress: data.fullAddress,
          shippingResponsibility: data.shippingResponsibility,
          storageRequirements: data.storageRequirements ?? null,
          defects: data.defects ?? null,
        }),
      },
    ],
  });

  const cleaned = cleanLlmText(msg?.content);
  if (!cleaned) return null;

  try {
    const parsed = JSON.parse(cleaned);
    const title = String(parsed?.title ?? "").trim().slice(0, 120);
    const description = String(parsed?.description ?? "").trim().slice(0, 2000);
    if (title.length >= 5 && description.length >= 20) {
      return { title, description };
    }
  } catch {
    return null;
  }
  return null;
}

export async function runListingAiReview({ data, categoryName, rawImages = [], rawVideos = [] }) {
  const sampleImages = rawImages.slice(0, 3);
  const verdicts = (await Promise.all(sampleImages.map(inspectImageWithAzure))).filter(Boolean);

  // 1. Vision service unavailable or returned nothing -> Manual Review
  if (verdicts.length === 0) {
    return {
      listingStatus: "PENDING_MANUAL_REVIEW",
      reviewStatus: "FLAGGED",
      reason: "تعذر الفحص التلقائي للصور حالياً؛ تم تحويل الإعلان للمراجعة اليدوية من فريق بيكيا.",
      findings: JSON.stringify({ checkedImages: sampleImages.length, verdicts: [], videosCount: rawVideos.length }),
      proposal: null,
      verdicts: [],
    };
  }

  const declaredCondition = String(data.condition ?? "").trim().toLowerCase();
  let matchedCount = 0;
  let mismatchedCount = 0;
  let rustyCount = 0;
  const detectedFamilies = [];

  for (const v of verdicts) {
    if (v.family) detectedFamilies.push(`${FAMILY_AR[v.family] || v.family} (${Math.round(v.confidence * 100)}%)`);
    if (v.rust) rustyCount++;

    if (v.family && v.confidence >= 0.45) {
      const compat = isFamilyCompatible(categoryName, v.family);
      if (compat === true) matchedCount++;
      else if (compat === false && v.confidence >= 0.5) mismatchedCount++;
    }
  }

  // 2. Clear material family mismatch -> REJECTED
  if (mismatchedCount > 0 && mismatchedCount >= matchedCount) {
    return {
      listingStatus: "REJECTED",
      reviewStatus: "REJECTED",
      reason: `الصور المرفقة لا تطابق التصنيف المختار (${categoryName}). الصور تُظهر: ${detectedFamilies.join("، ") || "خامة مختلفة"}. يرجى التأكد من اختيار التصنيف الصحيح أو رفع صور مطابقة للخامة.`,
      findings: JSON.stringify({ categoryName, declaredCondition, matchedCount, mismatchedCount, rustyCount, verdicts }),
      proposal: null,
      verdicts,
    };
  }

  // 3. Condition fraud / contradiction (declared NEW but photos clearly show rust/scrap) -> REJECTED
  if (declaredCondition === "new" && rustyCount > 0) {
    return {
      listingStatus: "REJECTED",
      reviewStatus: "REJECTED",
      reason: "الحالة المذكورة في الإعلان هي (جديد / New)، لكن الصور المرفقة تُظهر وجود صدأ أو خامة خردة. يرجى تعديل حالة الخامة إلى (خردة / Scrap) أو (مستعمل / Used) وإعادة التقديم.",
      findings: JSON.stringify({ categoryName, declaredCondition, matchedCount, mismatchedCount, rustyCount, verdicts }),
      proposal: null,
      verdicts,
    };
  }

  // 4. Confident match -> Generate Professional B2B Proposal & PUBLISH!
  if (matchedCount > 0 && mismatchedCount === 0) {
    const proposal = await generateProfessionalProposal({ data, categoryName });
    return {
      listingStatus: "PUBLISHED",
      reviewStatus: "PASSED",
      reason: "تم التحقق من مطابقة الصور للخامة والتصنيف والحالة بنجاح، وتمت صياغة عرض احترافي ونشر الإعلان تلقائياً.",
      findings: JSON.stringify({ categoryName, declaredCondition, matchedCount, verdicts, proposalGenerated: Boolean(proposal) }),
      proposal,
      verdicts,
    };
  }

  // 5. Low confidence / ambiguous images -> PENDING_MANUAL_REVIEW
  return {
    listingStatus: "PENDING_MANUAL_REVIEW",
    reviewStatus: "FLAGGED",
    reason: "لم يتمكن الذكاء الاصطناعي من التأكد بشكل قاطع من تطابق الصور والفيديو مع تفاصيل الخامة؛ تم تحويل الإعلان لفريق المراجعة اليدوية.",
    findings: JSON.stringify({ categoryName, declaredCondition, matchedCount, mismatchedCount, verdicts }),
    proposal: null,
    verdicts,
  };
}
