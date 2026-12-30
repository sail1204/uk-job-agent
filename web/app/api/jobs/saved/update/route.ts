import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function PATCH(request: Request) {
  const session = await requireAuth(request as any);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id, status, notes } = await request.json();

    const updated = await prisma.savedJob.updateMany({
      where: {
        id,
        userId: session.userId,
      },
      data: {
        ...(status && { status }),
        ...(notes !== undefined && { notes }),
      },
    });

    return NextResponse.json({ updated });
  } catch (error) {
    console.error("Update saved job error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
