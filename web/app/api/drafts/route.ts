import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { questionKey, missing, type DraftField } from "@/lib/drafts";

// Drafts are written by the agents (job_agent/). This route shows them and takes the person's answers.
export async function GET(request: Request) {
  const session = await requireAuth(request as any);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const drafts = await prisma.applicationDraft.findMany({
    where: { userId: session.userId },
    orderBy: { updatedAt: "desc" },
  });
  const jobs = await prisma.job.findMany({
    where: { id: { in: drafts.map((d) => d.jobId) } },
    select: { id: true, title: true, company: true, location: true, sourceUrl: true },
  });
  const byId = new Map(jobs.map((j) => [j.id, j]));

  return NextResponse.json({
    drafts: drafts
      .filter((d) => byId.has(d.jobId))
      .map((d) => ({ id: d.id, status: d.status, notes: d.notes, fields: JSON.parse(d.fields), job: byId.get(d.jobId) })),
  });
}

const body = z.object({
  id: z.string(),
  answers: z.record(z.string(), z.string().max(2000)).optional(),
  applied: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  const session = await requireAuth(request as any);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { id, answers = {}, applied } = parsed.data;
  const userId = session.userId;

  const draft = await prisma.applicationDraft.findFirst({ where: { id, userId } });
  if (!draft) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const fields: DraftField[] = JSON.parse(draft.fields);
  for (const field of fields) {
    const answer = answers[field.key]?.trim();
    if (answer === undefined || field.type === "yours" || answer === field.value) continue;
    field.value = answer;
    field.source = answer ? "you" : "";
    // Remembered for later forms. Reasons for wanting a job differ per employer, so those are not.
    const question = questionKey(field.label);
    if (answer && !/why|cover letter|interest|motivat/i.test(field.label)) {
      await prisma.savedAnswer.upsert({
        where: { userId_question: { userId, question } },
        update: { answer, label: field.label },
        create: { userId, question, label: field.label, answer },
      });
    }
  }

  const status = applied || draft.status === "applied" ? "applied" : missing(fields).length ? "draft" : "ready";
  await prisma.applicationDraft.update({
    where: { id },
    data: { fields: JSON.stringify(fields), status, updatedAt: new Date().toISOString() },
  });
  if (applied) {
    await prisma.savedJob.upsert({
      where: { userId_jobId: { userId, jobId: draft.jobId } },
      update: { status: "applied" },
      create: { userId, jobId: draft.jobId, status: "applied" },
    });
  }
  return NextResponse.json({ status, fields });
}
