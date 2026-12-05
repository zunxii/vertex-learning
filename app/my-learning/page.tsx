import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { PageFrame } from "@/components/layout/page-frame";
import { SiteHeader } from "@/components/layout/site-header";
import { learnerProgress } from "@/lib/progress/read";
import { lessonHref } from "@/lib/routes";
import { sanityFetch } from "@/sanity/lib/fetch";
import { LESSONS_BY_IDS_QUERY } from "@/sanity/lib/queries";

export default async function MyLearningPage() {
  await auth.protect();
  const { records, enabled } = await learnerProgress();
  const lessons = records.length ? await sanityFetch({
    query: LESSONS_BY_IDS_QUERY,
    params: { ids: records.map((record) => record.lessonId) },
  }) : [];
  const byId = new Map(lessons.map((lesson) => [lesson._id, lesson]));
  const entries = records.flatMap((record) => {
    const lesson = byId.get(record.lessonId);
    return lesson?.slug ? [{ ...record, slug: lesson.slug, title: lesson.title, course: lesson.course?.title }] : [];
  });

  return (
    <PageFrame>
      <SiteHeader activeHref="/my-learning" />
      <main className="flex flex-1 flex-col gap-6 px-6 py-10 sm:px-12 xl:px-18">
        <h1 className="text-heading-1 text-neutral-900">My Learning</h1>
        {!enabled && <p className="text-neutral-500">Progress is currently unavailable.</p>}
        {enabled && entries.length === 0 && <p className="text-neutral-500">Lessons you start or complete will appear here.</p>}
        {entries.length > 0 && (
          <ul className="divide-y divide-canvas-line rounded-lg border border-canvas-line bg-surface">
            {entries.map((entry) => (
              <li key={entry.lessonId}>
                <Link
                  href={lessonHref(entry.slug, entry.completed ? null : entry.position)}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-neutral-900 hover:text-primary-500"
                >
                  <span>{entry.title} <span className="text-small text-neutral-500">{entry.course}</span></span>
                  <span className="text-small">{entry.completed ? "Completed" : "Continue lesson"}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link href="/courses" className="self-start text-primary-500 hover:underline">Browse courses</Link>
      </main>
    </PageFrame>
  );
}
