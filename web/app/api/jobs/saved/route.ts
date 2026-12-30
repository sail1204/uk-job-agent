import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(request: Request) {
  const session = await requireAuth(request as any);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const savedJobs = await prisma.savedJob.findMany({
      where: { userId: session.userId },
      include: { job: true },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ savedJobs });
  } catch (error) {
    console.error("Get saved jobs error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
