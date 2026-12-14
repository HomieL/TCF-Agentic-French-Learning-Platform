# Language knowledge base

The knowledge base is the curated language layer (Layer 2 in `design.md`) as one set of records in Postgres. Every
lesson, word, example sentence, exercise, knowledge point and error type is a record. Each record carries its
source, licence, layer, review status and version, and typed links connect the records. Lookups are plain SQL over
indexed columns, with no embeddings and no vector database: the same question always gets the same answer, in the
same order.

Issue: #43.

## Where it comes from

The content files stay the source of truth, and the knowledge base is derived from them:

- lessons: `content/curriculum/`
- core words: `content/vocab/`
- exercises: `content/exercise-bank.ts`
- error classes: `lib/grading/`

`buildKnowledgeBase()` (`src/lib/content/kb/index.ts`) builds the records from these files deterministically. Nobody
edits the stored rows by hand, and neither the app nor the model writes to them.

`seedKnowledgeBase()` (`src/lib/db/seed.ts`) stores the build on every deploy (`npm run db:migrate`) and whenever a
local database opens:

1. It runs the integrity checks and refuses a base that fails any of them.
2. It compares the build's sha256 hash with the last stored build (`kb_builds`). If they match, it does nothing.
3. Otherwise it replaces every source, record and link in one transaction, so a reader sees either the old base or
   the new one, never a mix.

In-memory test databases skip the knowledge base unless a test asks for it:
`createDb(undefined, { knowledgeBase: true })`.

## Records

At the build of 2026-12-14 (`npm run kb -- check`):

| Kind | Count | Source | Review status |
| --- | ---: | --- | --- |
| concept | 63 | knowledge points (18 from `knowledge-points.ts`, 45 from lessons) | author |
| lesson | 63 | learning path | author |
| word | 4,671 | 3,956 core words (levels from FLELex), 715 lesson words | automated review (core) / author |
| example | 6,733 | 6,307 Tatoeba sentences, 426 lesson sentences | automated review (Tatoeba) / author |
| exercise | 685 | 61 seed-bank items; 624 lesson practice and listening items | author |
| error_type | 24 | the offline analyzer's and the synthetic generator's classes | author |

The review statuses mean:

- **author**: written for this project and reviewed by no one else.
- **automated_review**: checked by the review passes in `scripts/vocab/review/`, which are not a teacher's review
  (`docs/vocabulary.md`).
- **teacher_reviewed**: reserved for the teacher review (#34). The integrity checks reject it until that review is
  recorded.

Every Tatoeba sentence keeps its id and author, for attribution. All 6,307 shipped sentences are on the reviewed
list.

## Links

10,008 links, read as "from <rel> to":

| Link | From → to | Count | Meaning |
| --- | --- | ---: | --- |
| teaches | lesson → concept | 63 | the lesson teaches the knowledge point |
| introduces | lesson → word | 715 | the word is in the lesson's vocabulary |
| same_word_as | lesson word → core word | 314 | same head word in the core list |
| illustrates | example → concept | 427 | the sentence shows the rule |
| appears_in | example / exercise → lesson | 1,051 | part of the lesson |
| example_of | example → word | 6,561 | usage example of a core word |
| practises | exercise → concept | 685 | the item practises the knowledge point |
| derived_from | exercise → example | 126 | the listening item plays this sentence |
| belongs_to | error_type → concept | 10 | the type's rule always assigns this concept |
| occurs_in | error_type → concept | 56 | the type is attributed to this concept when the item practises it |

The error-type links come from the grading code itself: the synthetic generator's `CLASS_CONCEPT` and
`CLASS_ITEM_CONCEPTS`, and the concepts the offline analyzer assigns (`content/kb/error-types.ts`).

## Keeping the layers apart

Synthetic content must never become curated content by being stored. The database enforces this as well as the
code:

- `kb_items (source_key, layer)` is a foreign key to `kb_sources (key, layer)`, so a record always has its source's
  layer.
- A CHECK constraint keeps synthetic records `unreviewed`.
- Review status and source layer are CHECK-constrained to known values.
- Links are foreign keys to records, so a link never points at nothing.

The integrity checks (`content/kb/integrity.ts`) repeat these rules and add:

- every source has a licence and an origin;
- link ends are of the right kinds;
- every lesson teaches a concept, every exercise practises one, every example is linked to something, and every
  concept is taught, illustrated or practised;
- concepts and `knowledge_points` match one to one.

Learner data (Layer 3) and official exam rules (Layer 1, `official_rules`) are not in the knowledge base.

## Lookup

`src/lib/services/knowledge-base.ts`:

- `conceptView(key)`: a knowledge point with its lessons, example sentences (shortest first), the words taught with
  it, the error types attributed to it, and how many exercises practise it.
- `wordView(lemma)`: every record of a head word, the lessons that teach it (in path order), and its attributed
  example sentences.
- `examplesForConcepts(keys, { perConcept, exclude })`: a few sentences per concept in one query.
- `findItems({ kind, level, tag })`: by kind, level and tag, e.g. every A2 word tagged `topic:canada`.
- `kbSourceSummary()` and `kbBuildInfo()`: sources with record counts, and the stored build.

In the app, the error library shows two other sentences for each error's rule and links to its lesson when the
learner can open it. The grading tools (`lookup_grammar_rule`) are unchanged, so the model's inputs, and the
recorded eval results, stay the same.

Command line:

```bash
npm run kb -- check                     # build + integrity checks, no database
npm run kb -- concept subjonctif_present
npm run kb -- word mois                 # which lessons teach « mois », with examples
npm run kb -- find word A2 topic:canada
npm run kb -- sources                   # licences and record counts
```

Lookups use `DATABASE_URL` when it is set, else the local PGlite database. Don't open the local database while
`npm run dev` is running: PGlite allows one process at a time. Set `PGLITE_DIR` to a scratch folder instead.

## Not yet

- Links that need language analysis: which Tatoeba sentences show a given rule (« bien que » + subjunctive), or
  which words a lesson's sentences use. These need the lexicon and a rule per concept, and each rule must be certain
  before it may add a link.
- The weak-point analysis (#42) and exercise generation do not read the knowledge base yet.
- Derived corpus statistics (frequencies, coverage) live in `docs/content-quality.md`, not in records.
