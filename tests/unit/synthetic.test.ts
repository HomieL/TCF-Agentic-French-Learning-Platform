import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { PATH } from "@/lib/content/curriculum";
import { ALL_BANK } from "@/lib/content/exercise-bank";
import { CORE_WORDS } from "@/lib/content/vocab";
import { matchAcceptedAnswer } from "@/lib/domain/validation";
import { FeedbackSet, checkFeedbackSet } from "@/lib/eval/feedback-set";
import { structuralChanges } from "@/lib/grading/structural";
import {
  STRUCTURAL_CLASSES,
  applyChanges,
  candidateChanges,
  splitOf,
  synthesizeItem,
  synthesizeWriting,
  targetEvaluation,
  usableSentence,
  type ClosedContent,
  type SynthItem,
} from "@/lib/grading/synthetic";
import { EvaluationSchema } from "@/lib/llm/schemas";

const fill = (acceptedAnswers: string[]): ClosedContent => ({ type: "translation", instructions: "Traduisez.", prompt: "x", acceptedAnswers, hint: null });
const item = (id: string, keys: string[]): SynthItem => ({ id, concept: "passe_compose_etre", cefrLevel: "A2", content: fill(keys) });
const responsesOf = (text: string, cls?: string) =>
  candidateChanges(text)
    .filter((c) => !cls || c.cls === cls)
    .map((c) => text.slice(0, c.start) + c.replacement + text.slice(c.end));
const structural = (text: string, cls: string) => structuralChanges(text).filter((c) => c.cls === cls).map((c) => text.slice(0, c.start) + c.replacement + text.slice(c.end));

describe("synthetic grading cases: word forms", () => {
  it("changes one word in a controlled way and labels the error, its correction and class", () => {
    const cases = synthesizeItem(item("demo-1", ["Elle est partie à huit heures."]));
    const byClass = Object.fromEntries(cases.map((c) => [c.cls, c]));
    expect([
      { response: "Elle et partie à huit heures.", span: "et", correction: "est" },
      { response: "Elle est partie a huit heures.", span: "a huit", correction: "à huit" },
    ]).toContainEqual({ response: byClass.homophone.response, span: byClass.homophone.errors[0].span, correction: byClass.homophone.errors[0].correction });
    expect(byClass.homophone).toMatchObject({ isCorrect: false, errors: [{ category: "spelling" }] });
    expect(byClass.auxiliary.errors[0]).toMatchObject({ correction: expect.stringContaining("est") });
    for (const c of cases.filter((x) => x.errors.length === 1)) {
      expect(c.response).not.toBe("Elle est partie à huit heures.");
      expect(matchAcceptedAnswer(c.content as ClosedContent, c.response)).not.toBe("exact");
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
    // « le cours », « la veille »: nouns after an article, not verbs after a pronoun
    expect(responsesOf("Les étudiants finissent le cours à midi.", "mood")).toEqual([]);
    expect(responsesOf("Elle était tombée la veille de son entrevue.").some((r) => !r.includes(" veille "))).toBe(false);
  });

  it("doesn't call a future an error next to a future time word", () => {
    expect(responsesOf("Cet automne, je commence un nouveau travail.")).not.toContain("Cet automne, je commencerai un nouveau travail.");
  });

  it("changes object pronouns in number only, and only in front of their verb", () => {
    // From an English "it", « la » could be right: only « les » is certainly wrong.
    expect(responsesOf("Je le rechercherai.", "pronoun")).toEqual(["Je les rechercherai."]);
    expect(responsesOf("Ne soyez pas brutal avec lui !", "pronoun")).toEqual([]);
    expect(responsesOf("J'ai foi en l'avenir.", "pronoun")).toEqual([]);
    expect(responsesOf("On apprend beaucoup en faisant des erreurs.", "pronoun")).toEqual([]);
  });

  it("swaps an article's gender only for one-gender nouns, and its number only for plural forms", () => {
    expect(responsesOf("Il parle avec la collègue.", "article")).toEqual([]);
    expect(responsesOf("La ministre a parlé.", "article")).toEqual([]);
    expect(responsesOf("Prenez un comprimé après les repas.", "article")).not.toContain("Prenez un comprimé après le repas.");
    expect(responsesOf("Elle a envoyé les documents.", "article")).toContain("Elle a envoyé le documents.");
    // « des » of « de + les » after a noun is not an article
    expect(responsesOf("Une meilleure protection des locataires.", "article")).not.toContain("Une meilleure protection un locataires.");
  });

  it("never makes an agreement or auxiliary change that can still be right", () => {
    // « je suis allée » is right for a woman: with « je », only a change of number.
    expect(responsesOf("Je suis allé au bureau.", "agreement")).not.toContain("Je suis allée au bureau.");
    // « elle a sorti le chien » is French; « le bureau est fermé » is a state, not a compound tense.
    expect(responsesOf("Elle est sortie hier soir.", "auxiliary")).toEqual([]);
    expect(responsesOf("Le bureau est fermé le lundi.", "auxiliary")).toEqual([]);
    expect(responsesOf("Ma sœur est arrivée hier.", "auxiliary")).toContain("Ma sœur a arrivée hier.");
    // « à le » would need the contraction too: two errors in one
    expect(responsesOf("Ils habitent dans le centre.", "preposition")).not.toContain("Ils habitent à le centre.");
  });

  it("turns a second accepted answer into a correct answer the key leaves out", () => {
    const [paraphrase] = synthesizeItem(item("demo-2", ["Hier, nous sommes allés au cinéma.", "Hier, on est allés au cinéma."])).filter((c) => c.cls === "paraphrase");
    expect(paraphrase).toMatchObject({ isCorrect: true, errors: [], response: "Hier, on est allés au cinéma." });
    expect((paraphrase.content as ClosedContent).acceptedAnswers).toEqual(["Hier, nous sommes allés au cinéma."]);
  });
});

describe("synthetic grading cases: structure", () => {
  it("swaps COD and COI pronouns only for verbs with one construction", () => {
    expect(structural("Le médecin ? Je vais lui téléphoner demain.", "pronoun")).toContain("Le médecin ? Je vais le téléphoner demain.");
    expect(structural("Je lui ai téléphoné hier.", "pronoun")).toContain("Je l'ai téléphoné hier.");
    expect(structural("Je l'aide tous les jours.", "pronoun")).toContain("Je lui aide tous les jours.");
    // « donner » takes both: « je le donne » is French
    expect(structural("Je lui donne le livre.", "pronoun")).toEqual([]);
  });

  it("changes a relative pronoun, not the conjunction « que »", () => {
    expect(structural("La femme qui parle est ma voisine.", "relative")).toContain("La femme que parle est ma voisine.");
    expect(structural("C'est le film dont je t'ai parlé.", "relative")).toContain("C'est le film que je t'ai parlé.");
    expect(structural("C'est le quartier où j'ai grandi.", "relative")).toContain("C'est le quartier que j'ai grandi.");
    for (const s of ["Est-ce que vous habitez à Laval ?", "Il est important que tu signes le bail.", "Ce restaurant est meilleur que l'autre.", "C'est pendant la tempête que nous avons perdu l'électricité.", "L'appartement où j'habite est petit."]) {
      expect(structural(s, "relative")).toEqual([]);
    }
  });

  it("keeps du / de la / des after a negation, but not after « être »", () => {
    expect(structural("Je ne mange pas de viande.", "partitive")).toEqual(["Je ne mange pas de la viande."]);
    expect(structural("Je n'ai pas d'enfants.", "partitive")).toEqual(["Je n'ai pas des enfants."]);
    expect(structural("Je ne veux pas manger de pain.", "partitive")).toEqual(["Je ne veux pas manger du pain."]);
    expect(structural("Ce n'est pas de chance.", "partitive")).toEqual([]);
  });

  it("drops an object's article, not one that may be absent", () => {
    expect(structural("J'aime le café.", "missing_article")).toEqual(["J'aime café."]);
    expect(structural("Je bois de la bière.", "missing_article")).toContain("Je bois bière.");
    for (const s of ["Je rentre du travail à 18 h.", "Vous venez de la gare ?", "L'économie prend de la vigueur.", "Il est un médecin.", "Je parle le français.", "Je vais le faire.", "Je mange un peu.", "Je travaille le lundi.", "Je veux prendre un rendez-vous."]) {
      expect(structural(s, "missing_article")).toEqual([]);
    }
  });

  it("makes irregular comparatives regular, except in fixed phrases", () => {
    expect(structural("Ce restaurant est meilleur que l'autre.", "comparative")).toEqual(["Ce restaurant est plus bon que l'autre."]);
    expect(structural("Elle parle mieux que moi.", "comparative")).toEqual(["Elle parle plus bien que moi."]);
    expect(structural("Tant mieux pour toi.", "comparative")).toEqual([]);
  });

  it("moves adjectives across the noun, never into a second error", () => {
    expect(structural("C'est un bon patron.", "word_order")).toEqual(["C'est un patron bon."]);
    expect(structural("Je vais prendre la salade verte.", "word_order")).toEqual(["Je vais prendre la verte salade."]);
    // « la américaine littérature » would also need « l' »
    expect(structural("La littérature américaine m'intéresse.", "word_order")).toEqual([]);
    // « nouveau », « grand », « dernier » change meaning, not correctness
    expect(structural("C'est une nouvelle voiture.", "word_order")).toEqual([]);
  });

  it("gets a verb's construction wrong in the ways learners do", () => {
    expect(structural("Elle aime lire.", "construction")).toEqual(["Elle aime de lire."]);
    expect(structural("J'ai oublié de fermer la fenêtre.", "construction")).toContain("J'ai oublié à fermer la fenêtre.");
    expect(structural("J'apprends à conduire.", "construction")).toContain("J'apprends de conduire.");
    expect(structural("Je téléphone à ma mère.", "construction")).toContain("Je téléphone ma mère.");
    expect(structural("J'attends le bus.", "construction")).toContain("J'attends pour le bus.");
    // « plus » is also a form of « plaire »; « attendez un instant » is a length of time
    expect(structural("Je n'habite plus à Toronto.", "construction")).toEqual([]);
    expect(structural("Attendez un instant.", "construction")).toEqual([]);
    expect(structural("Je dois partir.", "construction")).toEqual([]);
  });
});

describe("synthetic grading cases: several errors and short texts", () => {
  it("labels two changes with disjoint spans whose corrections restore the key", () => {
    const text = "Nous avons visité un petit appartement hier.";
    const changes = candidateChanges(text);
    const tense = changes.find((c) => c.cls === "tense")!;
    const order = changes.find((c) => c.cls === "word_order")!;
    const applied = applyChanges(text, [tense, order])!;
    expect(applied.labels).toHaveLength(2);
    let restored = applied.response;
    for (const l of [...applied.labels].reverse()) {
      expect(applied.response.split(l.span)).toHaveLength(2);
      restored = restored.replace(l.span, l.correction);
    }
    expect(restored).toBe(text);
    // Changes must be a word apart.
    expect(applyChanges(text, [tense, { ...tense, cls: "accent" }])).toBeNull();
  });

  it("gives every item at most one two-error case, with errors of different classes", () => {
    const cases = synthesizeItem(item("demo-5", ["Hier soir, nous avons mangé une soupe chaude au restaurant."]));
    const multi = cases.filter((c) => c.cls === "multi");
    expect(multi).toHaveLength(1);
    expect(new Set(multi[0].errors.map((e) => e.cls)).size).toBe(2);
    expect(EvaluationSchema.safeParse(targetEvaluation(multi[0])).success).toBe(true);
  });

  it("builds short texts from three lesson examples with zero to three errors, never a tense or mood change", () => {
    const lesson = PATH.find((l) => l.key === "a1_passe_compose")!;
    const texts = synthesizeWriting({ key: lesson.key, title: lesson.title, level: lesson.level, examples: lesson.examples.map((e) => e.fr) });
    expect(texts.length).toBeGreaterThan(0);
    expect(texts.some((t) => t.isCorrect)).toBe(true);
    for (const t of texts) {
      expect(t.content.type).toBe("short_writing");
      expect(t.errors.length).toBeLessThanOrEqual(3);
      expect(t.errors.every((e) => e.cls !== "tense" && e.cls !== "mood")).toBe(true);
      const target = targetEvaluation(t);
      expect(EvaluationSchema.safeParse(target).success).toBe(true);
      expect(target.improved_version).toBe(t.corrected);
      let restored = t.response;
      for (const e of [...t.errors].reverse()) restored = restored.replace(e.span, e.correction);
      expect(restored).toBe(t.corrected);
    }
    expect(usableSentence("J'ai pas le temps.")).toBe(false);
    expect(usableSentence("Personne n'a répondu à mon message.")).toBe(true);
  });

  it("is deterministic and splits by item (lesson examples by lesson)", () => {
    const a = synthesizeItem(item("demo-4", ["Nous avons mangé une pomme."]));
    expect(synthesizeItem(item("demo-4", ["Nous avons mangé une pomme."]))).toEqual(a);
    expect(new Set(a.map((c) => c.split)).size).toBe(1);
    const lessonItem = { ...item("ex-demo-1", ["Nous avons mangé une pomme."]), splitKey: "lesson:demo" };
    expect(synthesizeItem(lessonItem).every((c) => c.split === splitOf("lesson:demo"))).toBe(true);
    const splits = ALL_BANK.map((b) => splitOf(b.id));
    const evalShare = splits.filter((s) => s === "eval").length / splits.length;
    expect(evalShare).toBeGreaterThan(0.1);
    expect(evalShare).toBeLessThan(0.3);
  });

  it("limits Tatoeba items to structural errors when asked", () => {
    const cases = synthesizeItem(item("demo-6", ["Je ne mange pas de viande le soir."]), STRUCTURAL_CLASSES);
    expect(cases.length).toBeGreaterThan(0);
    for (const c of cases) expect(c.errors.some((e) => STRUCTURAL_CLASSES.has(e.cls))).toBe(true);
  });
});

describe("the committed synthetic eval sets", () => {
  const v1 = FeedbackSet.parse(JSON.parse(readFileSync("evals/feedback/cases.synthetic.v1.json", "utf8")));
  const v2 = FeedbackSet.parse(JSON.parse(readFileSync("evals/feedback/cases.synthetic.v2.json", "utf8")));

  it("pass every label check and are all rule-generated", () => {
    for (const set of [v1, v2]) {
      expect(checkFeedbackSet(set)).toEqual([]);
      expect(set.cases.every((c) => c.review.status === "rule_generated")).toBe(true);
    }
  });

  it("hold out whole items (v1, v2) and whole lessons (v2's lesson examples and texts)", () => {
    const splitKey = (itemId: string) => (itemId.startsWith("writing:") ? `lesson:${itemId.slice(8)}` : itemId.startsWith("ex-") ? `lesson:${itemId.slice(3).replace(/-\d+$/, "")}` : itemId);
    for (const set of [v1, v2]) {
      const items = set.cases.map((c) => c.tags.find((t) => t.startsWith("item:"))!.slice(5));
      expect(items.every((id) => splitOf(splitKey(id)) === "eval")).toBe(true);
    }
  });

  it("v2 is what the generator produces from today's content (rerun npm run synth after changing content)", () => {
    const bank = new Map(ALL_BANK.map((b) => [b.id, b]));
    const lessons = new Map(PATH.map((l) => [l.key, l]));
    const tatoeba = new Map(CORE_WORDS.flatMap((w) => w.examples.flatMap((e) => (e.source ? [[e.source.id, { e, level: w.level }] as const] : []))));
    for (const c of v2.cases) {
      const itemId = c.tags.find((t) => t.startsWith("item:"))!.slice(5);
      let regenerated;
      if (itemId.startsWith("writing:")) {
        const l = lessons.get(itemId.slice(8))!;
        regenerated = synthesizeWriting({ key: l.key, title: l.title, level: l.level, examples: l.examples.map((e) => e.fr) });
      } else if (itemId.startsWith("ex-")) {
        const key = itemId.slice(3).replace(/-\d+$/, "");
        const l = lessons.get(key)!;
        const e = l.examples[Number(/-(\d+)$/.exec(itemId)![1]) - 1];
        regenerated = synthesizeItem({ id: itemId, splitKey: `lesson:${key}`, concept: key, cefrLevel: l.level, content: { type: "translation", instructions: "Traduisez en français.", prompt: e.en, acceptedAnswers: [e.fr], hint: null } });
      } else if (itemId.startsWith("tatoeba-")) {
        const t = tatoeba.get(Number(itemId.slice(8)))!;
        regenerated = synthesizeItem({ id: itemId, concept: "other", cefrLevel: t.level, content: { type: "translation", instructions: "Traduisez en français.", prompt: t.e.en, acceptedAnswers: [t.e.fr], hint: null } }, STRUCTURAL_CLASSES);
      } else {
        const b = bank.get(itemId)!;
        regenerated = synthesizeItem({ id: b.id, concept: b.concept, cefrLevel: b.cefrLevel, content: b.content as ClosedContent });
      }
      expect(regenerated.find((r) => r.id === c.id)?.response, c.id).toBe(c.response);
    }
  });

  it("the hand-read spot check covers every class and names real cases", () => {
    const spot = JSON.parse(readFileSync("evals/feedback/synthetic-v2-spot-check.json", "utf8"));
    expect(spot.result.read).toBe(spot.cases.length);
    expect(new Set(spot.cases.map((c: { cls: string }) => c.cls)).size).toBeGreaterThanOrEqual(19);
    const ids = new Set(v2.cases.map((c) => c.id));
    for (const c of spot.cases.filter((x: { split: string }) => x.split === "eval")) expect(ids.has(c.id)).toBe(true);
  });
});
