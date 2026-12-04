/**
 * Minimal OpenAI Responses API client (plain fetch, no SDK).
 * Settings come from the environment: OPENAI_API_KEY, OPENAI_MODEL and, optionally,
 * OPENAI_BASE_URL (a proxy or a local stand-in for testing).
 */

export const DEFAULT_MODEL = "gpt-6.2-sol";

export function aiModel(): string {
  return process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
}

export function aiConfigured(): boolean {
  return !!process.env.OPENAI_API_KEY?.trim();
}

export class AiError extends Error {
  constructor(
    message: string,
    public status = 502,
  ) {
    super(message);
  }
}

export type Message = { role: "user" | "assistant"; content: string };
export type Usage = { input: number; cached: number; output: number };

type ResponsesApiResult = {
  status?: string;
  output_text?: string;
  output?: { type: string; content?: { type: string; text?: string }[] }[];
  usage?: { input_tokens?: number; output_tokens?: number; input_tokens_details?: { cached_tokens?: number } };
  error?: { message?: string } | null;
};

/**
 * `instructions` and the first message (the data) stay the same between questions on the
 * same view, so OpenAI's automatic prompt caching charges them at the cheaper cached rate.
 */
export async function generate(opts: {
  instructions: string;
  input: Message[];
  maxOutputTokens: number;
}): Promise<{ text: string; usage: Usage; model: string }> {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) throw new AiError("The AI is not set up yet. Add OPENAI_API_KEY in Vercel → Settings → Environment Variables.", 503);
  const model = aiModel();

  let res: Response;
  try {
    const base = (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/+$/, "");
    res = await fetch(`${base}/responses`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        instructions: opts.instructions,
        input: opts.input.map((m) => ({ role: m.role, content: m.content })),
        max_output_tokens: opts.maxOutputTokens,
        store: false,
      }),
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    throw new AiError("Could not reach OpenAI. Please try again in a moment.");
  }

  const data = (await res.json().catch(() => ({}))) as ResponsesApiResult;
  if (!res.ok) {
    console.error("OpenAI error", res.status, data.error?.message);
    if (res.status === 401) throw new AiError("OpenAI did not accept the API key. Check OPENAI_API_KEY in Vercel.", 503);
    if (res.status === 429) throw new AiError("OpenAI says the limit or credit is used up. Check billing at platform.openai.com.", 503);
    if (res.status === 404) throw new AiError(`OpenAI does not offer the model "${model}" to this key. Check OPENAI_MODEL.`, 503);
    throw new AiError("OpenAI could not answer right now. Please try again.");
  }

  const text = (
    data.output_text ??
    (data.output ?? [])
      .filter((o) => o.type === "message")
      .flatMap((o) => o.content ?? [])
      .filter((c) => c.type === "output_text")
      .map((c) => c.text ?? "")
      .join("")
  ).trim();
  if (!text) throw new AiError("OpenAI sent an empty answer. Please try again.");

  return {
    text,
    model,
    usage: {
      input: data.usage?.input_tokens ?? 0,
      cached: data.usage?.input_tokens_details?.cached_tokens ?? 0,
      output: data.usage?.output_tokens ?? 0,
    },
  };
}
