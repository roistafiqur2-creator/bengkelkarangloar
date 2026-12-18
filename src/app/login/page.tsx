"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock, Moon, Sun, User, LogIn } from "lucide-react";
import { useApp } from "@/components/AppContext";

export default function LoginPage() {
  const { user, authLoaded, setUser, theme, toggleTheme, showToast } = useApp();
  const router = useRouter();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (authLoaded && user) {
      router.replace(user.role === "kasir" ? "/kasir" : "/");
    }
  }, [authLoaded, user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!username.trim() || !password) {
      setErrorMsg("Masukkan username dan password.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Login gagal.");
      }

      setUser(data.user);
      showToast(`Selamat datang, ${data.user.fullname}!`, "success");
      router.replace(data.user.role === "kasir" ? "/kasir" : "/");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal terhubung ke server.";
      setErrorMsg(msg);
      showToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-canvas text-ink p-4 relative">
      <button
        type="button"
        onClick={toggleTheme}
        className="absolute top-4 right-4 p-2.5 rounded-xl bg-surface border border-line hover:bg-elevated"
        title="Ganti Tema Terang/Gelap"
      >
        {theme === "dark" ? (
          <Sun className="w-4 h-4" />
        ) : (
          <Moon className="w-4 h-4" />
        )}
      </button>

      <div className="w-full max-w-sm bg-surface border border-line rounded-3xl p-6 sm:p-7 shadow-xl space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <img
            src="/logo-bengkel.jpeg"
            alt="Logo Bengkel Karang Loar"
            className="w-20 h-20 rounded-2xl object-cover border-2 border-line shadow-md"
          />
          <div>
            <h1 className="text-lg font-extrabold tracking-tight">
              BENGKEL KARANG LOAR
            </h1>
            <p className="text-xs text-muted mt-0.5">
              Sistem Kasir & Manajemen Stok Sparepart
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-muted mb-1.5">
              Username
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-muted absolute left-3.5 top-3" />
              <input
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin atau kasir"
                className="w-full rounded-xl bg-canvas border border-line pl-10 pr-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-muted mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-muted absolute left-3.5 top-3" />
              <input
                type={showPass ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className="w-full rounded-xl bg-canvas border border-line pl-10 pr-10 py-2.5 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-3 top-2.5 p-0.5 text-muted hover:text-ink"
              >
                {showPass ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-brand text-brand-fg font-bold text-sm hover:opacity-90 disabled:opacity-50 shadow-sm"
          >
            <LogIn className="w-4 h-4" />
            <span>{submitting ? "Memeriksa Akun..." : "Masuk"}</span>
          </button>
        </form>

        <div className="rounded-xl bg-elevated/70 border border-line p-3 text-[11px] text-muted space-y-1">
          <div className="font-semibold text-ink">Akun Bawaan Awal:</div>
          <div>
            Admin: <span className="font-mono font-semibold">admin</span> /{" "}
            <span className="font-mono font-semibold">admin123</span>
          </div>
          <div>
            Kasir: <span className="font-mono font-semibold">kasir</span> /{" "}
            <span className="font-mono font-semibold">kasir123</span>
          </div>
          <div className="pt-0.5 opacity-80">
            Segera ubah password di menu Pengaturan setelah login pertama.
          </div>
        </div>
      </div>
    </div>
  );
}
