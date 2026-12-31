import { prisma } from "@/lib/db";
import { notFound } from "next/navigation";
import Link from "next/link";

export default async function JobDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = await prisma.job.findUnique({ where: { id } });
  if (!job) notFound();

  return (
    <article className="max-w-3xl">
      <Link href="/dashboard/jobs" className="text-sm text-accent-light hover:underline">
        Back to job search
      </Link>
      <h1 className="text-3xl font-semibold mt-4 mb-2">{job.title}</h1>
      <p className="text-muted mb-5">
        {job.company} · {job.location} · via {job.source}
      </p>
      {!job.isActive && (
        <p className="text-sm mb-4">This job was no longer in the feed at the last refresh.</p>
      )}
      <a
        href={job.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block bg-accent text-white px-6 py-3 rounded-xl font-semibold hover:opacity-90 mb-8"
      >
        Open the advert
      </a>
      <div className="bg-surface border border-border rounded-2xl p-6 text-sm leading-relaxed whitespace-pre-line">
        {job.description || "No description in the feed. Open the advert to read it."}
      </div>
    </article>
  );
}
