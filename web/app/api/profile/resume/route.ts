import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { RESUME_TYPES, resumePath } from "@/lib/profile";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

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
  await prisma.applicantProfile.upsert({
    where: { userId: session.userId },
    update: { resumeName },
    create: { userId: session.userId, resumeName },
  });
  return NextResponse.json({ resumeName });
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
