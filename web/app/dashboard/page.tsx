export const dynamic = "force-dynamic";

import { getUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { redirect } from "next/navigation";
import {
  Search,
  Briefcase,
  FileText,
  Sparkles,
  ArrowRight,
  Clock,
} from "lucide-react";
import Link from "next/link";

export default async function DashboardPage() {
  const user = await getUser();
  if (!user) redirect("/");

  const [savedCount, appliedCount, jobCount, scoredCount, recentJobs] =
    await Promise.all([
      prisma.savedJob.count({ where: { userId: user.id } }),
      prisma.savedJob.count({ where: { userId: user.id, status: "applied" } }),
      prisma.job.count({ where: { isActive: true } }),
      prisma.matchScore.count({ where: { userId: user.id } }),
      prisma.savedJob.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 5,
        include: { job: true },
      }),
    ]);

  return (
    <div>
      <div className="mb-10">
        <h1 className="text-3xl font-semibold mb-2">
          Welcome back{user.name ? `, ${user.name}` : ""}
        </h1>
        <p className="text-muted">
          Here&apos;s what&apos;s happening with your job search.
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
        <StatCard
          icon={<Search className="w-5 h-5 text-accent-light" />}
          label="Current jobs"
          value={jobCount.toLocaleString("en-GB")}
          href="/dashboard/jobs"
        />
        <StatCard
          icon={<Sparkles className="w-5 h-5 text-yellow" />}
          label="Scored for you"
          value={scoredCount}
          href="/dashboard/jobs"
        />
        <StatCard
          icon={<FileText className="w-5 h-5 text-green" />}
          label="Saved jobs"
          value={savedCount}
          href="/dashboard/applications"
        />
        <StatCard
          icon={<Briefcase className="w-5 h-5 text-cyan" />}
          label="Applied"
          value={appliedCount}
          href="/dashboard/applications"
        />
      </div>

      {/* Quick actions */}
      <div className="grid md:grid-cols-2 gap-4 mb-10">
        <Link
          href="/dashboard/jobs"
          className="group bg-surface border border-border rounded-2xl p-6 hover:border-accent/30 transition-colors"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="w-10 h-10 rounded-xl bg-accent-glow border border-accent/20 flex items-center justify-center">
              <Search className="w-5 h-5 text-accent-light" />
            </div>
            <ArrowRight className="w-5 h-5 text-muted group-hover:text-accent-light transition-colors" />
          </div>
          <h3 className="font-semibold mb-1">Search Jobs</h3>
          <p className="text-sm text-muted">
            Browse real jobs across the UK.
          </p>
        </Link>

        <Link
          href="/dashboard/resume"
          className="group bg-surface border border-border rounded-2xl p-6 hover:border-accent/30 transition-colors"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="w-10 h-10 rounded-xl bg-cyan-glow border border-cyan/20 flex items-center justify-center">
              <FileText className="w-5 h-5 text-cyan" />
            </div>
            <ArrowRight className="w-5 h-5 text-muted group-hover:text-cyan transition-colors" />
          </div>
          <h3 className="font-semibold mb-1">Your resume</h3>
          <p className="text-sm text-muted">
            The CV that jobs are matched against.
          </p>
        </Link>
      </div>

      {/* Recent activity */}
      <div className="bg-surface border border-border rounded-2xl p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-semibold text-lg">Recent Activity</h2>
          <Link
            href="/dashboard/jobs"
            className="text-sm text-accent-light hover:underline"
          >
            View all
          </Link>
        </div>

        {recentJobs.length === 0 ? (
          <div className="text-center py-12">
            <Clock className="w-8 h-8 text-muted mx-auto mb-3" />
            <p className="text-muted text-sm mb-4">
              No activity yet. Start by searching for jobs.
            </p>
            <Link
              href="/dashboard/jobs"
              className="inline-flex items-center gap-2 bg-accent text-white px-5 py-2.5 rounded-lg text-sm font-semibold hover:opacity-90 transition-opacity"
            >
              <Search className="w-4 h-4" />
              Search Jobs
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {recentJobs.map((saved) => (
              <div
                key={saved.id}
                className="flex items-center justify-between p-4 rounded-xl bg-background border border-border hover:border-accent/20 transition-colors"
              >
                <div>
                  <p className="font-medium text-sm">{saved.job.title}</p>
                  <p className="text-xs text-muted mt-0.5">
                    {saved.job.company} · {saved.job.location || "Remote"}
                  </p>
                </div>
                <span
                  className={
                    "text-xs font-medium px-2.5 py-1 rounded-full border " +
                    (saved.status === "saved"
                      ? "bg-yellow/10 text-yellow border-yellow/20"
                      : saved.status === "applied"
                      ? "bg-accent/10 text-accent-light border-accent/20"
                      : "bg-green/10 text-green border-green/20")
                  }
                >
                  {saved.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  href,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="bg-surface border border-border rounded-2xl p-5 hover:border-accent/20 transition-colors"
    >
      <div className="flex items-center gap-3 mb-3">
        {icon}
        <span className="text-xs font-medium text-muted">
          {label}
        </span>
      </div>
      <p className="text-2xl font-semibold">{value}</p>
    </Link>
  );
}
