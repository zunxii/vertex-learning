import { createHash } from "node:crypto";
import { auth } from "@clerk/nextjs/server";
import { after } from "next/server";
import { z } from "zod";
import { ANALYTICS_EVENTS } from "@/lib/analytics/events";
import { getPostHogClient } from "@/lib/posthog-server";
import { progressDataset, type LessonProgress } from "@/lib/progress/read";
import { client } from "@/sanity/lib/client";

const updateSchema = z.object({
  lessonId: z.string().min(1).max(128).regex(/^[\w.-]+$/),
  position: z.number().int().nonnegative().optional(),
  positionAt: z.number().int().nonnegative().optional(),
  complete: z.literal(true).optional(),
}).refine(({ position, positionAt, complete }) =>
  complete === true || (position !== undefined && positionAt !== undefined),
);

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Sign in to save progress." }, { status: 401 });

  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return Response.json({ error: "Invalid origin." }, { status: 403 });
  }

  const update = updateSchema.safeParse(await request.json().catch(() => null));
  if (!update.success) return Response.json({ error: "Invalid progress update." }, { status: 400 });

  const dataset = progressDataset();
  const token = process.env.SANITY_PROGRESS_WRITE_TOKEN?.trim();
  if (!dataset || !token) return Response.json({ error: "Progress storage is unavailable." }, { status: 503 });

  try {
    const { lessonId, position, positionAt, complete } = update.data;
    const lesson = await client.fetch<{ duration: number | null; slug: string | null } | null>(
      '*[_type == "lesson" && _id == $lessonId][0]{duration, "slug": slug.current}',
      { lessonId },
    );
    if (!lesson?.slug) return Response.json({ error: "Lesson not found." }, { status: 404 });
    if (
      position !== undefined &&
      (!lesson.duration || position > lesson.duration || positionAt === undefined || positionAt > Date.now() + 60_000)
    ) {
      return Response.json({ error: "Invalid playback position." }, { status: 400 });
    }

    const progress = client.withConfig({ dataset, token });
    const id = "learnerProgress." + createHash("sha256").update(JSON.stringify([userId, lessonId])).digest("hex");
    await progress.createIfNotExists({ _id: id, _type: "learnerProgress", userId, lessonId, completed: false, position: 0 });

    for (let attempt = 0; attempt < 4; attempt++) {
      const current = await progress.getDocument<LessonProgress & { _rev: string }>(id);
      if (!current) throw new Error("Missing progress document");

      const completedNow = complete === true && !current.completed;
      const updatePosition = position !== undefined && positionAt !== undefined && positionAt > (current.positionAt ?? 0);
      if (!completedNow && !updatePosition) return Response.json({ completed: current.completed });

      const fields = {
        ...(completedNow ? { completed: true } : {}),
        ...(updatePosition ? { position, positionAt } : {}),
      };
      try {
        const saved = await progress.patch(id).ifRevisionId(current._rev).set(fields).commit();
        if (completedNow) {
          after(async () => {
            const posthog = getPostHogClient();
            posthog?.capture({
              distinctId: userId,
              event: ANALYTICS_EVENTS.lessonCompleted,
              properties: { lesson_slug: lesson.slug, source: "mark_complete" },
            });
            await posthog?.flush();
          });
        }
        return Response.json({ completed: saved.completed });
      } catch (error) {
        if ((error as { statusCode?: number })?.statusCode !== 409) throw error;
      }
    }
    return Response.json({ error: "Progress changed. Please retry." }, { status: 409 });
  } catch (error) {
    console.error("[progress] Write failed", error instanceof Error ? error.name : "unknown error");
    return Response.json({ error: "Progress could not be saved." }, { status: 502 });
  }
}
