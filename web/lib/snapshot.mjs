// Load data/jobs-snapshot.json into the database. Jobs that have gone are hidden
// (isActive = false), not deleted, so saved jobs survive.
import { readFile } from "node:fs/promises";

/** @param {import("@prisma/client").PrismaClient} prisma */
export async function loadSnapshot(prisma) {
  const { jobs, failedCompanies = [], failedSources = [] } = JSON.parse(await readFile("data/jobs-snapshot.json", "utf8"));
  const before = new Set(
    (await prisma.job.findMany({ where: { isActive: true }, select: { id: true } })).map((j) => j.id),
  );

  await prisma.$transaction([
    // A company whose feed failed keeps the jobs it already had.
    prisma.job.updateMany({ where: { company: { notIn: failedCompanies }, source: { notIn: failedSources } }, data: { isActive: false } }),
    ...jobs.map(({ id, seniorProduct, ...job }) => {
      const data = { ...job, score: seniorProduct ? 90 : 50, isActive: true };
      return prisma.job.upsert({ where: { id }, update: data, create: { id, ...data } });
    }),
  ]);

  const after = await prisma.job.findMany({ where: { isActive: true }, select: { id: true } });
  const now = new Set(after.map((j) => j.id));
  return {
    total: now.size,
    added: [...now].filter((id) => !before.has(id)).length,
    removed: [...before].filter((id) => !now.has(id)).length,
    failedCompanies: [...failedCompanies, ...failedSources],
  };
}
