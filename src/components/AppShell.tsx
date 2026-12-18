"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  History,
  Settings,
  Sun,
  Moon,
  RefreshCw,
  LogOut,
  MoreHorizontal,
  Download,
  X,
  PackagePlus,
} from "lucide-react";
import { useApp } from "./AppContext";
import { invalidateCache } from "@/lib/client-cache";

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    user,
    authLoaded,
    setUser,
    theme,
    toggleTheme,
    canInstallPwa,
    triggerInstallPwa,
    forceSyncAll,
    showToast,
  } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (authLoaded && !user) {
      router.replace("/login");
    }
  }, [authLoaded, user, router]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  if (!authLoaded || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas text-ink">
        <div className="flex flex-col items-center gap-3">
          <img
            src="/logo-bengkel.jpeg"
            alt="Bengkel Karang Loar"
            className="w-16 h-16 rounded-2xl object-cover border border-line shadow-sm"
          />
          <p className="text-sm text-muted font-medium">
            Memuat Bengkel Karang Loar...
          </p>
        </div>
      </div>
    );
  }

  const isAdmin = user.role === "admin";

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    invalidateCache();
    setUser(null);
    router.replace("/login");
  };

  const handleRefresh = () => {
    setRefreshing(true);
    forceSyncAll();
    showToast("Data disinkronkan dari server Neon.", "success");
    setTimeout(() => setRefreshing(false), 500);
  };

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard, show: true },
    { href: "/kasir", label: "Kasir", icon: ShoppingCart, show: true },
    { href: "/barang", label: "Data Barang", icon: Package, show: true },
    { href: "/riwayat", label: "Riwayat", icon: History, show: true },
    {
      href: "/barang?action=stockin",
      label: "Barang Datang",
      icon: PackagePlus,
      show: isAdmin,
    },
    { href: "/pengaturan", label: "Pengaturan", icon: Settings, show: isAdmin },
  ].filter((item) => item.show);

  const mobilePrimary = navItems.slice(0, 4);

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-canvas text-ink">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-surface border-r border-line z-30">
        <div className="p-4 border-b border-line flex items-center gap-3">
          <img
            src="/logo-bengkel.jpeg"
            alt="Logo Bengkel Karang Loar"
            className="w-11 h-11 rounded-xl object-cover border border-line shrink-0"
          />
          <div className="min-w-0">
            <h1 className="text-sm font-bold tracking-tight truncate">
              BENGKEL KARANG LOAR
            </h1>
            <p className="text-xs text-muted truncate">
              {user.fullname} ({isAdmin ? "Admin" : "Kasir"})
            </p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href.split("?")[0] &&
                  !item.href.includes("?");
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                  active
                    ? "bg-brand text-brand-fg shadow-sm"
                    : "text-ink hover:bg-elevated"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-line space-y-2">
          {canInstallPwa && (
            <button
              type="button"
              onClick={triggerInstallPwa}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold bg-accent text-white hover:opacity-90"
            >
              <Download className="w-4 h-4" />
              <span>Install Aplikasi</span>
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-elevated hover:opacity-85 border border-line"
              title="Ganti Tema"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span>Terang</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span>Gelap</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleRefresh}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-elevated hover:opacity-85 border border-line"
              title="Refresh Data Real-time"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              <span>Sync</span>
            </button>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 border border-line"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-30 bg-surface/95 backdrop-blur border-b border-line px-3 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/logo-bengkel.jpeg"
            alt="Logo"
            className="w-9 h-9 rounded-lg object-cover border border-line shrink-0"
          />
          <div className="min-w-0">
            <div className="text-xs font-bold tracking-tight truncate">
              BENGKEL KARANG LOAR
            </div>
            <div className="text-[11px] text-muted truncate">
              {user.fullname} · {isAdmin ? "Admin" : "Kasir"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {canInstallPwa && (
            <button
              type="button"
              onClick={triggerInstallPwa}
              className="p-2 rounded-lg bg-accent text-white"
              title="Install ke HP"
            >
              <Download className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={handleRefresh}
            className="p-2 rounded-lg bg-elevated border border-line"
            title="Sync Data"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
            />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg bg-elevated border border-line"
            title="Ganti Tema"
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-64 pb-20 md:pb-6">
        <div className="max-w-7xl mx-auto p-3 sm:p-5 lg:p-6">{children}</div>
      </main>

      {/* Mobile Bottom Navigation + Overflow "Lainnya" */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface/95 backdrop-blur border-t border-line grid grid-cols-5 h-16">
        {mobilePrimary.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href.split("?")[0];
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                active ? "text-brand font-bold" : "text-muted"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-[64px]">{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted"
        >
          <MoreHorizontal className="w-5 h-5" />
          <span>Lainnya</span>
        </button>
      </nav>

      {/* Mobile Overflow Drawer */}
      {drawerOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-[2px]">
          <div className="w-full bg-surface border-t border-line rounded-t-2xl p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-line">
              <div className="font-bold text-sm">Menu Lainnya</div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg bg-elevated"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {isAdmin && (
                <>
                  <Link
                    href="/barang?action=stockin"
                    className="flex items-center gap-2.5 p-3 rounded-xl bg-elevated border border-line text-sm font-medium"
                  >
                    <PackagePlus className="w-4 h-4 text-accent" />
                    <span>Barang Datang</span>
                  </Link>
                  <Link
                    href="/pengaturan"
                    className="flex items-center gap-2.5 p-3 rounded-xl bg-elevated border border-line text-sm font-medium"
                  >
                    <Settings className="w-4 h-4 text-brand" />
                    <span>Pengaturan</span>
                  </Link>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  triggerInstallPwa();
                  setDrawerOpen(false);
                }}
                className="flex items-center gap-2.5 p-3 rounded-xl bg-elevated border border-line text-sm font-medium"
              >
                <Download className="w-4 h-4 text-accent" />
                <span>Install ke HP</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-2.5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-sm font-semibold"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
