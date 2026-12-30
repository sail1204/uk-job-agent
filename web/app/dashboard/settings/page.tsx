"use client";

import { useState, useEffect } from "react";
import { Save, Loader2, CheckCircle } from "lucide-react";

interface Preferences {
  roleTitle: string | null;
  location: string | null;
  remotePreference: string | null;
  minSalary: number | null;
  maxSalary: number | null;
  currency: string | null;
  experienceLevel: string | null;
  industries: string | null;
  jobTypes: string | null;
}

export default function SettingsPage() {
  const [preferences, setPreferences] = useState<Partial<Preferences>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetchPreferences();
  }, []);

  async function fetchPreferences() {
    try {
      const res = await fetch("/api/preferences");
      const data = await res.json();
      if (data.preferences) {
        setPreferences(data.preferences);
      }
    } catch (error) {
      console.error("Failed to fetch preferences:", error);
    } finally {
      setLoading(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);

    try {
      const res = await fetch("/api/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(preferences),
      });
      if (res.ok) {
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
      }
    } catch (error) {
      console.error("Save error:", error);
    } finally {
      setSaving(false);
    }
  }

  function updateField(field: keyof Preferences, value: string) {
    setPreferences((prev) => ({ ...prev, [field]: value }));
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-muted" />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-semibold mb-2">Settings</h1>
        <p className="text-muted">Manage your job search preferences.</p>
      </div>

      <form onSubmit={handleSave} className="max-w-2xl space-y-6">
        <div className="bg-surface border border-border rounded-2xl p-6">
          <h2 className="font-semibold mb-6">Job Preferences</h2>
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-2">
                Target Role
              </label>
              <input
                type="text"
                value={preferences.roleTitle || ""}
                onChange={(e) => updateField("roleTitle", e.target.value)}
                placeholder="e.g. Software Engineer"
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">
                Location
              </label>
              <input
                type="text"
                value={preferences.location || ""}
                onChange={(e) => updateField("location", e.target.value)}
                placeholder="e.g. San Francisco, Remote"
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">
                Work Type
              </label>
              <select
                value={preferences.remotePreference || ""}
                onChange={(e) => updateField("remotePreference", e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-accent"
              >
                <option value="">Any</option>
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
                <option value="onsite">On-site</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">
                Experience Level
              </label>
              <select
                value={preferences.experienceLevel || ""}
                onChange={(e) => updateField("experienceLevel", e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-accent"
              >
                <option value="">Any</option>
                <option value="entry">Entry Level</option>
                <option value="mid">Mid Level</option>
                <option value="senior">Senior</option>
                <option value="lead">Lead / Principal</option>
                <option value="executive">Executive</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">
                Min Salary (USD)
              </label>
              <input
                type="number"
                value={preferences.minSalary || ""}
                onChange={(e) => updateField("minSalary", e.target.value)}
                placeholder="e.g. 100000"
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">
                Max Salary (USD)
              </label>
              <input
                type="number"
                value={preferences.maxSalary || ""}
                onChange={(e) => updateField("maxSalary", e.target.value)}
                placeholder="e.g. 200000"
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">
                Industries
              </label>
              <input
                type="text"
                value={preferences.industries || ""}
                onChange={(e) => updateField("industries", e.target.value)}
                placeholder="e.g. Fintech, SaaS, AI"
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">
                Job Types
              </label>
              <input
                type="text"
                value={preferences.jobTypes || ""}
                onChange={(e) => updateField("jobTypes", e.target.value)}
                placeholder="e.g. Full-time, Contract"
                className="w-full bg-background border border-border rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-accent"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="submit"
            disabled={saving}
            className="bg-accent text-white px-6 py-3 rounded-xl font-semibold hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center gap-2"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                Save Preferences
              </>
            )}
          </button>
          {saved && (
            <span className="flex items-center gap-1.5 text-sm text-green">
              <CheckCircle className="w-4 h-4" />
              Saved successfully
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
