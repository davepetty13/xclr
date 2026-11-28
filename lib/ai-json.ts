import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { MODELS, supportsForcedTool, type ModelJob } from "@/lib/anthropic";
import { createMessage, type UsageTrack } from "@/lib/ai-call";

// `limited` = this month's AI limit is used up (the API was not called).
export type AiJsonResult = { ok: true; data: unknown } | { ok: false; error: string; limited?: boolean };

// Get strict JSON from Claude via FORCED TOOL USE.
//
// We deliberately do NOT use output_config.format (structured outputs): that
// path compiles + enforces the JSON Schema and rejects constructs our contracts
// need — notably nullable enums (`{type:["string","null"], enum:[...,null]}`),
// which return `400 invalid_request_error: Enum value ... does not match declared
// type`. A non-strict tool input_schema is a shape hint, not a compiled
// constraint, so the same schema is accepted and the model still returns a clean
// object in tool_use.input. Callers validate/normalize that object themselves.
//
// `job` picks the model from the v3 plan (lib/anthropic.ts MODELS). The system
// prompt is sent as a cacheable block: when it's long enough to qualify, repeat
// calls read it from cache at a tenth of the price.
//
// `user` may be plain text or content blocks (e.g. an image + text for photo reads).
//
// Errors are never swallowed silently — every failure (API error, refusal,
// truncation, missing tool call) is logged with its status/reason to the
// server console, and the caller gets a failure-specific message. Transient
// API errors are retried within the route's time budget (lib/ai-call.ts).
export async function generateJson(opts: {
  job: ModelJob;
  system: string;
  user: string | Anthropic.ContentBlockParam[];
  schema: object;
  toolName: string;
  maxTokens: number;
  deadline: number;
  effort?: "low" | "medium" | "high";
  track?: Omit<UsageTrack, "label">;
}): Promise<AiJsonResult> {
  const model = MODELS[opts.job];
  const forced = supportsForcedTool(model);
  const tag = `[generateJson:${opts.toolName}]`;

  const call = () =>
    createMessage(
      {
        model,
        max_tokens: opts.maxTokens,
        system: [
          { type: "text", text: opts.system, cache_control: { type: "ephemeral" } },
          ...(forced
            ? []
            : [
                {
                  type: "text" as const,
                  text: `Reply ONLY by calling the ${opts.toolName} tool exactly once with the complete result. Do not write any other text.`,
                },
              ]),
        ],
        ...(opts.effort ? { output_config: { effort: opts.effort } } : {}),
        tools: [
          {
            name: opts.toolName,
            description: "Return the result as structured JSON via this tool.",
            input_schema: opts.schema as Anthropic.Tool.InputSchema,
          },
        ],
        tool_choice: forced ? { type: "tool", name: opts.toolName } : { type: "auto" },
        messages: [{ role: "user", content: opts.user }],
      },
      {
        label: `generateJson:${opts.toolName}`,
        deadline: opts.deadline,
        track: opts.track ? { ...opts.track, label: opts.job } : undefined,
      }
    );

  let r = await call();
  // Without a forced tool choice the model can (rarely) answer in plain text;
  // ask once more before giving up.
  if (!forced && r.ok && !r.message.content.some((b) => b.type === "tool_use") && r.message.stop_reason !== "max_tokens") {
    console.error(`${tag} no tool call on auto tool_choice; retrying once`);
    r = await call();
  }
  if (!r.ok) return { ok: false, error: r.error, ...(r.kind === "limit" ? { limited: true } : {}) };
  const message = r.message;

  if (message.stop_reason === "refusal") {
    console.error(`${tag} refusal stop_details=${JSON.stringify(message.stop_details ?? null)}`);
    return { ok: false, error: "The coach declined that request. Try rewording it." };
  }
  if (message.stop_reason === "max_tokens") {
    console.error(
      `${tag} hit max_tokens=${opts.maxTokens} output_tokens=${message.usage.output_tokens}`
    );
    return { ok: false, error: "The coach's answer ran too long and got cut off. Try again." };
  }

  const block = message.content.find((b) => b.type === "tool_use");
  if (!block || block.type !== "tool_use") {
    console.error(`${tag} no tool_use block stop_reason=${message.stop_reason}`);
    return { ok: false, error: "The coach answered without a usable result. Try again." };
  }

  return { ok: true, data: block.input };
}
