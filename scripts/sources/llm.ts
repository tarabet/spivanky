// LLM via haimaker.ai (OpenAI-compatible proxy, same provider as broll-sorter).
// Two jobs: (1) format real lyrics from LRCLIB into the Spivanky Markdown format
// without changing words, (2) fallback: recall lyrics when LRCLIB has nothing.
// The key stays on this laptop (.env.local); this code never runs on Railway.

import OpenAI from "openai";
import type { Step } from "../progress";

export type LlmConfig = { baseURL: string; apiKey: string; model: string; fallbackModel: string };

export type Usage = { prompt: number; completion: number };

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
  readonly usage: Usage = { prompt: 0, completion: 0 };

  constructor(readonly config: LlmConfig) {
    // Retries are done in chat() so each attempt shows up in the progress line.
    this.client = new OpenAI({ baseURL: config.baseURL, apiKey: config.apiKey, timeout: LLM_TIMEOUT_MS, maxRetries: 0 });
  }

  private async chat(model: string, system: string, user: string, json: boolean, what: string, step: Step): Promise<string> {
    for (let attempt = 1; ; attempt++) {
      step(`${what} (${model})${attempt > 1 ? `, attempt ${attempt}/${LLM_ATTEMPTS}` : ""}`);
      try {
        return await this.chatOnce(model, system, user, json);
      } catch (err) {
        // Bad request / auth / unknown model will not get better on a retry.
        const status = (err as { status?: number }).status;
        const permanent = status !== undefined && status >= 400 && status < 500 && status !== 408 && status !== 429;
        if (permanent || attempt >= LLM_ATTEMPTS) throw err;
        step(`${what} failed (${err instanceof Error ? err.message : String(err)}), retrying`);
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
  }

  private async chatOnce(model: string, system: string, user: string, json: boolean): Promise<string> {
    const res = await this.client.chat.completions.create({
      model,
      temperature: 0,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      ...(json ? { response_format: { type: "json_object" as const } } : {}),
    });
    this.usage.prompt += res.usage?.prompt_tokens ?? 0;
    this.usage.completion += res.usage?.completion_tokens ?? 0;
    return res.choices[0]?.message?.content ?? "";
  }

  /** Mark choruses as blockquotes. Words must stay identical; the caller verifies this. */
  async formatLyrics(lyrics: string, step: Step = () => {}): Promise<string> {
    const out = await this.chat(this.config.model, FORMAT_PROMPT, lyrics, false, "LLM formatting", step);
    return stripFences(out);
  }

  /** Lyrics from the model's own knowledge. null when the model says it does not know them. */
  async recallLyrics(artist: string, title: string, step: Step = () => {}): Promise<string | null> {
    const raw = await this.chat(
      this.config.fallbackModel,
      RECALL_PROMPT,
      JSON.stringify({ artist, title }),
      true,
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
