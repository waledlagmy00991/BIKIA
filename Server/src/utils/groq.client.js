import { readFileSync } from "node:fs";
import path from "node:path";

const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const COOLDOWN_MS = 5 * 60 * 1000;

let cachedLlmKey = null;
function resolveLlmApiKey() {
  const fromEnv = (process.env.LLM_API_KEY || "").trim();
  if (fromEnv) return fromEnv;
  if (cachedLlmKey !== null) return cachedLlmKey;
  for (const rel of ["../chatbot/keys/llm_key.txt", "chatbot/keys/llm_key.txt"]) {
    try {
      const val = readFileSync(path.resolve(process.cwd(), rel), "utf8").trim();
      if (val) {
        cachedLlmKey = val;
        return val;
      }
    } catch {}
  }
  cachedLlmKey = "";
  return "";
}

// Heavy/agentic tasks use flagship models first; lightweight tasks use 20b first
// so token consumption is spread across separate per-model daily quotas (TPD).
const AGENT_MODEL_CHAIN = [
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "qwen/qwen3.8-27b",
  "allam-2-7b",
];

const FAST_MODEL_CHAIN = [
  "openai/gpt-oss-20b",
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-120b",
  "allam-2-7b",
];

// Tracks models that recently returned 429 so we skip them immediately until cooldown expires
const modelCooldownUntil = new Map();

function getCandidateModels(tier = "agent") {
  const base = tier === "fast" ? FAST_MODEL_CHAIN : AGENT_MODEL_CHAIN;
  const now = Date.now();
  const ready = base.filter((m) => (modelCooldownUntil.get(m) || 0) <= now);
  return ready.length > 0 ? ready : base;
}

export function cleanLlmText(raw) {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<think>[\s\S]*$/gi, "")
    .trim();
}

export async function groqChatCompletion({
  messages,
  tools = null,
  temperature = 0.25,
  maxTokens = 360,
  responseFormat = null,
  timeoutMs = 18_000,
  tier = "agent",
}) {
  const apiKey = resolveLlmApiKey();
  if (!apiKey) return null;

  const candidates = getCandidateModels(tier);

  for (const model of candidates) {
    if (tools && model === "allam-2-7b") continue;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const body = {
        model,
        temperature,
        max_tokens: maxTokens,
        messages,
        ...(tools ? { tools, tool_choice: "auto" } : {}),
        ...(responseFormat ? { response_format: responseFormat } : {}),
      };

      const response = await fetch(GROQ_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          "User-Agent": "bikia-server/1.0",
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (response.status === 429) {
        modelCooldownUntil.set(model, Date.now() + COOLDOWN_MS);
        continue;
      }

      if (!response.ok) continue;

      const data = await response.json().catch(() => null);
      const message = data?.choices?.[0]?.message ?? null;
      if (message) return message;
    } catch {
      continue;
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}
