"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, Mail } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const j = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(j?.error || "Login gagal. Silakan coba lagi.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Tidak dapat menghubungi server. Silakan coba lagi.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo-cakra-gkn.png"
          alt="PT Cakra Guna Karya Nusa"
          className="mx-auto mb-4 size-20 rounded-2xl object-cover shadow"
        />
        <h1 className="text-center text-lg font-bold">CakraInbox</h1>
        <p className="mt-1 text-center text-sm text-slate-500">
          Login Super Admin untuk mengelola inbox prospek PT Cakra Guna Karya Nusa.
        </p>

        {error && (
          <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-center text-sm text-rose-600">{error}</p>
        )}

        <label className="mt-6 block text-xs font-semibold uppercase tracking-wide text-slate-500" htmlFor="login-email">
          Email
        </label>
        <div className="relative mt-1.5">
          <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input
            id="login-email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@cakra.local"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm outline-none focus:border-brand-400 focus:bg-white"
          />
        </div>

        <label className="mt-4 block text-xs font-semibold uppercase tracking-wide text-slate-500" htmlFor="login-password">
          Password
        </label>
        <div className="relative mt-1.5">
          <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password lokal Anda"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm outline-none focus:border-brand-400 focus:bg-white"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="mt-6 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 font-semibold text-white shadow transition hover:bg-brand-700 disabled:opacity-60"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : null}
          {busy ? "Memeriksa…" : "Masuk"}
        </button>
        <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-400">
          Akses khusus Super Admin lokal. Sesi tersimpan aman di server dan berakhir dalam 8 jam.
        </p>
      </form>
    </main>
  );
}
