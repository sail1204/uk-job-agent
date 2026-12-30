import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { z } from "zod";
import { readFile } from "node:fs/promises";
import path from "node:path";

const searchSchema = z.object({
  query: z.string().default(""),
  location: z.string().default(""),
  seniorOnly: z.boolean().default(false),
});

const PAGE_SIZE = 100;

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
    const { query, location, seniorOnly } = parsed.data;

    // Every word must appear in the title or the company name.
    const where = {
      isActive: true,
      AND: query
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => ({
          OR: [{ title: { contains: word } }, { company: { contains: word } }],
        })),
      ...(location.trim() && { location: { contains: location.trim() } }),
      ...(seniorOnly && { score: { gte: 80 } }),
    };

    const [jobs, total, saved, snapshot] = await Promise.all([
      prisma.job.findMany({
        where,
        orderBy: [{ score: "desc" }, { company: "asc" }, { title: "asc" }],
        take: PAGE_SIZE,
      }),
      prisma.job.count({ where }),
      prisma.savedJob.findMany({ where: { userId: session.userId }, select: { jobId: true } }),
      readFile(path.join(process.cwd(), "data/jobs-snapshot.json"), "utf8"),
    ]);

    return NextResponse.json({
      jobs,
      total,
      savedIds: saved.map((s) => s.jobId),
      takenAt: JSON.parse(snapshot).takenAt,
    });
  } catch (error) {
    console.error("Job search error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
