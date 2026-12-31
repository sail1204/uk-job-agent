import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { KEYS, RESUME_TYPES, resumePath } from "@/lib/profile";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";

const run = promisify(execFile);

// Asks job_agent/applications/cv.py what the résumé says. A failure must not lose the upload.
async function readDetails(file: string, name: string, personal: string[]) {
  const root = path.join(/*turbopackIgnore: true*/ process.cwd(), "..");
  // Assembled at run time, so the build does not follow the link inside .venv.
  const venv = [root, ".venv", "bin", "python"].join("/");
  try {
    const { stdout } = await run(/*turbopackIgnore: true*/ existsSync(venv) ? venv : "python3",
      ["-m", "job_agent.applications.cv", file, name, ...personal], { cwd: root, timeout: 3 * 60 * 1000 });
    return JSON.parse(stdout) as { readable: boolean; details: Record<string, string> };
  } catch (error) {
    console.error("Could not read the résumé:", (error as Error).message.split("\n")[0]);
    return { readable: false, details: {} as Record<string, string> };
  }
}

export async function POST(request: Request) {
  const session = await requireAuth(request as any);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const file = (await request.formData()).get("file");
  if (!(file instanceof File) || !RESUME_TYPES.includes(path.extname(file.name).toLowerCase())) {
    return NextResponse.json({ error: "Choose a PDF or Word file" }, { status: 400 });
  }
  if (file.size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: "The file must be under 5 MB" }, { status: 400 });
  }

  const target = resumePath(session.userId);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, Buffer.from(await file.arrayBuffer()));
  const resumeName = path.basename(file.name);
  const [profile, user] = await Promise.all([
    prisma.applicantProfile.findUnique({ where: { userId: session.userId } }),
    prisma.user.findUnique({ where: { id: session.userId }, select: { name: true, email: true } }),
  ]);
  const personal = `${user?.name ?? ""} ${user?.email.split("@")[0] ?? ""}`.split(/[^\p{L}]+/u).filter(Boolean);
  const read = await readDetails(target, resumeName, personal);

  // Only empty boxes are filled: what the person typed is never replaced.
  const details: Record<string, string> = JSON.parse(profile?.details ?? "{}");
  const added: Record<string, string> = {};
  for (const key of KEYS) {
    const value = read.details[key]?.trim().slice(0, 500);
    if (value && !details[key]?.trim()) details[key] = added[key] = value;
  }

  await prisma.applicantProfile.upsert({
    where: { userId: session.userId },
    update: { resumeName, details: JSON.stringify(details) },
    create: { userId: session.userId, resumeName, details: JSON.stringify(details) },
  });
  return NextResponse.json({ resumeName, added, readable: read.readable });
}

export async function GET(request: Request) {
  const session = await requireAuth(request as any);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const profile = await prisma.applicantProfile.findUnique({ where: { userId: session.userId } });
  if (!profile?.resumeName) return NextResponse.json({ error: "No résumé" }, { status: 404 });

  // ?view shows a PDF in the page; otherwise the file is downloaded.
  const inline = new URL(request.url).searchParams.has("view") && profile.resumeName.toLowerCase().endsWith(".pdf");
  return new NextResponse(await readFile(resumePath(session.userId)), {
    headers: {
      "Content-Type": inline ? "application/pdf" : "application/octet-stream",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(profile.resumeName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
