"use client";

import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import { missing, type DraftField } from "@/lib/drafts";

interface Draft {
  id: string;
  status: "draft" | "ready" | "applied";
  notes: string;
  fields: DraftField[];
  job: { title: string; company: string; location: string | null; sourceUrl: string };
}

const badge = {
  draft: "bg-yellow/10 text-yellow border-yellow/20",
  ready: "bg-green/10 text-green border-green/20",
  applied: "bg-accent/10 text-accent-light border-accent/20",
};

const input = "w-full bg-surface border border-border rounded-lg p-2 text-sm focus:outline-none focus:border-accent";

export default function Drafts({ onApplied }: { onApplied: () => void }) {
  const [drafts, setDrafts] = useState<Draft[]>([]);

  useEffect(() => {
    fetch("/api/drafts")
      .then((r) => r.json())
      .then((d) => setDrafts(d.drafts || []))
      .catch((error) => console.error("Failed to fetch drafts:", error));
  }, []);

  if (!drafts.length) return null;

  return (
    <section className="mb-10">
      <h2 className="text-xl font-semibold mb-1">Prepared by your agents</h2>
      <p className="text-sm text-muted mb-4">
        Nothing has been sent. Fill what is missing, then copy the answers into the employer&apos;s form and submit it yourself.
      </p>
      <div className="space-y-3">
        {drafts.map((draft) => (
          <DraftCard
            key={draft.id}
            draft={draft}
            onChange={(next) => {
              setDrafts((all) => all.map((d) => (d.id === next.id ? next : d)));
              if (next.status === "applied") onApplied();
            }}
          />
        ))}
      </div>
    </section>
  );
}

function DraftCard({ draft, onChange }: { draft: Draft; onChange: (d: Draft) => void }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [error, setError] = useState("");

  const needed = missing(draft.fields);
  const filled = draft.fields.filter((f) => f.value);
  const yours = draft.fields.filter((f) => f.type === "yours");
  // Required answers first, then the ones you may add.
  const empty = draft.fields.filter((f) => !f.value && f.type !== "yours").sort((a, b) => Number(b.required) - Number(a.required));

  async function send(body: { answers?: Record<string, string>; applied?: boolean }) {
    setError("");
    const res = await fetch("/api/drafts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: draft.id, ...body }),
    });
    if (!res.ok) return setError("Could not save. Try again.");
    const { status, fields } = await res.json();
    setTyped({});
    onChange({ ...draft, status, fields });
  }

  return (
    <div className="bg-surface border border-border rounded-2xl p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-semibold">{draft.job.title}</h3>
          <p className="text-sm text-muted">
            {draft.job.company}
            {draft.job.location && ` · ${draft.job.location}`}
          </p>
        </div>
        <span className={cn("px-3 py-1 rounded-full text-xs font-medium border capitalize", badge[draft.status])}>
          {draft.status}
        </span>
      </div>
      <p className="text-sm text-muted mt-2">
        {filled.length} filled, {needed.length} still needed. {draft.notes}
      </p>
      <button onClick={() => setOpen(!open)} className="text-sm text-accent-light hover:underline mt-2">
        {open ? "Hide the form" : "Review and fill"}
      </button>

      {open && (
        <div className="mt-4 space-y-4">
          {empty.map((f) => (
            <label key={f.key} className="block">
              <span className="text-sm font-medium">
                {f.label}
                {f.required && <span className="text-red"> *</span>}
              </span>
              <Answer field={f} value={typed[f.key] ?? ""} onChange={(v) => setTyped({ ...typed, [f.key]: v })} />
            </label>
          ))}
          {filled.length > 0 && (
            <div className="bg-background rounded-xl p-4 space-y-3">
              <p className="text-xs font-medium text-muted">Filled, check before you use them</p>
              {filled.map((f) => (
                <label key={f.key} className="block">
                  <span className="text-sm font-medium">{f.label}</span>
                  <span className="text-xs text-muted-2 ml-2">{f.source}</span>
                  {f.type === "resume" ? (
                    <p className="text-sm text-muted">{f.value}</p>
                  ) : (
                    <Answer field={f} value={typed[f.key] ?? f.value} onChange={(v) => setTyped({ ...typed, [f.key]: v })} />
                  )}
                </label>
              ))}
            </div>
          )}
          {yours.length > 0 && (
            <div className="text-sm text-muted">
              <p className="font-medium text-foreground">Answer these yourself on the employer&apos;s form</p>
              <ul className="list-disc pl-5">
                {yours.map((f) => (
                  <li key={f.key}>{f.label}</li>
                ))}
              </ul>
            </div>
          )}
          {error && <p className="text-sm text-red">{error}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => send({ answers: typed })}
              disabled={!Object.keys(typed).length}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-accent text-white disabled:opacity-50"
            >
              Save answers
            </button>
            <a
              href={draft.job.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 rounded-lg text-sm font-medium border border-border flex items-center gap-1"
            >
              Open application form <ExternalLink className="w-3.5 h-3.5" />
            </a>
            {draft.status !== "applied" && (
              <button onClick={() => send({ applied: true })} className="text-sm text-muted hover:text-foreground">
                I submitted it
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Answer({ field, value, onChange }: { field: DraftField; value: string; onChange: (v: string) => void }) {
  if (field.options.length) {
    return (
      <select value={value} onChange={(e) => onChange(e.target.value)} className={input}>
        <option value="">Choose</option>
        {field.options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    );
  }
  return value.length > 80 || field.label.length > 120 ? (
    <textarea rows={4} value={value} onChange={(e) => onChange(e.target.value)} className={input} />
  ) : (
    <input value={value} onChange={(e) => onChange(e.target.value)} className={input} />
  );
}
