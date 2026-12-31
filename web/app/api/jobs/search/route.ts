import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { findPlace, miles } from "@/lib/distance";
import { bm25 } from "@/lib/rank";
import { titleRank } from "@/lib/title-rank";
import { z } from "zod";
import { readFile } from "node:fs/promises";
import path from "node:path";

const searchSchema = z.object({
  query: z.string().default(""),
  location: z.string().default(""),
  seniorOnly: z.boolean().default(false),
  matchedOnly: z.boolean().default(false),
});

const PAGE_SIZE = 100;
const SEMANTIC = "http://127.0.0.1:3002/search";

// Jobs closest in meaning to the search, best first, each with the advert sentence that matched.
// Empty if that service is not running.
async function byMeaning(query: string): Promise<{ id: string; why: string }[]> {
  if (!query.trim()) return [];
  try {
    const res = await fetch(`${SEMANTIC}?q=${encodeURIComponent(query)}`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    return res.ok ? await res.json() : [];
  } catch {
    return [];
  }
}

// Searches the job snapshot loaded by scripts/import-snapshot.mjs.
export async function POST(request: Request) {
  const session = await requireAuth(request as any);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const parsed = searchSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }
    const { query, location, seniorOnly, matchedOnly } = parsed.data;

    // Every word must appear somewhere in the fields searched.
    const matching = (fields: ("title" | "company" | "description")[], place = location.trim()) => ({
      isActive: true,
      AND: (fields.length ? query : "")
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => ({ OR: fields.map((field) => ({ [field]: { contains: word } })) })),
      ...(place && { location: { contains: place } }),
      ...(seniorOnly && { score: { gte: 80 } }),
    });
    const everywhere = matching(["title", "company", "description"]);
    // Senior product roles first, then the newest. This also settles ties between equal BM25 scores.
    const orderBy = [{ score: "desc" as const }, { postedAt: "desc" as const }, { title: "asc" as const }];
    const words = query.split(/\s+/).filter(Boolean);

    let jobs: (Awaited<ReturnType<typeof prisma.job.findMany>>[number] & { miles?: number; matched?: string })[];
    let found: number;
    if (words.length) {
      // Every job with all the words is ranked by BM25, so none is favoured by its employer's name.
      const [candidates, total, ...containing] = await Promise.all([
        prisma.job.findMany({ where: everywhere, orderBy }),
        prisma.job.count({ where: { isActive: true } }),
        ...words.map((word) =>
          prisma.job.count({
            where: {
              isActive: true,
              OR: [{ title: { contains: word } }, { company: { contains: word } }, { description: { contains: word } }],
            },
          }),
        ),
      ]);
      jobs = bm25(candidates, words, total, containing).slice(0, PAGE_SIZE);
      found = candidates.length;
    } else {
      jobs = await prisma.job.findMany({ where: everywhere, orderBy, take: PAGE_SIZE });
      found = await prisma.job.count({ where: everywhere });
    }

    // Hybrid search: merge the keyword list and the meaning list by position (reciprocal rank fusion).
    const results = await byMeaning(query);
    const meant = results.map((r) => r.id);
    const why = new Map(results.map((r) => [r.id, r.why]));
    if (meant.length) {
      // The same location and seniority filters apply, but the words need not appear.
      const allowed = await prisma.job.findMany({ where: { AND: [matching([]), { id: { in: meant } }] } });
      const byId = new Map([...allowed, ...jobs].map((j) => [j.id, j]));
      const keywordIds = jobs.map((j) => j.id);
      const meaningIds = meant.filter((id) => byId.has(id));
      const points = new Map<string, number>();
      for (const list of [keywordIds, meaningIds])
        list.forEach((id, i) => points.set(id, (points.get(id) ?? 0) + 1 / (60 + i)));
      const inKeyword = new Set(keywordIds);
      const inMeaning = new Set(meaningIds);
      found += meaningIds.filter((id) => !inKeyword.has(id)).length;
      jobs = [...points.keys()]
        .sort((a, b) => points.get(b)! - points.get(a)!)
        .slice(0, PAGE_SIZE)
        .map((id) => ({
          ...byId.get(id)!,
          matched: inKeyword.has(id) ? (inMeaning.has(id) ? "both" : "keyword") : "meaning",
        }));
    }

    // Nothing in the town asked for: show what is closest to it instead.
    let nearest = false;
    if (!jobs.length && location.trim()) {
      const here = await findPlace(location);
      if (here) {
        const placed = await prisma.job.findMany({
          where: {
            AND: [
              { OR: [matching(["title", "company", "description"], ""), { AND: [matching([], ""), { id: { in: meant } }] }] },
              { latitude: { not: null } },
            ],
          },
          select: { id: true, latitude: true, longitude: true },
        });
        const closest = new Map(
          placed
            .map((j) => [j.id, miles(here, { lat: j.latitude!, lon: j.longitude! })] as const)
            .sort((a, b) => a[1] - b[1])
            .slice(0, PAGE_SIZE),
        );
        const near = await prisma.job.findMany({ where: { id: { in: [...closest.keys()] } } });
        jobs = near.map((j) => ({ ...j, miles: closest.get(j.id)! })).sort((a, b) => a.miles - b.miles);
        nearest = jobs.length > 0;
      }
    }

    // Scores written by the Matcher agent. "Best matches" lists only scored jobs, highest first.
    const scores = new Map(
      (await prisma.matchScore.findMany({ where: { userId: session.userId } })).map((m) => [
        m.jobId,
        { score: m.score, ...(JSON.parse(m.reasons) as { matches?: string; gaps?: string }) },
      ]),
    );
    if (matchedOnly) {
      const scored = await prisma.job.findMany({
        where: { AND: [matching(["title", "company", "description"]), { id: { in: [...scores.keys()] } }] },
      });
      // Title relevance comes first; the score orders jobs within the same level of title.
      jobs = scored
        .sort((a, b) => titleRank(b.title) - titleRank(a.title) || scores.get(b.id)!.score - scores.get(a.id)!.score)
        .slice(0, PAGE_SIZE);
      found = scored.length;
      nearest = false;
    }

    const [saved, snapshot] = await Promise.all([
      prisma.savedJob.findMany({ where: { userId: session.userId }, select: { jobId: true } }),
      readFile(path.join(process.cwd(), "data/jobs-snapshot.meta.json"), "utf8"),
    ]);

    return NextResponse.json({
      // The details page reads the description itself.
      jobs: jobs.map(({ description, ...job }) => ({ ...job, match: scores.get(job.id), why: why.get(job.id) })),
      total: found,
      semantic: meant.length > 0,
      nearest,
      savedIds: saved.map((s) => s.jobId),
      takenAt: JSON.parse(snapshot).takenAt,
    });
  } catch (error) {
    console.error("Job search error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
