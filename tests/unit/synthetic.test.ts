import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { ALL_BANK } from "@/lib/content/exercise-bank";
import { matchAcceptedAnswer } from "@/lib/domain/validation";
import { FeedbackSet, checkFeedbackSet } from "@/lib/eval/feedback-set";
import { EvaluationSchema } from "@/lib/llm/schemas";
import { candidateChanges, splitOf, synthesizeItem, targetEvaluation, type ClosedContent, type SynthItem } from "@/lib/grading/synthetic";

const fill = (acceptedAnswers: string[]): ClosedContent => ({ type: "translation", instructions: "Traduisez.", prompt: "x", acceptedAnswers, hint: null });
const item = (id: string, keys: string[]): SynthItem => ({ id, concept: "passe_compose_etre", cefrLevel: "A2", content: fill(keys) });
const responsesOf = (text: string) => candidateChanges(text).map((c) => text.slice(0, c.start) + c.replacement + text.slice(c.end));

describe("synthetic grading cases", () => {
  it("changes one word in a controlled way and labels the error, its correction and class", () => {
    const cases = synthesizeItem(item("demo-1", ["Elle est partie à huit heures."]));
    const byClass = Object.fromEntries(cases.map((c) => [c.cls, c]));
    expect(byClass.homophone).toMatchObject({ response: "Elle et partie à huit heures.", isCorrect: false, errors: [{ span: "et", correction: "est", category: "spelling" }] });
    expect(byClass.auxiliary.errors[0]).toMatchObject({ correction: expect.stringContaining("est") });
    for (const c of cases) {
      expect(c.response).not.toBe("Elle est partie à huit heures.");
      expect(matchAcceptedAnswer(c.content, c.response)).not.toBe("exact");
      // The span points at one place in the response, and applying the correction there restores the key.
      expect(c.response.split(c.errors[0].span)).toHaveLength(2);
      expect(c.response.replace(c.errors[0].span, c.errors[0].correction)).toBe("Elle est partie à huit heures.");
    }
  });

  it("keeps elision the way a learner writes it", () => {
    const fromJai = responsesOf("J'ai travaillé jusqu'à 18 heures.");
    expect(fromJai).toContain("Je suis travaillé jusqu'à 18 heures.");
    expect(fromJai.some((r) => /\bJ'suis\b/.test(r))).toBe(false);
    expect(responsesOf("Je les appelle tous les dimanches.")).toContain("Je l'appelle tous les dimanches.");
  });

  it("leaves clitics, compounds and non-verbs alone", () => {
    const polite = responsesOf("J'aimerais un renseignement, s'il vous plaît.");
    expect(polite.some((r) => r.includes("'il vous") && !r.includes("s'il vous"))).toBe(false);
    expect(responsesOf("J'ai un rendez-vous jeudi.").some((r) => !r.includes("rendez-vous"))).toBe(false);
    expect(responsesOf("Je voudrais quelque chose contre le mal de tête.").some((r) => r.includes("contrer"))).toBe(false);
  });

  it("doesn't call a future an error next to a future time word", () => {
    expect(responsesOf("Cet automne, je commence un nouveau travail.")).not.toContain("Cet automne, je commencerai un nouveau travail.");
  });

  it("turns a second accepted answer into a correct answer the key leaves out", () => {
    const [paraphrase] = synthesizeItem(item("demo-2", ["Hier, nous sommes allés au cinéma.", "Hier, on est allés au cinéma."])).filter((c) => c.cls === "paraphrase");
    expect(paraphrase).toMatchObject({ isCorrect: true, errors: [], response: "Hier, on est allés au cinéma." });
    expect(paraphrase.content.acceptedAnswers).toEqual(["Hier, nous sommes allés au cinéma."]);
  });

  it("builds training targets the provider's schema accepts", () => {
    for (const c of synthesizeItem(item("demo-3", ["Elle est partie à huit heures.", "Elle est partie à 8 heures."]))) {
      expect(EvaluationSchema.safeParse(targetEvaluation(c)).success).toBe(true);
    }
  });

  it("is deterministic and splits by item, not by case", () => {
    const a = synthesizeItem(item("demo-4", ["Nous avons mangé une pomme."]));
    expect(synthesizeItem(item("demo-4", ["Nous avons mangé une pomme."]))).toEqual(a);
    expect(new Set(a.map((c) => c.split)).size).toBe(1);
    const splits = ALL_BANK.map((b) => splitOf(b.id));
    const evalShare = splits.filter((s) => s === "eval").length / splits.length;
    expect(evalShare).toBeGreaterThan(0.1);
    expect(evalShare).toBeLessThan(0.3);
  });
});

describe("the committed synthetic eval set", () => {
  const set = FeedbackSet.parse(JSON.parse(readFileSync("evals/feedback/cases.synthetic.v1.json", "utf8")));

  it("passes every label check and is all rule-generated", () => {
    expect(checkFeedbackSet(set)).toEqual([]);
    expect(set.cases.every((c) => c.review.status === "rule_generated")).toBe(true);
  });

  it("holds out whole items: none of them is in the training split", () => {
    const items = set.cases.map((c) => c.tags.find((t) => t.startsWith("item:"))!.slice(5));
    expect(items.every((id) => splitOf(id) === "eval")).toBe(true);
  });

  it("is what the generator produces from today's content (rerun npm run synth after changing items)", () => {
    const evalIds = ALL_BANK.flatMap((b) =>
      "acceptedAnswers" in b.content && b.content.type !== "dictation"
        ? synthesizeItem({ id: b.id, concept: b.concept, cefrLevel: b.cefrLevel, content: b.content as ClosedContent }).filter((c) => c.split === "eval").map((c) => c.id)
        : [],
    );
    expect(set.cases.map((c) => c.id).sort()).toEqual(evalIds.sort());
  });
});
