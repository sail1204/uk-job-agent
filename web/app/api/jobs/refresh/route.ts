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
    await run("python3", ["-m", "job_agent.export", path.join(/*turbopackIgnore: true*/ process.cwd(), "data/jobs-snapshot.json")], {
      cwd: path.join(/*turbopackIgnore: true*/ process.cwd(), ".."),
      timeout: 5 * 60 * 1000,
    });
    return NextResponse.json(await loadSnapshot(prisma));
  } catch (error) {
    console.error("Refresh error:", error);
    return NextResponse.json({ error: "Could not refresh the jobs" }, { status: 500 });
  } finally {
    refreshing = false;
  }
}
