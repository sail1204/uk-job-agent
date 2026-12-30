"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  MapPin,
  Building2,
  ExternalLink,
  Bookmark,
  BookmarkCheck,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  source: string;
  sourceUrl: string;
  score: number;
}

export default function JobsPage() {
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState("");
  const [seniorOnly, setSeniorOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [total, setTotal] = useState(0);
  const [takenAt, setTakenAt] = useState("");
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  const [refreshing, setRefreshing] = useState(false);
  const [refreshNote, setRefreshNote] = useState("");

  async function refresh() {
    setRefreshing(true);
    setRefreshNote("Reading company job feeds. This can take a minute.");
    try {
      const res = await fetch("/api/jobs/refresh", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const failed = data.failedCompanies.length
        ? ` Could not reach: ${data.failedCompanies.join(", ")}.`
        : "";
      setRefreshNote(`${data.added} new, ${data.removed} gone, ${data.total} in total.${failed}`);
      await search();
    } catch (error) {
      setRefreshNote(error instanceof Error ? error.message : "Could not refresh the jobs");
    } finally {
      setRefreshing(false);
    }
  }

  async function search(senior = seniorOnly) {
    setLoading(true);
    try {
      const res = await fetch("/api/jobs/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, location, seniorOnly: senior }),
      });
      const data = await res.json();
      setJobs(data.jobs || []);
      setTotal(data.total || 0);
      setTakenAt(data.takenAt || "");
      setSavedIds(new Set(data.savedIds || []));
    } catch (error) {
      console.error("Search error:", error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    search();
    // Load the snapshot once when the page opens.
  }, []);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    search();
  }

  async function toggleSave(jobId: string) {
    const isSaved = savedIds.has(jobId);
    try {
      const res = await fetch("/api/jobs/save", {
        method: isSaved ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId }),
      });
      if (res.ok) {
        setSavedIds((prev) => {
          const next = new Set(prev);
          if (isSaved) next.delete(jobId);
          else next.add(jobId);
          return next;
        });
      }
    } catch (error) {
      console.error("Save error:", error);
    }
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-semibold mb-2">Job search</h1>
        <p className="text-muted">
          Jobs in and around London, from company job feeds.
          {takenAt && ` Last updated ${new Date(takenAt).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" })}.`}
        </p>
        <div className="flex flex-wrap items-center gap-3 mt-4">
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
            className="flex items-center gap-2 border border-border rounded-xl px-4 py-2.5 text-sm hover:bg-surface-2 disabled:opacity-50"
          >
            {refreshing && <Loader2 className="w-4 h-4 animate-spin" />}
            Refresh jobs
          </button>
          <span role="status" className="text-sm text-muted">{refreshNote}</span>
        </div>
      </div>

      {/* Search form */}
      <form onSubmit={handleSearch} className="mb-8">
        <div className="flex flex-col md:flex-row gap-3 mb-3">
          <div className="flex-1 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Job title, keywords, or company"
              className="w-full bg-surface border border-border rounded-xl pl-12 pr-4 py-3.5 text-sm focus:outline-none focus:border-accent"
            />
          </div>
          <div className="md:w-64 relative">
            <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted" />
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location"
              className="w-full bg-surface border border-border rounded-xl pl-12 pr-4 py-3.5 text-sm focus:outline-none focus:border-accent"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="bg-accent text-white px-8 py-3.5 rounded-xl font-semibold hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Searching...
              </>
            ) : (
              <>Search</>
            )}
          </button>
        </div>

        <label className="flex items-center gap-2 text-sm text-muted cursor-pointer">
          <input
            type="checkbox"
            checked={seniorOnly}
            onChange={(e) => {
              setSeniorOnly(e.target.checked);
              search(e.target.checked);
            }}
          />
          Senior product roles only
        </label>
      </form>

      {/* Results */}
      {jobs.length > 0 && (
        <p className="mb-4 text-sm text-muted">
          Found <span className="text-foreground font-medium">{total}</span> jobs
          {total > jobs.length && `, showing the first ${jobs.length}`}
        </p>
      )}

      <div className="space-y-3">
        {jobs.map((job) => (
          <JobCard
            key={job.id}
            job={job}
            isSaved={savedIds.has(job.id)}
            onToggleSave={() => toggleSave(job.id)}
          />
        ))}
      </div>

      {!loading && jobs.length === 0 && (
        <div className="text-center py-16">
          <Search className="w-10 h-10 text-muted mx-auto mb-4" />
          <p className="text-muted mb-2">No jobs found for this search.</p>
          <p className="text-sm text-muted-2">Try fewer words or another location.</p>
        </div>
      )}
    </div>
  );
}

function JobCard({
  job,
  isSaved,
  onToggleSave,
}: {
  job: Job;
  isSaved: boolean;
  onToggleSave: () => void;
}) {
  return (
    <div className="bg-surface border border-border rounded-2xl p-5 hover:border-accent/20 transition-colors">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-semibold text-foreground">{job.title}</h3>
            {job.score >= 80 && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-green/10 text-green border border-green/20">
                Senior product
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted mb-3">
            <span className="flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5" />
              {job.company}
            </span>
            <span className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" />
              {job.location}
            </span>
            <span className="text-xs text-muted-2">via {job.source}</span>
          </div>
          <div className="flex items-center gap-3">
            <a
              href={job.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-muted hover:text-foreground flex items-center gap-1 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              View on {job.source}
            </a>
          </div>
        </div>
        <div className="flex flex-col items-center gap-2">
          <button
            onClick={onToggleSave}
            className={cn(
              "p-2.5 rounded-xl border transition-colors",
              isSaved
                ? "bg-accent/10 border-accent/30 text-accent-light"
                : "bg-surface-2 border-border text-muted hover:text-foreground"
            )}
          >
            {isSaved ? (
              <BookmarkCheck className="w-5 h-5" />
            ) : (
              <Bookmark className="w-5 h-5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
