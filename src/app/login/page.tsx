"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock, Moon, Sun, User, LogIn, X, ShieldCheck } from "lucide-react";
import { useApp, UserRole } from "@/components/AppContext";

interface SavedDeviceAccount {
  id: number;
  username: string;
  fullname: string;
  role: UserRole;
  deviceToken: string;
}

const SAVED_ACCOUNTS_KEY = "kl_saved_accounts";

function loadSavedAccounts(): SavedDeviceAccount[] {
  try {
    const raw = localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveDeviceAccount(acc: SavedDeviceAccount) {
  try {
    const list = loadSavedAccounts().filter((x) => x.id !== acc.id);
    const updated = [acc, ...list].slice(0, 4);
    localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage errors
  }
}

export default function LoginPage() {
  const { user, authLoaded, setUser, theme, toggleTheme, showToast } = useApp();
  const router = useRouter();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [rememberDevice, setRememberDevice] = useState(true);
  const [savedAccounts, setSavedAccounts] = useState<SavedDeviceAccount[]>([]);
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [quickLoadingId, setQuickLoadingId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setSavedAccounts(loadSavedAccounts());
  }, []);

  useEffect(() => {
    if (authLoaded && user) {
      router.replace(user.role === "kasir" ? "/kasir" : "/");
    }
  }, [authLoaded, user, router]);

  const handleQuickLogin = async (acc: SavedDeviceAccount) => {
    setErrorMsg("");
    setQuickLoadingId(acc.id);
    try {
      const res = await fetch("/api/auth/quick-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceToken: acc.deviceToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        const next = savedAccounts.filter((x) => x.id !== acc.id);
        setSavedAccounts(next);
        try {
          localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        throw new Error(data.error || "Sesi cepat kedaluwarsa, silakan login manual.");
      }

      if (data.deviceToken) {
        saveDeviceAccount({
          ...data.user,
          deviceToken: data.deviceToken,
        });
      }

      setUser(data.user);
      showToast(`Selamat datang, ${data.user.fullname}!`, "success");
      router.replace(data.user.role === "kasir" ? "/kasir" : "/");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal login cepat.";
      setErrorMsg(msg);
      showToast(msg, "error");
    } finally {
      setQuickLoadingId(null);
    }
  };

  const removeSavedAccount = (id: number) => {
    const next = savedAccounts.filter((x) => x.id !== id);
    setSavedAccounts(next);
    try {
      localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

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
          rememberDevice,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Login gagal.");
      }

      if (rememberDevice && data.deviceToken) {
        saveDeviceAccount({
          ...data.user,
          deviceToken: data.deviceToken,
        });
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

      <div className="w-full max-w-sm bg-surface border border-line rounded-3xl p-6 sm:p-7 shadow-xl space-y-5">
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

        {/* Login Cepat 1-Klik untuk Akun yang Sudah Tersimpan di Perangkat Ini */}
        {savedAccounts.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
              <ShieldCheck className="w-3.5 h-3.5 text-accent" />
              <span>Login Cepat Perangkat Ini</span>
            </div>
            <div className="space-y-2">
              {savedAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex items-center gap-1.5 rounded-xl bg-canvas border border-line p-1.5"
                >
                  <button
                    type="button"
                    disabled={quickLoadingId !== null}
                    onClick={() => handleQuickLogin(acc)}
                    className="flex-1 flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-elevated text-left disabled:opacity-50"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">
                        {quickLoadingId === acc.id
                          ? "Sedang masuk..."
                          : acc.fullname}
                      </div>
                      <div className="text-[11px] text-muted font-mono">
                        @{acc.username}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-brand text-brand-fg shrink-0">
                      {acc.role}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSavedAccount(acc.id)}
                    title="Hapus akun tersimpan dari perangkat ini"
                    className="p-1.5 rounded-lg text-muted hover:text-rose-600 hover:bg-rose-500/10"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-line" />
              <span className="flex-shrink mx-2 text-[11px] text-muted">
                atau masuk akun lain
              </span>
              <div className="flex-grow border-t border-line" />
            </div>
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
                placeholder="Masukkan username"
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

          <label className="flex items-center gap-2 text-xs text-muted cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberDevice}
              onChange={(e) => setRememberDevice(e.target.checked)}
              className="rounded border-line"
            />
            <span>Ingat akun di perangkat ini (login 1-klik)</span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-brand text-brand-fg font-bold text-sm hover:opacity-90 disabled:opacity-50 shadow-sm"
          >
            <LogIn className="w-4 h-4" />
            <span>{submitting ? "Memeriksa Akun..." : "Masuk"}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
