"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { invalidateCache } from "@/lib/client-cache";

export type UserRole = "admin" | "kasir";

export interface ClientUser {
  id: number;
  username: string;
  fullname: string;
  role: UserRole;
}

export type ThemeMode = "light" | "dark";

interface ToastItem {
  id: number;
  message: string;
  type: "success" | "error" | "info";
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface AppContextValue {
  user: ClientUser | null;
  authLoaded: boolean;
  setUser: (u: ClientUser | null) => void;
  refreshUser: () => Promise<ClientUser | null>;
  theme: ThemeMode;
  toggleTheme: () => void;
  showToast: (message: string, type?: "success" | "error" | "info") => void;
  canInstallPwa: boolean;
  triggerInstallPwa: () => Promise<void>;
  forceSyncAll: () => void;
  lastSyncedAt: number;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number>(Date.now());
  const syncVersionRef = useRef<string>("");
  const toastCounterRef = useRef<number>(1);

  const showToast = useCallback(
    (message: string, type: "success" | "error" | "info" = "info") => {
      const id = toastCounterRef.current++;
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const refreshUser = useCallback(async (): Promise<ClientUser | null> => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) {
        setUser(null);
        return null;
      }
      const data = await res.json();
      setUser(data.user || null);
      return data.user || null;
    } catch {
      setUser(null);
      return null;
    } finally {
      setAuthLoaded(true);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  // Tema awal & sinkronisasi kelas `dark`
  useEffect(() => {
    const isDark = document.documentElement.classList.contains("dark");
    setTheme(isDark ? "dark" : "light");
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === "dark" ? "light" : "dark";
      if (next === "dark") {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
      try {
        localStorage.setItem("kl_theme", next);
      } catch {
        // ignore storage error
      }
      return next;
    });
  }, []);

  // PWA Service Worker & Install Prompt
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  const triggerInstallPwa = useCallback(async () => {
    if (!installPrompt) {
      showToast(
        "Buka menu titik tiga Chrome lalu pilih 'Tambahkan ke layar utama / Install app'.",
        "info"
      );
      return;
    }
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstallPrompt(null);
      showToast("Aplikasi berhasil ditambahkan ke layar utama!", "success");
    }
  }, [installPrompt, showToast]);

  const forceSyncAll = useCallback(() => {
    invalidateCache();
    setLastSyncedAt(Date.now());
  }, []);

  // Smart Real-Time Sync antar perangkat (HP & Komputer) setiap 8 detik saat tab aktif
  useEffect(() => {
    if (!user) return;
    let active = true;

    const checkSync = async () => {
      if (!active || document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/sync", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        const ver = String(data.version || "");
        if (ver && syncVersionRef.current && syncVersionRef.current !== ver) {
          syncVersionRef.current = ver;
          invalidateCache();
          setLastSyncedAt(Date.now());
        } else if (ver && !syncVersionRef.current) {
          syncVersionRef.current = ver;
        }
      } catch {
        // silent network hiccup
      }
    };

    checkSync();
    const timer = setInterval(checkSync, 8000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [user]);

  return (
    <AppContext.Provider
      value={{
        user,
        authLoaded,
        setUser,
        refreshUser,
        theme,
        toggleTheme,
        showToast,
        canInstallPwa: Boolean(installPrompt),
        triggerInstallPwa,
        forceSyncAll,
        lastSyncedAt,
      }}
    >
      {children}

      {/* Custom Toast Container (Anti-Browser Alert) */}
      <div
        aria-live="polite"
        className="fixed top-4 right-4 z-[100] flex flex-col gap-2 max-w-[90vw] sm:max-w-sm pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-xl px-4 py-3 text-sm font-medium shadow-lg border backdrop-blur-sm ${
              t.type === "success"
                ? "bg-emerald-800/95 text-emerald-50 border-emerald-600/60"
                : t.type === "error"
                ? "bg-rose-800/95 text-rose-50 border-rose-600/60"
                : "bg-surface text-ink border-line"
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
