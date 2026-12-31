"use client";

import { useState, useEffect } from "react";
import {
  Briefcase,
  Clock,
  MapPin,
  Building2,
  ChevronRight,
  Edit3,
  CheckCircle2,
  XCircle,
  MessageSquare,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import Drafts from "./drafts";

interface SavedJob {
  id: string;
  status: string;
  notes: string | null;
  createdAt: string;
  job: {
    id: string;
    title: string;
    company: string;
    location: string | null;
    sourceUrl: string;
  };
}

const statusOptions = [
  { value: "saved", label: "Saved", color: "bg-yellow/10 text-yellow border-yellow/20" },
  { value: "applied", label: "Applied", color: "bg-accent/10 text-accent-light border-accent/20" },
  { value: "phone-screen", label: "Phone Screen", color: "bg-cyan/10 text-cyan border-cyan/20" },
  { value: "interview", label: "Interview", color: "bg-green/10 text-green border-green/20" },
  { value: "take-home", label: "Take Home", color: "bg-accent/10 text-accent-light border-accent/20" },
  { value: "offer", label: "Offer", color: "bg-green/10 text-green border-green/20" },
  { value: "rejected", label: "Rejected", color: "bg-red/10 text-red border-red/20" },
  { value: "archived", label: "Archived", color: "bg-muted/10 text-muted border-muted/20" },
];

export default function ApplicationsPage() {
  const [savedJobs, setSavedJobs] = useState<SavedJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [editingNotes, setEditingNotes] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");

  useEffect(() => {
    fetchSavedJobs();
  }, []);

  async function fetchSavedJobs() {
    try {
      const res = await fetch("/api/jobs/saved");
      const data = await res.json();
      setSavedJobs(data.savedJobs || []);
    } catch (error) {
      console.error("Failed to fetch saved jobs:", error);
    } finally {
      setLoading(false);
    }
  }

  async function updateStatus(id: string, status: string) {
    try {
      const res = await fetch("/api/jobs/saved/update", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (res.ok) {
        setSavedJobs((prev) =>
          prev.map((j) => (j.id === id ? { ...j, status } : j))
        );
      }
    } catch (error) {
      console.error("Failed to update status:", error);
    }
  }

  async function saveNotes(id: string) {
    try {
      const res = await fetch("/api/jobs/saved/update", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, notes: noteText }),
      });
      if (res.ok) {
        setSavedJobs((prev) =>
          prev.map((j) => (j.id === id ? { ...j, notes: noteText } : j))
        );
        setEditingNotes(null);
      }
    } catch (error) {
      console.error("Failed to save notes:", error);
    }
  }

  const filteredJobs =
    filter === "all"
      ? savedJobs
      : savedJobs.filter((j) => j.status === filter);

  const stats = {
    saved: savedJobs.filter((j) => j.status === "saved").length,
    applied: savedJobs.filter((j) => j.status === "applied").length,
    interviewing: savedJobs.filter((j) =>
      ["phone-screen", "interview", "take-home"].includes(j.status)
    ).length,
    offers: savedJobs.filter((j) => j.status === "offer").length,
  };

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-semibold mb-2">Applications</h1>
        <p className="text-muted">Track your job applications from saved to offer.</p>
      </div>

      <Drafts onApplied={fetchSavedJobs} />

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {[
          { label: "Saved", value: stats.saved, color: "text-yellow" },
          { label: "Applied", value: stats.applied, color: "text-accent-light" },
          { label: "Interviewing", value: stats.interviewing, color: "text-cyan" },
          { label: "Offers", value: stats.offers, color: "text-green" },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-surface border border-border rounded-2xl p-5"
          >
            <p className="text-xs font-medium text-muted mb-2">
              {stat.label}
            </p>
            <p className={cn("text-3xl font-semibold", stat.color)}>{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 mb-6">
        {[
          { value: "all", label: "All" },
          { value: "saved", label: "Saved" },
          { value: "applied", label: "Applied" },
          { value: "interview", label: "Interviewing" },
          { value: "offer", label: "Offers" },
          { value: "rejected", label: "Rejected" },
        ].map((f) => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={cn(
              "px-4 py-2 rounded-lg text-sm font-medium transition-colors",
              filter === f.value
                ? "bg-accent text-white"
                : "bg-surface border border-border text-muted hover:text-foreground"
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Job list */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-muted" />
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="text-center py-20">
          <Briefcase className="w-10 h-10 text-muted mx-auto mb-4" />
          <p className="text-muted mb-2">No applications yet.</p>
          <p className="text-sm text-muted-2">
            Save jobs from the search page to start tracking.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredJobs.map((saved) => (
            <div
              key={saved.id}
              className="bg-surface border border-border rounded-2xl p-5"
            >
              <div className="flex items-start justify-between gap-4 mb-4">
                <div>
                  <h3 className="font-semibold">{saved.job.title}</h3>
                  <div className="flex items-center gap-3 text-sm text-muted mt-1">
                    <span className="flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5" />
                      {saved.job.company}
                    </span>
                    {saved.job.location && (
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {saved.job.location}
                      </span>
                    )}
                  </div>
                </div>
                <a
                  href={saved.job.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-accent-light hover:underline flex items-center gap-1"
                >
                  View posting
                  <ChevronRight className="w-4 h-4" />
                </a>
              </div>

              {/* Status selector */}
              <div className="flex flex-wrap gap-2 mb-4">
                {statusOptions.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => updateStatus(saved.id, opt.value)}
                    className={cn(
                      "px-3 py-1.5 rounded-full text-xs font-medium border transition-colors",
                      saved.status === opt.value
                        ? opt.color
                        : "bg-surface-2 border-border text-muted hover:text-foreground"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Notes */}
              <div className="bg-background rounded-xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-muted">
                    Notes
                  </span>
                  {editingNotes === saved.id ? (
                    <div className="flex gap-2">
                      <button
                        onClick={() => saveNotes(saved.id)}
                        className="text-xs text-green hover:underline"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => {
                          setEditingNotes(null);
                          setNoteText("");
                        }}
                        className="text-xs text-muted hover:underline"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setEditingNotes(saved.id);
                        setNoteText(saved.notes || "");
                      }}
                      className="text-xs text-accent-light hover:underline flex items-center gap-1"
                    >
                      <Edit3 className="w-3 h-3" />
                      {saved.notes ? "Edit" : "Add notes"}
                    </button>
                  )}
                </div>
                {editingNotes === saved.id ? (
                  <textarea
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    className="w-full bg-surface border border-border rounded-lg p-3 text-sm focus:outline-none focus:border-accent resize-none"
                    rows={3}
                    placeholder="Add your notes about this application..."
                  />
                ) : (
                  <p className="text-sm text-muted">
                    {saved.notes || "No notes added yet."}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
