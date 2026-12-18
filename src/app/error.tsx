"use client";

import React from "react";
import { RefreshCw, AlertTriangle } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-canvas text-ink p-4">
      <div className="w-full max-w-sm rounded-2xl bg-surface border border-line p-6 text-center space-y-4 shadow-xl">
        <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
        <div className="space-y-1">
          <h2 className="font-bold text-base">Terjadi Gangguan Sementara</h2>
          <p className="text-xs text-muted break-words">
            {error?.message || "Halaman mengalami kendala saat memproses aksi."}
          </p>
        </div>
        <div className="flex gap-2 justify-center">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-brand-fg text-xs font-bold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Coba Lagi</span>
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-xl bg-elevated border border-line text-xs font-semibold"
          >
            Muat Ulang
          </button>
        </div>
      </div>
    </div>
  );
}
