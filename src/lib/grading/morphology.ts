/**
 * French word forms from Lexique 3.83 (CC BY-SA 4.0; see src/lib/content/morph/ and docs/grading.md).
 * Server-only: the table is ~2 MB and is loaded on first use.
 */
import data from "@/lib/content/morph/forms.json";

export interface Analysis {
  lemma: string;
  /** Lexique part of speech: NOM, ADJ, VER, AUX, ART:def, PRO:per, ... */
  pos: string;
  /** Nominal words: gender (m/f/"") and number (s/p/""). */
  gender: string;
  number: string;
  /** Verbs: Lexique infover entries, e.g. "ind:pre:1p", "par:pas:fs". */
  verb: string[];
  /** Lexique's phonological code: forms that share it sound the same (et, est: "e"). */
  phon: string;
}

let index: Map<string, Analysis[]> | null = null;

function build(): Map<string, Analysis[]> {
  const map = new Map<string, Analysis[]>();
  for (const line of (data as { entries: string[] }).entries) {
    const [lemma, pos, forms] = line.split("\t");
    const isVerb = pos === "VER" || pos === "AUX";
    for (const item of forms.split("|")) {
      const eq = item.indexOf("=");
      const hash = item.indexOf("#", eq);
      const form = item.slice(0, eq);
      const feats = item.slice(eq + 1, hash);
      const phon = item.slice(hash + 1);
      const a: Analysis = isVerb
        ? { lemma, pos, gender: "", number: "", verb: feats ? feats.split(",") : [], phon }
        : {
            lemma,
            pos,
            gender: feats.includes("m") ? "m" : feats.includes("f") ? "f" : "",
            number: feats.includes("p") ? "p" : feats.includes("s") ? "s" : "",
            verb: [],
            phon,
          };
      const list = map.get(form);
      if (list) list.push(a);
      else map.set(form, [a]);
    }
  }
  return map;
}

/** Every analysis of a lower-case form; empty when the form is not in the table. */
export function analyses(form: string): Analysis[] {
  index ??= build();
  // Lexique writes the ligatures out: « sœur » is listed as « soeur ».
  return index.get(form) ?? index.get(form.replace(/œ/g, "oe").replace(/æ/g, "ae")) ?? [];
}

export function isKnownForm(form: string): boolean {
  return analyses(form).length > 0;
}

export interface LemmaForm extends Analysis {
  form: string;
}

let byLemma: Map<string, LemmaForm[]> | null = null;

/** Every form of a lemma with its analysis (all parts of speech), for generating inflection variants. */
export function formsOfLemma(lemma: string): LemmaForm[] {
  if (!byLemma) {
    index ??= build();
    byLemma = new Map();
    for (const [form, list] of index) {
      for (const a of list) {
        const forms = byLemma.get(a.lemma);
        if (forms) forms.push({ ...a, form });
        else byLemma.set(a.lemma, [{ ...a, form }]);
      }
    }
  }
  return byLemma.get(lemma) ?? [];
}

/** The form of a verb lemma for one Lexique feature such as "ind:imp:1p", or null. */
export function verbForm(lemma: string, feature: string): string | null {
  return formsOfLemma(lemma).find((f) => (f.pos === "VER" || f.pos === "AUX") && f.verb.includes(feature))?.form ?? null;
}

/** True when the two forms can be pronounced the same (any reading of each). */
export function soundAlike(a: string, b: string): boolean {
  const pa = new Set(analyses(a).map((x) => x.phon));
  return analyses(b).some((x) => pa.has(x.phon));
}
