import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import type { Db } from "@/lib/db/client";
import { learnerErrors, modelRuns } from "@/lib/db/schema";
import { OpenAICompatibleProvider } from "@/lib/llm/openai-compatible";
import { PROMPT_VERSIONS } from "@/lib/llm/prompts";
import { submitExerciseAttempt } from "@/lib/services/attempts";
import { T0, freshDb, insertExercises, onboard } from "./helpers";

const FILL = {
  type: "fill_blank" as const,
  instructions: "Complétez la phrase.",
  prompt: "Hier, nous ___ (aller) au cinéma.",
  acceptedAnswers: ["sommes allés"],
};

let db: Db;
beforeEach(async () => {
  db = await freshDb();
  await onboard(db, "u1");
});

/** A small model behind a fake endpoint, returning one real error and one it invented. */
function smallModel() {
  const bodies: string[] = [];
  const fetchFn = (async (_url: string, init: RequestInit) => {
    bodies.push(String(init.body));
    const evaluation = {
      is_correct: false,
      score: 0.4,
      confidence: 0.8,
      task_completed: true,
      feedback_summary: "Aller takes être in the passé composé.",
      errors: [
        { category: "grammar", concept: "passe_compose_etre", original: "allions", correction: "sommes allés", explanation: "A finished trip takes the passé composé with être.", hint: "Which auxiliary does aller take?", existing_error_id: null },
        { category: "spelling", concept: "other", original: "cinema", correction: "cinéma", explanation: "Accent.", hint: "Accent?", existing_error_id: null },
      ],
      improved_version: null,
    };
    return new Response(JSON.stringify({ model: "qwen2.5:3b", choices: [{ message: { content: JSON.stringify(evaluation) }, finish_reason: "stop" }], usage: { prompt_tokens: 800, completion_tokens: 150 } }));
  }) as typeof fetch;
  return { provider: new OpenAICompatibleProvider({ baseUrl: "http://localhost:11434/v1", model: "qwen2.5:3b", fetch: fetchFn }), bodies };
}

describe("grading with a small model behind an OpenAI-compatible API", () => {
  it("goes through the same pipeline and validator as Claude: invented claims are dropped", async () => {
    const { provider, bodies } = smallModel();
    const { ids } = await insertExercises(db, [{ content: FILL }], "u1");
    const fb = await submitExerciseAttempt(db, provider, "u1", { exerciseId: ids[0], response: "allions" }, T0);

    expect(bodies).toHaveLength(1);
    expect(fb.grader).toBe("ai");
    // "cinema" is not in the learner's answer, so the validator drops it; only the real error is recorded.
    expect(fb.errors.map((e) => e.original)).toEqual(["allions"]);
    expect(await db.select().from(learnerErrors).where(eq(learnerErrors.userId, "u1"))).toHaveLength(1);

    const [run] = await db.select().from(modelRuns);
    expect(run).toMatchObject({
      provider: "openai-compatible",
      model: "qwen2.5:3b",
      promptVersion: PROMPT_VERSIONS.analyzeSmall,
      status: "ok",
      inputTokens: 800,
      outputTokens: 150,
      unsupportedClaims: 1,
    });
  });
});
