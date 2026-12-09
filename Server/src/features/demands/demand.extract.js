import { cleanLlmText, groqChatCompletion } from "../../utils/groq.client.js";

const LLM_TIMEOUT_MS = 8_000;
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE = 200;

const parseCache = new Map();

const FILLER_PREFIX =
  /^(?:انا\s+)?(?:عاوز|عايز|محتاج|ابحث عن|بدور علي|بدور على|اريد|أريد|اشتري|أشتري|مطلوب|لو سمحت|ممكن|looking for|need|want|buy|search for)\s+/i;
const LOCATION_SUFFIX = /\s+(?:في|فى|بمدينة|بمحافظة|من|in|at|from)\s+(.+)$/i;

function fallbackExtract(rawQuery) {
  let text = String(rawQuery ?? "").trim().replace(/\s+/g, " ");
  let city = null;

  text = text.replace(FILLER_PREFIX, "").trim();
  const locMatch = text.match(LOCATION_SUFFIX);
  if (locMatch) {
    city = locMatch[1].trim().slice(0, 60) || null;
    text = text.slice(0, locMatch.index).trim();
  }

  // Strip leading quantities like "5 طن" or "10 kg"
  text = text.replace(/^\d+(?:\.\d+)?\s*(?:طن|كيلو|كجم|قطعة|متر|ton|tons|kg|pcs|pieces)?\s+/i, "").trim();

  return {
    material: (text || String(rawQuery ?? "").trim()).slice(0, 80),
    city,
    governorate: null,
    condition: null,
  };
}

export async function extractDemandEntities(rawQuery) {
  const cleaned = String(rawQuery ?? "").trim().replace(/\s+/g, " ");
  if (!cleaned) {
    return { material: "", city: null, governorate: null, condition: null };
  }

  const cacheKey = cleaned.toLowerCase();
  const cached = parseCache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.value;
  }

  try {
    const msg = await groqChatCompletion({
      tier: "fast",
      temperature: 0,
      maxTokens: 100,
      responseFormat: { type: "json_object" },
      timeoutMs: LLM_TIMEOUT_MS,
      messages: [
        {
          role: "system",
          content:
            'Extract the industrial/surplus material name and optional filters from a buyer search query (Arabic, Egyptian slang, or English). Fix typos in the material name. Strip filler verbs ("عاوز", "محتاج", "looking for"), quantities, prices, and locations from "material". Return ONLY JSON: {"material": string, "city": string|null, "governorate": string|null, "condition": "new"|"used"|"scrap"|null}. Example: "عاوز اسمنت في القاهرة" -> {"material":"اسمنت","city":"القاهرة","governorate":"القاهرة","condition":null}. /no_think',
        },
        { role: "user", content: cleaned },
      ],
    });

    const content = cleanLlmText(msg?.content);
    if (!content) return fallbackExtract(cleaned);

    const parsed = JSON.parse(content);
    const material = String(parsed?.material ?? "").trim().slice(0, 80);
    if (!material) return fallbackExtract(cleaned);

    const conditionRaw = String(parsed?.condition ?? "").trim().toLowerCase();
    const condition = ["new", "used", "scrap"].includes(conditionRaw) ? conditionRaw : null;

    const result = {
      material,
      city: parsed?.city ? String(parsed.city).trim().slice(0, 80) : null,
      governorate: parsed?.governorate ? String(parsed.governorate).trim().slice(0, 80) : null,
      condition,
    };

    if (parseCache.size >= MAX_CACHE) {
      const oldest = parseCache.keys().next().value;
      if (oldest) parseCache.delete(oldest);
    }
    parseCache.set(cacheKey, { value: result, at: Date.now() });
    return result;
  } catch {
    return fallbackExtract(cleaned);
  }
}
