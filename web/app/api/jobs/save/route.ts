import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function POST(request: Request) {
  const session = await requireAuth(request as any);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { jobId } = await request.json();

    const existing = await prisma.savedJob.findUnique({
      where: {
        userId_jobId: {
          userId: session.userId,
          jobId,
        },
      },
    });

    if (existing) {
      return NextResponse.json({ saved: existing });
    }

    const saved = await prisma.savedJob.create({
      data: {
        userId: session.userId,
        jobId,
        status: "saved",
      },
    });

    return NextResponse.json({ saved });
  } catch (error) {
    console.error("Save job error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const session = await requireAuth(request as any);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { jobId } = await request.json();

    await prisma.savedJob.deleteMany({
      where: {
        userId: session.userId,
        jobId,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Unsave job error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
