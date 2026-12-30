"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";

const STEPS = [
  ["Collect", "Reads the public job feeds of a chosen list of companies."],
  ["Narrow", "Keeps roles in or near London and marks senior product ones."],
  ["Review", "Search the list, open the original advert and save what interests you."],
];

export default function LandingPage() {
  const [mode, setMode] = useState<"login" | "register" | null>(null);

  return (
    <main className="max-w-3xl mx-auto w-full px-6 py-16">
      <header className="flex items-center justify-between mb-20">
        <span className="font-semibold">Job Agent</span>
        <button onClick={() => setMode("login")} className="text-sm text-muted hover:text-foreground">
          Sign in
        </button>
      </header>

      <h1 className="text-4xl font-semibold leading-tight mb-5">
        London roles, straight from the companies that posted them
      </h1>
      <p className="text-lg text-muted mb-8">
        A small, personal job finder. It gathers openings from company job feeds so you can
        look through them in one list.
      </p>
      <button
        onClick={() => setMode("register")}
        className="bg-accent text-white px-6 py-3 rounded-xl font-semibold hover:opacity-90"
      >
        Create an account
      </button>

      <ol className="grid gap-4 md:grid-cols-3 mt-16">
        {STEPS.map(([name, text], i) => (
          <li key={name} className="bg-surface border border-border rounded-2xl p-5">
            <p className="font-semibold mb-2">{i + 1}. {name}</p>
            <p className="text-sm text-muted">{text}</p>
          </li>
        ))}
      </ol>

      <p className="text-sm text-muted mt-10">
        The list is a snapshot and covers only the companies configured. Ranking by fit and
        email alerts are not built yet.
      </p>

      {mode && (
        <AuthModal
          mode={mode}
          onClose={() => setMode(null)}
          onToggleMode={() => setMode(mode === "login" ? "register" : "login")}
        />
      )}
    </main>
  );
}

function AuthModal({
  mode,
  onClose,
  onToggleMode,
}: {
  mode: "login" | "register";
  onClose: () => void;
  onToggleMode: () => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const body = mode === "login" ? { email, password } : { email, password, name };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Something went wrong");
        setLoading(false);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error");
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-surface-2 border border-border rounded-2xl p-8 w-full max-w-md relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-muted hover:text-foreground"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-2xl font-semibold mb-1">
          {mode === "login" ? "Welcome back" : "Create account"}
        </h2>
        <p className="text-sm text-muted mb-6">
          {mode === "login"
            ? "Sign in to your Job Agent account"
            : "Save the roles you like"}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div>
              <label className="block text-sm font-medium mb-1.5">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-surface border border-border rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-accent"
                placeholder="Your name"
              />
            </div>
          )}
          <div>
            <label className="block text-sm font-medium mb-1.5">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full bg-surface border border-border rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-accent"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1.5">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              className="w-full bg-surface border border-border rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-accent"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <div className="text-sm text-red bg-red/10 border border-red/20 rounded-lg px-4 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-accent text-white font-semibold py-3 rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {loading
              ? "Loading..."
              : mode === "login"
              ? "Sign in"
              : "Create account"}
          </button>
        </form>

        <p className="text-sm text-muted text-center mt-6">
          {mode === "login" ? (
            <>
              Don&apos;t have an account?{" "}
              <button
                onClick={onToggleMode}
                className="text-accent-light hover:underline"
              >
                Sign up
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button
                onClick={onToggleMode}
                className="text-accent-light hover:underline"
              >
                Sign in
              </button>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
