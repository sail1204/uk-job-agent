"use client";

import { useState, useEffect } from "react";
import { FileText, Upload, Trash2, Star, Loader2, CheckCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface Resume {
  id: string;
  fileName: string;
  fileUrl: string;
  parsedText: string | null;
  reviewScore: number | null;
  reviewFeedback: string | null;
  isDefault: boolean;
  createdAt: string;
}

export default function ResumePage() {
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [selectedResume, setSelectedResume] = useState<Resume | null>(null);
  const [reviewing, setReviewing] = useState(false);

  useEffect(() => {
    fetchResumes();
  }, []);

  async function fetchResumes() {
    try {
      const res = await fetch("/api/resumes");
      const data = await res.json();
      setResumes(data.resumes || []);
    } catch (error) {
      console.error("Failed to fetch resumes:", error);
    } finally {
      setLoading(false);
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/resumes/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (res.ok) {
        setResumes((prev) => [data.resume, ...prev]);
      }
    } catch (error) {
      console.error("Upload error:", error);
    } finally {
      setUploading(false);
    }
  }

  async function deleteResume(id: string) {
    try {
      const res = await fetch(`/api/resumes/${id}`, { method: "DELETE" });
      if (res.ok) {
        setResumes((prev) => prev.filter((r) => r.id !== id));
        if (selectedResume?.id === id) setSelectedResume(null);
      }
    } catch (error) {
      console.error("Delete error:", error);
    }
  }

  async function requestReview(resumeId: string) {
    setReviewing(true);
    try {
      const res = await fetch("/api/agents/resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeId }),
      });
      const data = await res.json();
      if (res.ok) {
        setResumes((prev) =>
          prev.map((r) =>
            r.id === resumeId
              ? { ...r, reviewScore: data.score, reviewFeedback: data.feedback }
              : r
          )
        );
        if (selectedResume?.id === resumeId) {
          setSelectedResume((prev) =>
            prev
              ? { ...prev, reviewScore: data.score, reviewFeedback: data.feedback }
              : null
          );
        }
      }
    } catch (error) {
      console.error("Review error:", error);
    } finally {
      setReviewing(false);
    }
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-semibold mb-2">Resume</h1>
        <p className="text-muted">
          Upload, review, and manage your resumes.
        </p>
      </div>

      {/* Upload area */}
      <div className="bg-surface border border-border border-dashed rounded-2xl p-8 mb-8 text-center hover:border-accent/30 transition-colors">
        <input
          type="file"
          accept=".pdf,.doc,.docx,.txt,.md"
          onChange={handleUpload}
          className="hidden"
          id="resume-upload"
        />
        <label
          htmlFor="resume-upload"
          className="cursor-pointer flex flex-col items-center"
        >
          <div className="w-14 h-14 rounded-2xl bg-accent-glow border border-accent/20 flex items-center justify-center mb-4">
            {uploading ? (
              <Loader2 className="w-6 h-6 text-accent-light animate-spin" />
            ) : (
              <Upload className="w-6 h-6 text-accent-light" />
            )}
          </div>
          <p className="font-medium mb-1">
            {uploading ? "Uploading..." : "Upload your resume"}
          </p>
          <p className="text-sm text-muted">
            PDF, DOC, DOCX, TXT, or MD up to 10MB
          </p>
        </label>
      </div>

      {/* Resume list */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-muted" />
        </div>
      ) : resumes.length === 0 ? (
        <div className="text-center py-12">
          <FileText className="w-10 h-10 text-muted mx-auto mb-4" />
          <p className="text-muted">No resumes uploaded yet.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {resumes.map((resume) => (
            <div
              key={resume.id}
              onClick={() => setSelectedResume(resume)}
              className={cn(
                "bg-surface border rounded-2xl p-5 cursor-pointer transition-colors",
                selectedResume?.id === resume.id
                  ? "border-accent"
                  : "border-border hover:border-accent/30"
              )}
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-accent-glow border border-accent/20 flex items-center justify-center">
                    <FileText className="w-5 h-5 text-accent-light" />
                  </div>
                  <div>
                    <p className="font-medium text-sm truncate max-w-[200px]">
                      {resume.fileName}
                    </p>
                    <p className="text-xs text-muted">
                      {new Date(resume.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {resume.isDefault && (
                    <span className="text-xs font-medium text-yellow flex items-center gap-1">
                      <Star className="w-3 h-3 fill-yellow" />
                      Default
                    </span>
                  )}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteResume(resume.id);
                    }}
                    className="p-2 rounded-lg hover:bg-red/10 text-muted hover:text-red transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {resume.reviewScore !== null && (
                <div className="mb-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs text-muted">AI Review Score</span>
                    <span className="text-xs font-semibold text-accent-light">
                      {resume.reviewScore}/100
                    </span>
                  </div>
                  <div className="h-2 bg-surface-2 rounded-full overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        resume.reviewScore >= 80
                          ? "bg-green"
                          : resume.reviewScore >= 60
                          ? "bg-yellow"
                          : "bg-red"
                      )}
                      style={{ width: `${resume.reviewScore}%` }}
                    />
                  </div>
                </div>
              )}

              {resume.reviewFeedback && (
                <div className="bg-background rounded-xl p-3 mb-3">
                  <p className="text-xs text-muted line-clamp-3">
                    {resume.reviewFeedback}
                  </p>
                </div>
              )}

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  requestReview(resume.id);
                }}
                disabled={reviewing}
                className={cn(
                  "w-full py-2.5 rounded-lg text-sm font-medium border transition-colors",
                  resume.reviewScore
                    ? "border-border text-muted hover:text-foreground hover:border-accent"
                    : "bg-accent text-white border-transparent hover:opacity-90"
                )}
              >
                {reviewing && selectedResume?.id === resume.id ? (
                  <span className="flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Reviewing...
                  </span>
                ) : resume.reviewScore ? (
                  "Re-review"
                ) : (
                  "Get AI Review"
                )}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Selected resume detail */}
      {selectedResume && (
        <div className="mt-6 bg-surface border border-border rounded-2xl p-6">
          <h3 className="font-semibold mb-4">Resume Content</h3>
          <div className="bg-background rounded-xl p-4 max-h-96 overflow-y-auto">
            <pre className="text-sm text-muted whitespace-pre-wrap font-sans">
              {selectedResume.parsedText || "No parsed text available."}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
