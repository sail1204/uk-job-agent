"use client";

import { useEffect, useState } from "react";
import { SECTIONS, uploadNote } from "@/lib/profile-fields";

const input =
  "w-full mt-1 bg-background border border-border rounded-xl px-3 py-2.5 text-sm focus:border-accent";

export default function ProfilePage() {
  const [details, setDetails] = useState<Record<string, string> | null>(null);
  const [resumeName, setResumeName] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [resumeNote, setResumeNote] = useState("");

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        setDetails(d.details);
        setResumeName(d.resumeName);
      })
      .catch(() => setNote("Could not load your profile. Sign in again."));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setNote("Saving");
    const res = await fetch("/api/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ details }),
    });
    setNote(res.ok ? "Saved" : "Could not save your details");
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    setResumeNote("Uploading and reading your résumé");
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/profile/resume", { method: "POST", body: form });
    const data = await res.json();
    if (res.ok) {
      setResumeName(data.resumeName);
      // Boxes typed in but not yet saved keep what was typed.
      setDetails((now) => {
        const next = { ...now };
        for (const [key, value] of Object.entries(data.added as Record<string, string>)) next[key] ||= value;
        return next;
      });
    }
    setResumeNote(res.ok ? uploadNote(data.added, data.readable) : data.error);
  }

  if (!details) return <p className="text-muted">{note || "Loading"}</p>;

  const filled = SECTIONS.flatMap((s) => s.fields).filter((f) => details[f.key]?.trim()).length;
  const count = SECTIONS.flatMap((s) => s.fields).length;

  return (
    <div className="max-w-3xl">
      <h1 className="text-3xl font-semibold mb-2">Profile</h1>
      <p className="text-muted mb-6">
        Your details for application forms. {filled} of {count} filled
        {resumeName ? ", résumé added." : ", no résumé yet."}
      </p>

      <section className="bg-surface border border-border rounded-2xl p-5 mb-4">
        <h2 className="font-semibold mb-3">Résumé</h2>
        {resumeName && (
          <p className="text-sm mb-3">
            {resumeName} ·{" "}
            <a href="/api/profile/resume" className="text-accent-light hover:underline">
              Download
            </a>
          </p>
        )}
        <label className="text-sm text-muted block">
          PDF or Word, under 5 MB. Empty boxes are filled from it. With an OpenAI key set, its text is sent to
          OpenAI with your name, contact details and links removed.
          <input
            type="file"
            accept=".pdf,.doc,.docx"
            onChange={(e) => upload(e.target.files?.[0])}
            className="block mt-2 text-sm"
          />
        </label>
        <p role="status" className="text-sm text-muted mt-2">{resumeNote}</p>
      </section>

      <form onSubmit={save}>
        {SECTIONS.map((section) => (
          <fieldset key={section.title} className="bg-surface border border-border rounded-2xl p-5 mb-4">
            <h2 className="font-semibold mb-3">{section.title}</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {section.fields.map((f) => (
                <label key={f.key} className="text-sm">
                  {f.label}
                  {f.type === "yesno" || f.options ? (
                    <select
                      value={details[f.key] ?? ""}
                      onChange={(e) => setDetails({ ...details, [f.key]: e.target.value })}
                      className={input}
                    >
                      <option value="">Not answered</option>
                      {(f.options ?? ["Yes", "No"]).map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={f.type ?? "text"}
                      value={details[f.key] ?? ""}
                      placeholder={f.hint}
                      onChange={(e) => setDetails({ ...details, [f.key]: e.target.value })}
                      className={input}
                    />
                  )}
                </label>
              ))}
            </div>
          </fieldset>
        ))}

        <p className="text-sm text-muted mb-4">
          Consent boxes and diversity questions are not stored. You answer those on each application.
        </p>
        <div className="flex items-center gap-3">
          <button type="submit" className="bg-accent text-white px-6 py-3 rounded-xl font-semibold hover:opacity-90">
            Save details
          </button>
          <span role="status" className="text-sm text-muted">{note}</span>
        </div>
      </form>
    </div>
  );
}
