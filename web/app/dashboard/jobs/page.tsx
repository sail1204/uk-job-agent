"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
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
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  postedAt: string | null;
  miles?: number;
  matched?: "keyword" | "meaning" | "both";
  why?: string;
  match?: { score: number; matches?: string; gaps?: string };
}

// Reed does not say whether a small figure is per day or per hour, so no unit is guessed.
function salary(job: Job) {
  const money = (n: number) =>
    new Intl.NumberFormat("en-GB", { style: "currency", currency: job.salaryCurrency || "GBP", maximumFractionDigits: 0 }).format(n);
  const [low, high] = [job.salaryMin, job.salaryMax];
  if (!low && !high) return "";
  const range = low && high && low !== high ? `${money(low)} to ${money(high)}` : money((high || low)!);
  return (high || low)! >= 10000 ? `${range} a year` : `${range} (day or hour rate)`;
}

function age(postedAt: string | null) {
  if (!postedAt) return null;
  const days = Math.max(0, Math.floor((Date.now() - new Date(postedAt).getTime()) / 86_400_000));
  const text =
    days === 0 ? "today" : days === 1 ? "yesterday" : days < 30 ? `${days} days ago`
    : `on ${new Date(postedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`;
  return { text: `Posted ${text}`, fresh: days <= 3 };
}

// One card per employer, in the order their first job appears.
function byCompany(jobs: Job[]) {
  const groups = new Map<string, Job[]>();
  for (const job of jobs) groups.set(job.company, [...(groups.get(job.company) ?? []), job]);
  return [...groups.values()];
}

export default function JobsPage() {
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState("");
  const [seniorOnly, setSeniorOnly] = useState(false);
  const [matchedOnly, setMatchedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [total, setTotal] = useState(0);
  const [nearestTo, setNearestTo] = useState("");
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

  async function search(senior = seniorOnly, best = matchedOnly) {
    setLoading(true);
    try {
      const res = await fetch("/api/jobs/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, location, seniorOnly: senior, matchedOnly: best }),
      });
      const data = await res.json();
      setJobs(data.jobs || []);
      setTotal(data.total || 0);
      setNearestTo(data.nearest ? location.trim() : "");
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
          Jobs across the UK, from employers' own sites and from Reed.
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
              placeholder="Job title, company, or words in the description"
              className="w-full bg-surface border border-border rounded-xl pl-12 pr-4 py-3.5 text-sm focus:outline-none focus:border-accent"
            />
          </div>
          <div className="md:w-64 relative">
            <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted" />
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Town or city"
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
        <label className="flex items-center gap-2 text-sm text-muted cursor-pointer mt-2">
          <input
            type="checkbox"
            checked={matchedOnly}
            onChange={(e) => {
              setMatchedOnly(e.target.checked);
              search(seniorOnly, e.target.checked);
            }}
          />
          Best matches for me (jobs the Matcher has scored)
        </label>
      </form>

      {/* Results */}
      {nearestTo && (
        <p role="status" className="mb-4 text-sm text-foreground">
          No jobs found in {nearestTo}. Showing the {jobs.length} nearest, by straight-line distance.
        </p>
      )}
      {jobs.length > 0 && !nearestTo && (
        <p className="mb-4 text-sm text-muted">
          Found <span className="text-foreground font-medium">{total}</span> jobs
          {total > jobs.length && `, showing the first ${jobs.length}`}
        </p>
      )}

      <div className="space-y-3">
        {byCompany(jobs).map((group) => (
          <CompanyCard key={group[0].company} jobs={group} savedIds={savedIds} onToggleSave={toggleSave} />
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

function CompanyCard({
  jobs,
  savedIds,
  onToggleSave,
}: {
  jobs: Job[];
  savedIds: Set<string>;
  onToggleSave: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [first, ...others] = jobs;

  return (
    <div className="bg-surface border border-border rounded-2xl p-5 hover:border-accent/30 transition-colors">
      <div className="flex gap-4">
        <span
          aria-hidden
          className="w-11 h-11 shrink-0 rounded-xl bg-accent/10 text-accent-light flex items-center justify-center text-lg font-semibold"
        >
          {first.company.trim().charAt(0).toUpperCase()}
        </span>
        <div className="flex-1 min-w-0">
          <JobRow job={first} isSaved={savedIds.has(first.id)} onToggleSave={onToggleSave} />
          {others.length > 0 && (
            <>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen(!open)}
                className="mt-4 text-sm text-accent-light hover:underline"
              >
                {open ? "Hide" : "Show"} {others.length} more {others.length === 1 ? "role" : "roles"} at {first.company}
              </button>
              {open &&
                others.map((job) => (
                  <div key={job.id} className="border-t border-border mt-4 pt-4">
                    <JobRow job={job} isSaved={savedIds.has(job.id)} onToggleSave={onToggleSave} />
                  </div>
                ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function JobRow({
  job,
  isSaved,
  onToggleSave,
}: {
  job: Job;
  isSaved: boolean;
  onToggleSave: (id: string) => void;
}) {
  const posted = age(job.postedAt);
  const pay = salary(job);

  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <h3 className="font-semibold text-foreground">{job.title}</h3>
          {job.source === "Reed" && (
            // Reed's own icon, loaded from their site.
            <img src="https://www.reed.co.uk/favicon.ico" alt="Reed" title="From Reed" width={16} height={16} referrerPolicy="no-referrer" />
          )}
          {posted?.fresh && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-accent/10 text-accent-light">New</span>
          )}
          {job.match && (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-accent/10 text-accent-light border border-accent/30">
              Match {job.match.score}
            </span>
          )}
          {job.matched === "meaning" && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border border-border text-muted">
              Matched by meaning
            </span>
          )}
          {job.score >= 80 && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-green/10 text-green border border-green/20">
              Senior product
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
          <span className="flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5" />
            {job.company}
          </span>
          <span className="flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5" />
            {job.location}
          </span>
          {job.miles !== undefined && (
            <span className="text-xs font-semibold text-accent-light">
              {job.miles < 1 ? "under a mile" : `${Math.round(job.miles)} miles`} away
            </span>
          )}
          {posted && <span className="text-xs text-muted-2">{posted.text}</span>}
        </div>
        {pay && <p className="text-sm font-medium text-foreground mt-2">{pay}</p>}
        {job.why && (
          <p className="text-sm mt-2 border-l-2 border-accent pl-3">
            <span className="font-semibold">Closest to your search:</span> “{job.why}”
          </p>
        )}
        {job.match?.matches && (
          <div className="text-sm mt-2 space-y-1">
            <p><span className="text-green font-semibold">Fits:</span> {job.match.matches}</p>
            <p className="text-muted"><span className="font-semibold">Gap:</span> {job.match.gaps}</p>
          </div>
        )}
        <div className="flex items-center gap-4 mt-3">
          <Link
            href={`/dashboard/jobs/${job.id}`}
            target="_blank"
            className="border border-border rounded-xl px-4 py-2 text-sm hover:bg-surface-2"
          >
            Show details
          </Link>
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
      <button
        type="button"
        onClick={() => onToggleSave(job.id)}
        aria-label={isSaved ? "Remove from saved" : "Save job"}
        aria-pressed={isSaved}
        className={cn(
          "p-2.5 rounded-xl border transition-colors",
          isSaved ? "bg-accent/10 border-accent/30 text-accent-light" : "bg-surface-2 border-border text-muted hover:text-foreground",
        )}
      >
        {isSaved ? <BookmarkCheck className="w-5 h-5" /> : <Bookmark className="w-5 h-5" />}
      </button>
    </div>
  );
}
