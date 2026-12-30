import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function POST(request: Request) {
  const session = await requireAuth(request as any);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { resumeId } = await request.json();

    const resume = await prisma.resume.findUnique({
      where: { id: resumeId },
    });

    if (!resume || !resume.parsedText) {
      return NextResponse.json({ error: "Resume not found or empty" }, { status: 404 });
    }

    // TODO: Integrate with Anthropic for real review
    // For MVP, return mock feedback
    const mockScore = 65 + Math.floor(Math.random() * 30);
    const mockFeedback = generateMockFeedback(resume.parsedText, mockScore);

    await prisma.resume.update({
      where: { id: resumeId },
      data: {
        reviewScore: mockScore,
        reviewFeedback: mockFeedback,
      },
    });

    return NextResponse.json({ score: mockScore, feedback: mockFeedback });
  } catch (error) {
    console.error("Resume review error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

function generateMockFeedback(text: string, score: number): string {
  const feedbacks = [
    "Your resume has a solid foundation. Consider adding more quantifiable achievements to each role. Numbers speak louder than responsibilities.",
    "Good structure and readability. The summary could be more targeted — try tailoring it to specific roles you're applying for.",
    "Strong technical skills section. Consider moving your most relevant experience higher and using stronger action verbs.",
    "Your resume is well-organized. Add a projects section if you have open-source or side projects. Consider ATS keyword optimization.",
    "Great experience section. The education section is concise and effective. Consider adding certifications or relevant coursework.",
  ];
  return feedbacks[Math.floor(Math.random() * feedbacks.length)];
}
