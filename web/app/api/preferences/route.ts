import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(request: Request) {
  const session = await requireAuth(request as any);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const preferences = await prisma.userPreference.findUnique({
      where: { userId: session.userId },
    });

    return NextResponse.json({ preferences });
  } catch (error) {
    console.error("Get preferences error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await requireAuth(request as any);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const preferences = await prisma.userPreference.upsert({
      where: { userId: session.userId },
      update: {
        roleTitle: body.roleTitle || null,
        location: body.location || null,
        remotePreference: body.remotePreference || null,
        minSalary: body.minSalary ? parseInt(body.minSalary) : null,
        maxSalary: body.maxSalary ? parseInt(body.maxSalary) : null,
        currency: body.currency || "USD",
        experienceLevel: body.experienceLevel || null,
        industries: body.industries || null,
        jobTypes: body.jobTypes || null,
      },
      create: {
        userId: session.userId,
        roleTitle: body.roleTitle || null,
        location: body.location || null,
        remotePreference: body.remotePreference || null,
        minSalary: body.minSalary ? parseInt(body.minSalary) : null,
        maxSalary: body.maxSalary ? parseInt(body.maxSalary) : null,
        currency: body.currency || "USD",
        experienceLevel: body.experienceLevel || null,
        industries: body.industries || null,
        jobTypes: body.jobTypes || null,
      },
    });

    return NextResponse.json({ preferences });
  } catch (error) {
    console.error("Update preferences error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
