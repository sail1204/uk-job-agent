// Load data/jobs-snapshot.json into the local database.
// Earlier jobs are hidden (isActive = false), not deleted.
//   node --env-file=.env scripts/import-snapshot.mjs
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const { jobs } = JSON.parse(readFileSync("data/jobs-snapshot.json", "utf8"));

await prisma.$transaction(
  [
    prisma.job.updateMany({ data: { isActive: false } }),
    ...jobs.map(({ id, seniorProduct, ...job }) => {
      const data = { ...job, score: seniorProduct ? 90 : 50, isActive: true };
      return prisma.job.upsert({ where: { id }, update: data, create: { id, ...data } });
    }),
  ],
);
console.log(`${await prisma.job.count({ where: { isActive: true } })} active jobs`);
await prisma.$disconnect();
