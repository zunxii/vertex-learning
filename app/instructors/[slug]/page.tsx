import Image from "next/image";
import { notFound } from "next/navigation";
import { CourseGrid } from "@/components/cards/course-grid";
import { PageFrame } from "@/components/layout/page-frame";
import { SiteHeader } from "@/components/layout/site-header";
import { LessonNotes } from "@/components/lesson/lesson-notes";
import { Breadcrumbs } from "@/components/nav/breadcrumbs";
import { coursesHref } from "@/lib/routes";
import { CACHE_TAGS, sanityFetch } from "@/sanity/lib/fetch";
import { urlFor } from "@/sanity/lib/image";
import { INSTRUCTOR_BY_SLUG_QUERY } from "@/sanity/lib/queries";

export default async function InstructorPage({ params }: PageProps<"/instructors/[slug]">) {
  const { slug } = await params;
  const instructor = await sanityFetch({
    query: INSTRUCTOR_BY_SLUG_QUERY,
    params: { slug },
    tags: [CACHE_TAGS.instructor, CACHE_TAGS.course],
  });
  if (!instructor) notFound();

  return (
    <PageFrame>
      <SiteHeader activeHref={coursesHref} />
      <main className="flex flex-1 flex-col gap-8 px-6 py-10 sm:px-12 xl:px-18">
        <Breadcrumbs items={[{ label: "All Courses", href: coursesHref }, { label: instructor.name ?? "Instructor" }]} />
        <div className="flex flex-wrap items-start gap-6">
          {instructor.photo?.asset && (
            <Image
              src={urlFor(instructor.photo).width(240).height(240).fit("crop").url()}
              alt=""
              width={120}
              height={120}
              className="rounded-lg object-cover"
            />
          )}
          <div className="max-w-2xl">
            <h1 className="text-heading-1 text-neutral-900">{instructor.name}</h1>
            {instructor.expertise?.length ? <p className="mt-2 text-neutral-500">{instructor.expertise.join(", ")}</p> : null}
            {instructor.bio && <div className="mt-5"><LessonNotes notes={instructor.bio} /></div>}
          </div>
        </div>
        {instructor.courses.length > 0 && (
          <section className="space-y-5">
            <h2 className="text-heading-2 text-neutral-900">Courses</h2>
            <CourseGrid courses={instructor.courses} />
          </section>
        )}
      </main>
    </PageFrame>
  );
}
