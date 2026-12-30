// Load data/jobs-snapshot.json into the local database.
//   node --env-file=.env scripts/import-snapshot.mjs
import { PrismaClient } from "@prisma/client";
import { loadSnapshot } from "../lib/snapshot.mjs";

const prisma = new PrismaClient();
console.log(await loadSnapshot(prisma));
await prisma.$disconnect();
