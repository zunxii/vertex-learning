import { lessonHref } from "@/lib/routes";
import type { LessonProgress } from "./read";

type Lesson = { _id: string; slug: string | null };

export function curriculumProgress(lessons: Lesson[], records: LessonProgress[]) {
  const byId = new Map(lessons.filter((lesson) => lesson.slug).map((lesson) => [lesson._id, lesson]));
  const completed = records.filter((record) => record.completed && byId.has(record.lessonId));
  const completedIds = new Set(completed.map((record) => record.lessonId));
  const recent = records.find((record) => !record.completed && byId.has(record.lessonId));
  const next = recent ? byId.get(recent.lessonId) : lessons.find((lesson) => lesson.slug && !completedIds.has(lesson._id));

  return {
    completedIds: [...completedIds],
    percent: byId.size ? Math.round((completedIds.size / byId.size) * 100) : 0,
    href: next?.slug ? lessonHref(next.slug, recent?.position) : null,
  };
}
