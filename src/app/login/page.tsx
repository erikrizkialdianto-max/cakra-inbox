"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ShieldCheck } from "lucide-react";

function LoginInner() {
  const params = useSearchParams();
  const error = params.get("error");
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-xl">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-800 font-black text-white shadow">
          C
        </div>
        <h1 className="text-center text-lg font-bold">CakraInbox</h1>
        <p className="mt-1 text-center text-sm text-slate-500">
          Login Super Admin untuk mengelola inbox prospek PT Cakra Guna Karya Nusa.
        </p>
        {error && (
          <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-center text-sm text-rose-600">{error}</p>
        )}
        <a
          href="/auth/google"
          className="mt-6 flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-600 font-semibold text-white shadow transition hover:bg-brand-700"
        >
          <ShieldCheck className="size-4" /> Masuk dengan Google
        </a>
        <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-400">
          Hanya email Super Admin yang terdaftar yang dapat masuk. Sesi tersimpan aman di server.
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-slate-50" />}>
      <LoginInner />
    </Suspense>
  );
}
