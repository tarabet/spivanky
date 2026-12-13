// LLM via haimaker.ai (OpenAI-compatible proxy, same provider as broll-sorter).
// Two jobs: (1) format real lyrics from LRCLIB into the Spivanky Markdown format
// without changing words, (2) fallback: recall lyrics when LRCLIB has nothing.
// The key stays on this laptop (.env.local); this code never runs on Railway.

import OpenAI from "openai";
import type { Step } from "../progress";

export type LlmConfig = { baseURL: string; apiKey: string; model: string; fallbackModel: string };

export type Usage = { prompt: number; completion: number; truncated: number };

/** One finished LLM request, for the per-song log line. */
export type CallInfo = { what: string; model: string; prompt: number; completion: number; finish: string };

// Output caps. Formatting returns the input lyrics plus "> " and blank lines, so the reply
// is about as long as the input. Without a cap a model stuck in a repetition loop runs to
// its own limit (~65k tokens for Gemini 2.5 Flash-Lite) and is billed for all of it.
const FORMAT_MAX_TOKENS_FLOOR = 500;
const FORMAT_MAX_TOKENS_CEIL = 8000;
const RECALL_MAX_TOKENS = 4000;
// Not 0: Gemini models loop more often at temperature 0. Safe because the caller checks
// that formatting did not change any word, and recalled lyrics go to needs_review.
const LLM_TEMPERATURE = 0.3;

/** Generous output budget for formatting: ~1 token per 2 chars covers Cyrillic too. */
function formatMaxTokens(lyrics: string): number {
  return Math.min(FORMAT_MAX_TOKENS_CEIL, FORMAT_MAX_TOKENS_FLOOR + Math.ceil(lyrics.length / 2));
}

/** The reply hit max_tokens: almost always a repetition loop. A retry would loop again. */
export class TruncatedReplyError extends Error {
  constructor(readonly completionTokens: number, maxTokens: number) {
    super(`LLM reply cut off at ${completionTokens} tokens (cap ${maxTokens}); model probably stuck repeating itself`);
  }
}

export function llmConfigFromEnv(modelOverride?: string): LlmConfig | null {
  const baseURL = process.env.LLM_API_BASE_URL?.trim();
  const apiKey = process.env.LLM_API_KEY?.trim();
  const model = modelOverride ?? process.env.LLM_MODEL?.trim();
  if (!baseURL || !apiKey || !model || [baseURL, apiKey, model].some((v) => v.startsWith("<"))) return null;
  // The SDK appends /chat/completions; without /v1 haimaker answers 404.
  if (!/\/v1\/?$/.test(baseURL)) throw new Error("LLM_API_BASE_URL must end in /v1 (e.g. https://api.haimaker.ai/v1)");
  const fallbackModel = modelOverride ?? (process.env.LLM_FALLBACK_MODEL?.trim() || model);
  return { baseURL, apiKey, model, fallbackModel };
}

const LLM_TIMEOUT_MS = 45_000;
const LLM_ATTEMPTS = 2; // first try + 1 retry: at most ~1.5 min per call

export class Llm {
  private client: OpenAI;
  readonly usage: Usage = { prompt: 0, completion: 0, truncated: 0 };
  private calls: CallInfo[] = [];

  constructor(readonly config: LlmConfig) {
    // Retries are done in chat() so each attempt shows up in the progress line.
    this.client = new OpenAI({ baseURL: config.baseURL, apiKey: config.apiKey, timeout: LLM_TIMEOUT_MS, maxRetries: 0 });
  }

  /** Requests made since the last call to this method (one song's worth). */
  takeCalls(): CallInfo[] {
    const out = this.calls;
    this.calls = [];
    return out;
  }

  private async chat(
    model: string, system: string, user: string, json: boolean, maxTokens: number, what: string, step: Step,
  ): Promise<string> {
    for (let attempt = 1; ; attempt++) {
      step(`${what} (${model})${attempt > 1 ? `, attempt ${attempt}/${LLM_ATTEMPTS}` : ""}`);
      try {
        return await this.chatOnce(model, system, user, json, maxTokens, what);
      } catch (err) {
        // Bad request / auth / unknown model will not get better on a retry; neither will a loop.
        const status = (err as { status?: number }).status;
        const permanent =
          err instanceof TruncatedReplyError ||
          (status !== undefined && status >= 400 && status < 500 && status !== 408 && status !== 429);
        if (permanent || attempt >= LLM_ATTEMPTS) throw err;
        step(`${what} failed (${err instanceof Error ? err.message : String(err)}), retrying`);
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
  }

  private async chatOnce(
    model: string, system: string, user: string, json: boolean, maxTokens: number, what: string,
  ): Promise<string> {
    const res = await this.client.chat.completions.create({
      model,
      temperature: LLM_TEMPERATURE,
      max_tokens: maxTokens,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      ...(json ? { response_format: { type: "json_object" as const } } : {}),
    });
    const prompt = res.usage?.prompt_tokens ?? 0;
    const completion = res.usage?.completion_tokens ?? 0;
    const finish = res.choices[0]?.finish_reason ?? "unknown";
    this.usage.prompt += prompt;
    this.usage.completion += completion;
    this.calls.push({ what, model, prompt, completion, finish });
    if (finish === "length") {
      this.usage.truncated++;
      throw new TruncatedReplyError(completion, maxTokens);
    }
    return res.choices[0]?.message?.content ?? "";
  }

  /** Mark choruses as blockquotes. Words must stay identical; the caller verifies this. */
  async formatLyrics(lyrics: string, step: Step = () => {}): Promise<string> {
    const out = await this.chat(this.config.model, FORMAT_PROMPT, lyrics, false, formatMaxTokens(lyrics), "LLM formatting", step);
    return stripFences(out);
  }

  /** Lyrics from the model's own knowledge. null when the model says it does not know them. */
  async recallLyrics(artist: string, title: string, step: Step = () => {}): Promise<string | null> {
    const raw = await this.chat(
      this.config.fallbackModel,
      RECALL_PROMPT,
      JSON.stringify({ artist, title }),
      true,
      RECALL_MAX_TOKENS,
      "LLM recall",
      step,
    );
    const parsed = parseJsonObject(raw);
    if (!parsed) throw new Error(`LLM returned no JSON object: ${raw.slice(0, 120)}`);
    if (parsed.status !== "found") return null;
    const lyrics = typeof parsed.lyrics === "string" ? parsed.lyrics.trim() : "";
    if (!lyrics || /^NOT_FOUND$/i.test(lyrics)) return null;
    return lyrics;
  }
}

const FORMAT_RULES = `Output format (Markdown):
- One line of the song = one line of text. Stanzas are separated by exactly one blank line.
- Every chorus is a blockquote: each of its lines starts with "> ". A stanza that repeats (the same or nearly the same lines several times) is usually the chorus.
- Section markers such as [Verse 1], [Chorus], [Приспів], (x2) are NOT part of the output: use them only to recognise the chorus, then drop them.
- No title, no artist name, no headings, no chords, no comments, no code fences.`;

const FORMAT_PROMPT = `You format song lyrics for a sing-along app.

${FORMAT_RULES}

Hard rule: you must not change, add, remove, translate, correct or reorder ANY word of the lyrics. Keep spelling and punctuation as given. You only decide line breaks between stanzas and which stanzas get "> ". A program compares the words of your output with the input and rejects any difference.

Reply with the formatted lyrics only.`;

const RECALL_PROMPT = `You help a group of friends who sing together. Given a song's artist and title, provide the complete lyrics if, and only if, you know them reliably.

${FORMAT_RULES}

Write the whole song, including every repeat of the chorus written out in full. Keep the original language and spelling of the song; do not translate.

If you do not know this exact song well enough to write its real lyrics, do NOT guess, paraphrase or invent: answer not_found. A wrong line discovered mid-song is worse than no lyrics.

Reply with a JSON object only:
{"status": "found", "lyrics": "<the lyrics in the format above>"}
or
{"status": "not_found"}`;

function stripFences(s: string): string {
  const t = s.trim();
  const m = t.match(/^```[a-z]*\n([\s\S]*?)\n```$/i);
  return m ? m[1] : t;
}

/** Tolerant JSON parse: handles fenced or prose-wrapped objects (see broll-sorter decision 0003). */
function parseJsonObject(raw: string): Record<string, unknown> | null {
  const text = stripFences(raw);
  for (const candidate of [text, text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)]) {
    try {
      const v = JSON.parse(candidate);
      if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
    } catch {}
  }
  return null;
}
