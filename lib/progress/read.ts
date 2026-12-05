import "server-only";
import { auth } from "@clerk/nextjs/server";
import { client } from "@/sanity/lib/client";

export interface LessonProgress {
  lessonId: string;
  position: number;
  positionAt?: number;
  completed: boolean;
  _updatedAt: string;
}

export function progressDataset() {
  const dataset = process.env.SANITY_PROGRESS_DATASET?.trim();
  return dataset && dataset !== client.config().dataset ? dataset : null;
}

export async function learnerProgress(lessonIds?: string[]) {
  const dataset = progressDataset();
  const token = process.env.SANITY_PROGRESS_READ_TOKEN?.trim();
  const { userId } = await auth();
  const enabled = Boolean(userId && dataset && token);
  if (!userId || !dataset || !token || lessonIds?.length === 0) {
    return { enabled, records: [] as LessonProgress[] };
  }

  try {
    const records = await client.withConfig({ dataset, token }).fetch<LessonProgress[]>(
      '*[_type == "learnerProgress" && userId == $userId && ($all || lessonId in $ids)] | order(_updatedAt desc){lessonId, position, positionAt, completed, _updatedAt}',
      { userId, all: lessonIds === undefined, ids: lessonIds ?? [] },
      { cache: "no-store" },
    );
    return { enabled, records };
  } catch (error) {
    console.error("[progress] Read failed", error instanceof Error ? error.name : "unknown error");
    return { enabled: false, records: [] as LessonProgress[] };
  }
}
