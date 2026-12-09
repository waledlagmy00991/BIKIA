import { readFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { cleanLlmText, groqChatCompletion } from "../../../utils/groq.client.js";

const DEFAULT_AI_URL = "https://bikia-ai.livelyplant-d5aa6c4e.francecentral.azurecontainerapps.io";
const SEARCH_IMAGE_DIR = path.resolve(process.cwd(), "uploads", "search-images");
const AI_TIMEOUT_MS = 25_000;
const LLM_TIMEOUT_MS = 10_000;
const MAX_LISTINGS = 500;

const IMAGE_MIME = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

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

function getAiConfig() {
  const url = (process.env.AI_SERVICE_URL || DEFAULT_AI_URL).replace(/\/+$/, "");
  const apiKey = resolveAiApiKey();
  return { url, apiKey };
}

function mapListingForAi(item) {
  return {
    id: String(item.id),
    title: item.title || "",
    description: item.description || "",
    category: item.category?.name ?? null,
    condition: item.condition || null,
    city: item.city || null,
    governorate: item.governorate || null,
    specifications: item.specification || null,
    price: Number.isFinite(item.price) ? item.price : null,
    availableQuantity: Number.isFinite(item.availableQuantity) ? item.availableQuantity : null,
    unit: item.unit || null,
    status: item.status || "PUBLISHED",
  };
}

function orderByAiResponse(payload, listings) {
  const byId = new Map(listings.map((item) => [String(item.id), item]));
  const ordered = [];
  const seen = new Set();

  const idLists = [
    Array.isArray(payload?.exact_listing_ids) ? payload.exact_listing_ids : [],
    Array.isArray(payload?.alternative_listing_ids) ? payload.alternative_listing_ids : [],
  ];

  for (const list of idLists) {
    for (const rawId of list) {
      const id = String(rawId);
      if (seen.has(id) || !byId.has(id)) continue;
      seen.add(id);
      ordered.push(byId.get(id));
    }
  }

  // Fallback if results/alternatives carry objects with id but id lists were empty
  if (ordered.length === 0) {
    for (const key of ["results", "alternatives"]) {
      const rows = Array.isArray(payload?.[key]) ? payload[key] : [];
      for (const row of rows) {
        const id = String(row?.id ?? row?.listing_id ?? "");
        if (!id || seen.has(id) || !byId.has(id)) continue;
        seen.add(id);
        ordered.push(byId.get(id));
      }
    }
  }

  return ordered;
}

const MATERIAL_TERMS = [
  "حديد", "صلب", "نحاس", "الومنيوم", "المونيوم", "الومينيوم",
  "خشب", "بلاستيك", "زجاج", "ورق", "كرتون", "مطاط", "كاوتش",
  "قماش", "نسيج", "اسمنت", "رخام", "جرانيت", "سيراميك", "الواح",
  "مواسير", "اسلاك", "كابلات", "بالتات", "طبالي", "خردة", "سكراب",
  "مستعمل", "جديد", "تسليح", "صاج", "ستانلس", "زنك", "رصاص",
  "iron", "steel", "copper", "aluminum", "aluminium", "wood", "timber",
  "plastic", "glass", "paper", "cardboard", "rubber", "textile", "scrap",
];

function normalizeArabic(text) {
  return String(text ?? "")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase();
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[b.length];
}

function correctMaterialTypos(queryText) {
  const words = String(queryText ?? "").trim().split(/\s+/).filter(Boolean);
  let changed = false;

  const fixed = words.map((word) => {
    const norm = normalizeArabic(word);
    if (norm.length < 3) return word;
    if (MATERIAL_TERMS.some((term) => normalizeArabic(term) === norm)) return word;

    let bestTerm = null;
    let bestDist = Infinity;
    for (const term of MATERIAL_TERMS) {
      const normTerm = normalizeArabic(term);
      if (Math.abs(norm.length - normTerm.length) > 1) continue;
      const dist = levenshtein(norm, normTerm);
      const maxAllowed = normTerm.length >= 6 ? 2 : 1;
      if (dist <= maxAllowed && dist < bestDist) {
        bestDist = dist;
        bestTerm = term;
      }
    }

    if (bestTerm) {
      changed = true;
      return bestTerm;
    }
    return word;
  });

  return changed ? fixed.join(" ") : null;
}

async function runAiSearchRequest(url, apiKey, queryText, mappedListings, topK) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const response = await fetch(`${url}/ai/search`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        query: queryText,
        top_k: topK,
        listings: mappedListings,
      }),
      signal: controller.signal,
    });

    if (!response.ok) return null;
    return await response.json().catch(() => null);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function rewriteQueryWithLlm(queryText) {
  const msg = await groqChatCompletion({
    tier: "fast",
    temperature: 0,
    maxTokens: 60,
    timeoutMs: LLM_TIMEOUT_MS,
    messages: [
      {
        role: "system",
        content:
          "You correct typos, Arabic speech-to-text errors, and Egyptian slang in industrial surplus material search queries (e.g. metals, iron, steel, aluminum, copper, wood, plastics, glass, paper, cardboard, rubber, textiles, scrap). Output ONLY the corrected short Arabic or English search query with no quotes, no explanation, and no extra text. /no_think",
      },
      { role: "user", content: queryText },
    ],
  });

  const content = cleanLlmText(msg?.content)
    .replace(/^["'«»`]+|["'«»`]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!content || content.length > 120) return null;
  return content;
}

export async function aiTextSearchListings(queryText, listings) {
  const { url, apiKey } = getAiConfig();
  if (!apiKey || !listings.length) return null;

  const topK = Math.min(Math.max(listings.length, 10), 100);
  const mappedListings = listings.slice(0, MAX_LISTINGS).map(mapListingForAi);

  const payload = await runAiSearchRequest(url, apiKey, queryText, mappedListings, topK);
  if (!payload) return null;

  const results = orderByAiResponse(payload, listings);
  if (results.length > 0) return results;

  const tried = new Set([queryText.trim().toLowerCase()]);

  // 1. Try Groq LLM query correction (handles any material, slang, or voice typo)
  const llmCorrected = await rewriteQueryWithLlm(queryText);
  if (llmCorrected && !tried.has(llmCorrected.toLowerCase())) {
    tried.add(llmCorrected.toLowerCase());
    const retryPayload = await runAiSearchRequest(url, apiKey, llmCorrected, mappedListings, topK);
    const retryResults = retryPayload ? orderByAiResponse(retryPayload, listings) : [];
    if (retryResults.length > 0) return retryResults;
  }

  // 2. Fallback to local edit-distance correction if LLM rewrite didn't match
  const localCorrected = correctMaterialTypos(queryText);
  if (localCorrected && !tried.has(localCorrected.toLowerCase())) {
    const retryPayload = await runAiSearchRequest(url, apiKey, localCorrected, mappedListings, topK);
    if (retryPayload) return orderByAiResponse(retryPayload, listings);
  }

  return results;
}

export async function aiImageSearchListings(imageId, filters, listings) {
  const { url, apiKey } = getAiConfig();
  if (!apiKey || !listings.length) return null;

  const safeId = path.basename(String(imageId ?? ""));
  const filePath = path.join(SEARCH_IMAGE_DIR, safeId);
  if (!safeId || !existsSync(filePath)) return [];

  const buffer = await readFile(filePath);
  const mime = IMAGE_MIME[path.extname(safeId).toLowerCase()] || "image/jpeg";
  const form = new FormData();
  form.append("image", new Blob([buffer], { type: mime }), safeId);

  if (filters.city) form.append("city", filters.city);
  if (filters.governorate) form.append("governorate", filters.governorate);
  if (filters.condition) form.append("condition", filters.condition);
  if (filters.minPrice !== null && filters.minPrice !== undefined) {
    form.append("min_price", String(filters.minPrice));
  }
  if (filters.maxPrice !== null && filters.maxPrice !== undefined) {
    form.append("max_price", String(filters.maxPrice));
  }
  form.append("top_k", String(Math.min(Math.max(listings.length, 20), 100)));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const response = await fetch(`${url}/ai/image-search`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: form,
      signal: controller.signal,
    });

    if (!response.ok) return null;
    const payload = await response.json().catch(() => null);
    if (!payload) return null;

    const direct = orderByAiResponse(payload, listings);
    if (direct.length > 0) return direct;

    // Fallback: if Azure's internal index didn't match our live DB listings or the vision
    // classifier abstained with a best-guess family/material, run semantic search over our
    // live listings using the detected material hint.
    const hintParts = [
      payload?.query,
      payload?.parsed?.semantic_query,
      payload?.image?.material,
      payload?.image?.family,
      Array.isArray(payload?.parsed?.concepts) ? payload.parsed.concepts[0] : null,
      payload?.image?.rust ? "scrap iron" : null,
    ]
      .map((v) => String(v ?? "").trim())
      .filter(Boolean);

    const detectedQuery = hintParts[0];
    if (detectedQuery) {
      const semantic = await aiTextSearchListings(detectedQuery, listings);
      if (Array.isArray(semantic) && semantic.length > 0) {
        return semantic;
      }
    }

    return direct;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
