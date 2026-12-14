import Link from "next/link";
import { connection } from "next/server";

import { requireUser } from "@/lib/session";
import { pathLesson } from "@/lib/content/curriculum";
import { getDb } from "@/lib/db/client";
import type { StartingLevel } from "@/lib/domain/curriculum";
import { canOpenLesson, loadPathState } from "@/lib/services/curriculum";
import { listErrors } from "@/lib/services/error-library";
import { examplesForConcepts } from "@/lib/services/knowledge-base";
import { getProfile } from "@/lib/services/profile";

const FILTERS = [
  { key: "active", label: "Active" },
  { key: "mastered", label: "Mastered" },
  { key: "all", label: "All" },
];

function when(d: Date | null) {
  if (!d) return "—";
  const days = Math.round((d.getTime() - Date.now()) / 86_400_000);
  if (days <= 0) return "due now";
  return days === 1 ? "tomorrow" : `in ${days} days`;
}

export default async function ErrorsPage({ searchParams }: PageProps<"/errors">) {
  await connection();
  const user = await requireUser();
  const sp = await searchParams;
  const filter = typeof sp.status === "string" && ["active", "mastered", "all"].includes(sp.status) ? sp.status : "active";
  const db = await getDb();
  const errors = await listErrors(db, user.id, filter === "all" ? {} : { status: filter });
  // From the knowledge base: two short sentences that show each error's rule, and its lesson when the learner can open it.
  const concepts = [...new Set(errors.map((e) => e.conceptKey).filter((k): k is string => Boolean(k)))];
  const examples = await examplesForConcepts(db, concepts, { perConcept: 2, exclude: errors.flatMap((e) => [e.context ?? "", e.correction]) });
  const profile = await getProfile(db, user.id);
  const path = profile && concepts.some((k) => pathLesson(k)) ? await loadPathState(db, user.id, profile.startingLevel as StartingLevel) : null;
  const lessonLink = (key: string | null) => (key && path && pathLesson(key) && canOpenLesson(path, key) ? `/learn/${key}` : null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Error library</h1>
        <p className="text-sm text-muted">Every mistake is linked to the attempt where it happened and scheduled for review. Three correct reviews in a row mark it mastered.</p>
      </div>
      <div className="flex gap-2">
        {FILTERS.map((f) => (
          <Link key={f.key} href={`/errors?status=${f.key}`} className={`chip px-3 py-1 text-sm ${filter === f.key ? "border-accent bg-accent-soft text-accent" : ""}`}>
            {f.label}
          </Link>
        ))}
      </div>
      {errors.length === 0 ? (
        <p className="card text-sm text-muted">No errors here yet.</p>
      ) : (
        <ul className="space-y-3">
          {errors.map((e) => (
            <li key={e.id} className="card space-y-2" data-testid="error-row">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="chip">{e.conceptTitle ?? "Other"}</span>
                <span className="chip">{e.category}</span>
                {e.status === "mastered" && <span className="chip border-good text-good">mastered</span>}
                <span className="ml-auto text-muted">
                  seen {e.failureCount}× · streak {e.successStreak} · next review {e.status === "mastered" ? "—" : when(e.nextReviewAt)}
                </span>
              </div>
              <p className="text-lg">
                <span className="text-bad line-through decoration-1">{e.original}</span> <span className="text-muted">→</span>{" "}
                <span className="font-medium text-good">{e.correction}</span>
              </p>
              {e.context && e.context !== e.original && (
                <p className="text-sm">
                  <span className="text-muted">In: </span>
                  {e.context}
                </p>
              )}
              <p className="text-sm text-muted">{e.explanation}</p>
              <RuleExamples examples={e.conceptKey ? (examples[e.conceptKey] ?? []) : []} lessonHref={lessonLink(e.conceptKey)} title={e.conceptTitle} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RuleExamples({ examples, lessonHref, title }: { examples: { id: string; label: string; data: Record<string, unknown> }[]; lessonHref: string | null; title: string | null }) {
  if (!examples.length && !lessonHref) return null;
  return (
    <div className="space-y-1 border-t border-line pt-2 text-sm" data-testid="rule-examples">
      {examples.length > 0 && <p className="text-xs font-medium uppercase tracking-wide text-muted">The rule in other sentences</p>}
      {examples.length > 0 && (
        <ul className="space-y-0.5">
          {examples.map((x) => (
            <li key={x.id}>
              <span lang="fr">{x.label}</span>
              {typeof x.data.en === "string" && <span className="text-muted"> · {x.data.en}</span>}
            </li>
          ))}
        </ul>
      )}
      {lessonHref && (
        <Link href={lessonHref} className="inline-block text-accent hover:underline">
          Review the lesson{title ? `: ${title}` : ""} →
        </Link>
      )}
    </div>
  );
}
