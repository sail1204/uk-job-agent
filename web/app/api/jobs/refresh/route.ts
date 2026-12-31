import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadSnapshot } from "@/lib/snapshot.mjs";
import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
let refreshing = false;

// Fetches the company feeds with the Python collector, then loads the result.
export async function POST(request: Request) {
  const session = await requireAuth(request as any);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (refreshing) {
    return NextResponse.json({ error: "A refresh is already running" }, { status: 409 });
  }

  refreshing = true;
  try {
    await run("python3", ["-m", "job_agent.collect.export", path.join(/*turbopackIgnore: true*/ process.cwd(), "data/jobs-snapshot.json")], {
      cwd: path.join(/*turbopackIgnore: true*/ process.cwd(), ".."),
      timeout: 10 * 60 * 1000,
    });
    // Embed new jobs for semantic search, if it is installed. A failure must not lose the refresh.
    const root = path.join(/*turbopackIgnore: true*/ process.cwd(), "..");
    // Assembled at run time, so the build does not follow the link inside .venv.
    const python = [root, ".venv", "bin", "python"].join("/");
    await run(/*turbopackIgnore: true*/ python, ["-m", "job_agent.search.semantic", "index"], {
      cwd: root,
      timeout: 10 * 60 * 1000,
    }).catch((error) => console.error("Embedding skipped:", error.message));
    return NextResponse.json(await loadSnapshot(prisma));
  } catch (error) {
    console.error("Refresh error:", error);
    return NextResponse.json({ error: "Could not refresh the jobs" }, { status: 500 });
  } finally {
    refreshing = false;
  }
}
