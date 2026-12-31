"use client";

import { useEffect, useState } from "react";
import { uploadNote } from "@/lib/profile-fields";

// Shows the same résumé as the Profile page, which is the one the Matcher reads.
export default function ResumePage() {
  const [name, setName] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [note, setNote] = useState("Loading");

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        setName(d.resumeName);
        setNote("");
      })
      .catch(() => setNote("Could not load your résumé. Sign in again."));
  }, []);

  async function upload(file: File | undefined) {
    if (!file) return;
    setNote("Uploading and reading your résumé");
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/profile/resume", { method: "POST", body: form });
    const data = await res.json();
    if (res.ok) {
      setName(data.resumeName);
      setVersion((v) => v + 1);
    }
    setNote(res.ok ? uploadNote(data.added, data.readable) : data.error);
  }

  return (
    <div className="max-w-4xl">
      <h1 className="text-3xl font-semibold mb-2">Resume</h1>
      <p className="text-muted mb-6">The Matcher compares jobs with this file, and empty Profile boxes are filled from it. With an OpenAI key
        set, its text is sent to OpenAI with your name, contact details and links removed.</p>

      <section className="bg-surface border border-border rounded-2xl p-5 mb-4">
        {name ? (
          <p className="text-sm mb-3">
            <span className="font-semibold">{name}</span> ·{" "}
            <a href="/api/profile/resume" className="text-accent-light hover:underline">
              Download
            </a>
          </p>
        ) : (
          !note && <p className="text-sm text-muted mb-3">No résumé yet.</p>
        )}
        <label className="text-sm text-muted block">
          {name ? "Replace it" : "Add one"}: PDF or Word, under 5 MB
          <input
            type="file"
            accept=".pdf,.doc,.docx"
            onChange={(e) => upload(e.target.files?.[0])}
            className="block mt-2 text-sm"
          />
        </label>
        <p role="status" className="text-sm text-muted mt-2">{note}</p>
      </section>

      {name?.toLowerCase().endsWith(".pdf") && (
        <iframe
          key={version}
          src={`/api/profile/resume?view&v=${version}`}
          title="Your résumé"
          className="w-full h-[75vh] rounded-2xl border border-border bg-surface"
        />
      )}
    </div>
  );
}
