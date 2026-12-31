import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { KEYS } from "@/lib/profile";
import { z } from "zod";

const body = z.object({ details: z.record(z.string(), z.string().max(500)) });

export async function GET(request: Request) {
  const session = await requireAuth(request as any);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [profile, user] = await Promise.all([
    prisma.applicantProfile.findUnique({ where: { userId: session.userId } }),
    prisma.user.findUnique({ where: { id: session.userId }, select: { name: true, email: true } }),
  ]);
  // Before the first save, start from what the account already knows.
  const [firstName = "", ...rest] = (user?.name ?? "").split(" ");
  const details = profile
    ? JSON.parse(profile.details)
    : { firstName, lastName: rest.join(" "), email: user?.email ?? "" };

  return NextResponse.json({ details, resumeName: profile?.resumeName ?? null });
}

export async function PUT(request: Request) {
  const session = await requireAuth(request as any);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid details" }, { status: 400 });

  // Only known fields are kept.
  const details = JSON.stringify(
    Object.fromEntries(KEYS.map((k) => [k, (parsed.data.details[k] ?? "").trim()])),
  );
  await prisma.applicantProfile.upsert({
    where: { userId: session.userId },
    update: { details },
    create: { userId: session.userId, details },
  });
  return NextResponse.json({ saved: true });
}
