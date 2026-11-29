import { z } from "zod";
import type { GroqConfig } from "../config";
import type { Interpreter } from "./interpreter";
import { extractionPrompt, intentFromModel, modelOutput } from "./model-output";

const completion = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.string(),
        message: z.object({
          content: z.string().nullable(),
          refusal: z.string().nullable().optional(),
        }),
      }),
    )
    .min(1),
});

const responseFormat = {
  type: "json_schema",
  json_schema: {
    name: "ledger_intent",
    strict: true,
    schema: z.toJSONSchema(modelOutput, { target: "draft-7" }),
  },
};

export function groqInterpreter(
  config: GroqConfig,
  request: typeof fetch = fetch,
): Interpreter {
  return {
    name: "Groq (" + config.model + ")",
    usesAi: true,
    async interpret(transcript) {
      const response = await request(config.endpoint, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(config.timeoutMs),
        headers: {
          Authorization: "Bearer " + config.apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: config.model,
          max_completion_tokens: config.maxCompletionTokens,
          messages: [
            { role: "system", content: extractionPrompt },
            { role: "user", content: transcript },
          ],
          response_format: responseFormat,
        }),
      });

      if (!response.ok)
        throw new Error("Groq request failed with status " + response.status);
      const result = completion.parse(await response.json());
      const choice = result.choices[0];
      if (choice.message.refusal || choice.finish_reason === "content_filter") {
        return { intent: "unclear", unknown: [] };
      }
      if (choice.finish_reason !== "stop" || !choice.message.content) {
        throw new Error("Groq returned an incomplete interpretation.");
      }

      const output = modelOutput.parse(JSON.parse(choice.message.content));
      return intentFromModel(output);
    },
  };
}
