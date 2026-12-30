import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeFile } from "fs/promises";
import { join } from "path";

export async function POST(request: Request) {
  const session = await requireAuth(request as any);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    // Read file content as text (for MVP, we handle text-based resumes)
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const text = buffer.toString("utf-8");

    // Save to public/resumes directory
    const fileName = `${Date.now()}-${file.name}`;
    const filePath = join(process.cwd(), "public", "resumes", fileName);
    await writeFile(filePath, buffer);

    const resume = await prisma.resume.create({
      data: {
        userId: session.userId,
        fileName: file.name,
        fileUrl: `/resumes/${fileName}`,
        parsedText: text || null,
        isDefault: false,
      },
    });

    return NextResponse.json({ resume });
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
