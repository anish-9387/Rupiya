import type { Interpreter } from "./interpreter";

/**
 * Tries the built-in rules first: they are instant, free and keep the
 * transcript on this server. Only sentences they cannot read go to `ai`.
 */
export function withAiFallback(
  rules: Interpreter,
  ai: Interpreter,
): Interpreter {
  return {
    name: `${rules.name}, then ${ai.name}`,
    usesAi: true,
    async interpret(transcript, language) {
      const first = await rules.interpret(transcript, language);
      if (first.intent !== "unclear") return first;
      try {
        return await ai.interpret(transcript, language);
      } catch {
        return { ...first, reason: "ai-unavailable" };
      }
    },
  };
}
