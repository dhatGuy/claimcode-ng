// Cloudflare Workers AI client (REST). Credentials from Bun.env (.env), never logged.
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const CHAT_MODEL = () =>
  Bun.env.CF_CHAT_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
export const EMBED_MODEL = "@cf/baai/bge-base-en-v1.5";

function accountId(): string {
  const a = Bun.env.CF_ACCOUNT_ID;
  if (!a) throw new Error("CF_ACCOUNT_ID is not set (see .env)");
  return a;
}
function token(): string {
  const t = Bun.env.CF_API_TOKEN;
  if (!t) throw new Error("CF_API_TOKEN is not set (see .env)");
  return t;
}

export async function aiRun(model: string, body: unknown): Promise<any> {
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId()}/ai/run/${model}`;
  let lastErr: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json: any = await res.json().catch(() => ({}));
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`CF ${model} HTTP ${res.status} (retrying)`);
        await sleep(1000 * 2 ** attempt);
        continue;
      }
      if (!res.ok || json.success === false) {
        throw new Error(
          `CF ${model} HTTP ${res.status}: ${JSON.stringify(json.errors ?? json).slice(0, 300)}`,
        );
      }
      return json.result;
    } catch (e) {
      if (e instanceof Error && e.message.startsWith("CF ") && !e.message.includes("retrying")) throw e;
      lastErr = e;
      await sleep(1000 * 2 ** attempt);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

// Extract the first {...} or [...] block and parse it.
export function parseJson(text: string): any {
  const start = text.search(/[[{]/);
  if (start < 0) throw new Error("no JSON block in reply");
  const open = text[start];
  const end = text.lastIndexOf(open === "{" ? "}" : "]");
  if (end <= start) throw new Error("unterminated JSON block in reply");
  return JSON.parse(text.slice(start, end + 1));
}

type Msg = { role: string; content: string };

async function chatRaw(messages: Msg[], maxTokens: number): Promise<any> {
  const r = await aiRun(CHAT_MODEL(), {
    messages,
    max_tokens: maxTokens,
    temperature: 0,
    seed: 42,
  });
  const resp = r?.response;
  if (resp && typeof resp === "object") return resp; // already parsed by CF
  return String(resp ?? "");
}

// Chat returning parsed JSON; one retry with "Return ONLY valid JSON" on parse failure.
export async function chatJson<T = any>(messages: Msg[], maxTokens = 1024): Promise<T> {
  const first = await chatRaw(messages, maxTokens);
  if (first && typeof first === "object") return first as T;
  try {
    return parseJson(first) as T;
  } catch {
    const retry = await chatRaw(
      [...messages, { role: "user", content: "Return ONLY valid JSON" }],
      maxTokens,
    );
    if (retry && typeof retry === "object") return retry as T;
    return parseJson(retry) as T;
  }
}

export async function embed(
  texts: string[],
  onProgress?: (done: number, total: number) => void,
): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 100) {
    const r = await aiRun(EMBED_MODEL, { text: texts.slice(i, i + 100) });
    out.push(...(r.data as number[][]));
    onProgress?.(out.length, texts.length);
  }
  return out;
}

export async function embedOne(text: string): Promise<number[]> {
  return (await embed([text]))[0];
}
