import Link from "next/link";

import { GuestStartButton } from "@/components/auth-controls";
import { SITE_NAME } from "@/lib/site";

const LOOP = [
  { title: "Tell it where you are", body: "Your level (complete beginners welcome), exam date and weekly hours. Two minutes; after that, your answers decide what comes next." },
  { title: "Get today's session", body: "A 15–45 minute plan: the next lesson on your path, due reviews, your recurring errors and your weakest concepts." },
  { title: "Practice, get corrected", body: "Drills, reading, dictation and short writing tasks. Each error is explained, linked to the sentence where you made it, and added to your library." },
  { title: "It comes back when you'd forget", body: "Spaced reviews bring every correction back on schedule until you get it right three times in a row." },
];

const TRUST = [
  {
    title: "Errors you can trace",
    body: "Every correction points to the attempt it came from. Repeat mistakes are merged, counted, and reviewed — not re-explained from scratch each time.",
  },
  {
    title: "Ranges, not fake scores",
    body: "Skill estimates are shown as ranges that narrow as you practice. No made-up NCLC number, no pronunciation score it can't back up.",
  },
  {
    title: "AI only where it is needed, and checked",
    body: "Mistakes a French dictionary can prove (auxiliary, agreement, accents, homophones) are explained without AI. The rest goes to the model, whose feedback is validated before anything is saved.",
  },
];

const TODAY = [
  "A learning path from zero to B2: 63 short lessons, each unlocked when you master the last",
  "3,956 core words as flashcards, almost all with a native speaker's recording",
  "Writing & reading practice with explained feedback",
  "TCF-format writing tasks 1–3 with official word ranges and an NCLC range estimate",
  "Listening: dictation and listen-and-choose, read by your browser's voice",
  "Error library, spaced reviews and adaptive daily sessions (15 / 30 / 45 min)",
];

const NOT_YET = ["Speaking practice", "Real exam-style audio and timed mock exams"];

export function Landing() {
  return (
    <div className="space-y-16 py-4">
      <section className="space-y-6">
        <p className="text-sm font-medium text-accent">Free · TCF Canada · from zero to NCLC 7</p>
        <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">French practice that remembers what you got wrong.</h1>
        <p className="max-w-2xl text-lg text-muted">
          The {SITE_NAME} teaches French from the first lesson to B2 and prepares you for the TCF Canada. It keeps a model of what you know, plans each
          session around your recurring mistakes and what you&apos;re about to forget, and shows its confidence honestly. Built for adults preparing for
          Canadian immigration alongside a full-time job.
        </p>
        <div className="flex flex-wrap items-start gap-3">
          <GuestStartButton />
          <Link href="/sign-in" className="btn-ghost px-5 py-2.5 text-base">
            Sign in
          </Link>
        </div>
        <p className="text-xs text-muted">Guest progress is tied to this browser and moves to your account if you sign up later.</p>
      </section>

      <section className="space-y-5">
        <h2 className="text-xl font-semibold tracking-tight">How a day of practice works</h2>
        <ol className="grid gap-4 sm:grid-cols-2">
          {LOOP.map((s, i) => (
            <li key={s.title} className="card space-y-2">
              <p className="text-xs font-medium tabular-nums text-muted">Step {i + 1}</p>
              <h3 className="font-semibold">{s.title}</h3>
              <p className="text-sm text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-5">
        <h2 className="text-xl font-semibold tracking-tight">Feedback you can trust</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {TRUST.map((t) => (
            <div key={t.title} className="space-y-2">
              <h3 className="font-semibold">{t.title}</h3>
              <p className="text-sm text-muted">{t.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">What&apos;s here today</h2>
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          {TODAY.map((item) => (
            <li key={item}>
              <span className="text-good">●</span> {item}
            </li>
          ))}
          {NOT_YET.map((item) => (
            <li key={item}>
              <span className="text-muted">○</span> {item} — not built yet
            </li>
          ))}
        </ul>
      </section>

      <footer className="space-y-1 border-t border-line pt-6 text-xs text-muted">
        <p>
          Independent practice tool. Not affiliated with or endorsed by France Éducation international, the publisher of the TCF. Practice material is
          original or AI-generated and labeled as such; no real exam content is used. Practice exercises may be generated with Google
          Gemini; your writing, and answers the app cannot check by itself, are evaluated with Anthropic&apos;s Claude and never sent to Gemini.
        </p>
      </footer>
    </div>
  );
}
