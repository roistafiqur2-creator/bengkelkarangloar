"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bluetooth,
  CheckCircle2,
  CloudUpload,
  Printer,
  Save,
  Shield,
  Store,
  UserPlus,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { getCached, invalidateCache, setCached } from "@/lib/client-cache";
import {
  connectBluetoothPrinter,
  getConnectedPrinterName,
  isWebBluetoothSupported,
  printTestThermal58mm,
} from "@/lib/thermal-printer";

interface UserRecord {
  id: number;
  username: string;
  fullname: string;
  role: "admin" | "kasir";
  isactive: boolean;
}

export default function PengaturanPage() {
  const { user, showToast } = useApp();
  const isAdmin = user?.role === "admin";

  const [tab, setTab] = useState<"shop" | "printer" | "gdrive" | "users">("shop");
  const [settings, setSettings] = useState({
    shopname: "BENGKEL KARANG LOAR",
    shopaddress: "",
    shopphone: "",
    receiptfooter: "",
    gdrivebridgeurl: "",
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [testingDrive, setTestingDrive] = useState(false);

  const [printerName, setPrinterName] = useState<string | null>(() =>
    getConnectedPrinterName()
  );
  const [btSupported, setBtSupported] = useState(false);
  const [testingPrint, setTestingPrint] = useState(false);

  const [usersList, setUsersList] = useState<UserRecord[]>(
    () => getCached<UserRecord[]>("users") || []
  );
  const [newUser, setNewUser] = useState({
    username: "",
    fullname: "",
    password: "",
    role: "kasir" as "admin" | "kasir",
  });
  const [creatingUser, setCreatingUser] = useState(false);
  const [resetPassMap, setResetPassMap] = useState<Record<number, string>>({});

  useEffect(() => {
    setBtSupported(isWebBluetoothSupported());
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (json.settings) {
        setSettings((prev) => ({ ...prev, ...json.settings }));
      }
    } catch {
      // ignore
    }
  }, []);

  const loadUsers = useCallback(async (force = false) => {
    if (!force) {
      const cached = getCached<UserRecord[]>("users");
      if (cached) {
        setUsersList(cached);
        return;
      }
    }
    try {
      const res = await fetch("/api/users", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      setCached("users", json.users || []);
      setUsersList(json.users || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    loadSettings();
    loadUsers();
  }, [isAdmin, loadSettings, loadUsers]);

  if (!isAdmin) {
    return (
      <AppShell>
        <div className="rounded-2xl bg-surface border border-line p-8 text-center space-y-2">
          <Shield className="w-8 h-8 text-amber-600 mx-auto" />
          <h2 className="font-bold text-base">Halaman Khusus Admin</h2>
          <p className="text-xs sm:text-sm text-muted">
            Akun Kasir tidak memiliki izin mengakses Pengaturan sistem.
          </p>
        </div>
      </AppShell>
    );
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menyimpan pengaturan.");
      showToast("Pengaturan berhasil disimpan.", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menyimpan.",
        "error"
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestDrive = async () => {
    setTestingDrive(true);
    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ping",
          bridgeUrl: settings.gdrivebridgeurl,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Koneksi Google Drive gagal.");
      showToast(json.message || "Google Drive terhubung!", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Tes Google Drive gagal.",
        "error"
      );
    } finally {
      setTestingDrive(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingUser(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newUser),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal membuat akun.");
      invalidateCache(["users"]);
      setNewUser({ username: "", fullname: "", password: "", role: "kasir" });
      showToast(`Akun "${json.user.username}" berhasil dibuat.`, "success");
      loadUsers(true);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal membuat akun.",
        "error"
      );
    } finally {
      setCreatingUser(false);
    }
  };

  const handleToggleActive = async (u: UserRecord) => {
    try {
      const res = await fetch("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: u.id, isactive: !u.isactive }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal mengubah status.");
      invalidateCache(["users"]);
      showToast("Status akun diperbarui.", "success");
      loadUsers(true);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal mengubah status.",
        "error"
      );
    }
  };

  const handleResetPassword = async (id: number) => {
    const pw = resetPassMap[id] || "";
    if (pw.length < 4) {
      showToast("Password baru minimal 4 karakter.", "error");
      return;
    }
    try {
      const res = await fetch("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, password: pw }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal mengganti password.");
      setResetPassMap((p) => ({ ...p, [id]: "" }));
      showToast("Password berhasil diperbarui!", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal reset password.",
        "error"
      );
    }
  };

  return (
    <AppShell>
      <div className="space-y-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
            Pengaturan Sistem
          </h1>
          <p className="text-xs sm:text-sm text-muted">
            Atur identitas struk, printer 58mm Bluetooth, Google Drive, dan akun Kasir/Admin.
          </p>
        </div>

        {/* Tab Menu */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: "shop", label: "Profil & Struk", icon: Store },
            { id: "printer", label: "Printer 58mm", icon: Printer },
            { id: "gdrive", label: "Google Drive", icon: CloudUpload },
            { id: "users", label: "Akun & Kasir", icon: Users },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border ${
                  tab === t.id
                    ? "bg-brand text-brand-fg border-brand"
                    : "bg-surface border-line hover:bg-elevated"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: Profil & Struk */}
        {tab === "shop" && (
          <form
            onSubmit={handleSaveSettings}
            className="rounded-2xl bg-surface border border-line p-4 sm:p-5 space-y-4 max-w-2xl shadow-sm"
          >
            <div>
              <label className="block text-xs font-semibold text-muted mb-1">
                Nama Bengkel (Header Struk)
              </label>
              <input
                type="text"
                value={settings.shopname}
                onChange={(e) =>
                  setSettings((p) => ({ ...p, shopname: e.target.value }))
                }
                className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted mb-1">
                Alamat Bengkel
              </label>
              <input
                type="text"
                value={settings.shopaddress}
                onChange={(e) =>
                  setSettings((p) => ({ ...p, shopaddress: e.target.value }))
                }
                placeholder="Jl. Raya Karang Loar No. ..."
                className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted mb-1">
                Nomor HP / WhatsApp Bengkel
              </label>
              <input
                type="text"
                value={settings.shopphone}
                onChange={(e) =>
                  setSettings((p) => ({ ...p, shopphone: e.target.value }))
                }
                placeholder="08xxxxxxxxxx"
                className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted mb-1">
                Catatan Bawah Struk (Footer)
              </label>
              <input
                type="text"
                value={settings.receiptfooter}
                onChange={(e) =>
                  setSettings((p) => ({ ...p, receiptfooter: e.target.value }))
                }
                placeholder="Terima kasih atas kunjungan Anda!"
                className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand text-brand-fg text-sm font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? "Menyimpan..." : "Simpan Pengaturan"}</span>
            </button>
          </form>
        )}

        {/* Tab 2: Printer Thermal 58mm */}
        {tab === "printer" && (
          <div className="rounded-2xl bg-surface border border-line p-4 sm:p-5 space-y-4 max-w-2xl shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-bold text-base">
                  Printer Thermal 58mm Bluetooth
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Mendukung cetak langsung via Google Chrome (Android & Laptop/PC).
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                  btSupported
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                }`}
              >
                {btSupported ? "Chrome Bluetooth Siap" : "Gunakan Mode PDF/Print"}
              </span>
            </div>

            {printerName && (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4" />
                <span>Printer aktif saat ini: {printerName}</span>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    const name = await connectBluetoothPrinter();
                    setPrinterName(name);
                    showToast(`Berhasil terhubung ke ${name}`, "success");
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : "Gagal menghubungkan.",
                      "error"
                    );
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-brand-fg text-xs sm:text-sm font-semibold hover:opacity-90"
              >
                <Bluetooth className="w-4 h-4" />
                <span>Pilih & Hubungkan Printer</span>
              </button>

              <button
                type="button"
                disabled={testingPrint}
                onClick={async () => {
                  setTestingPrint(true);
                  try {
                    const name = await printTestThermal58mm();
                    setPrinterName(name);
                    showToast("Tes cetak 58mm terkirim!", "success");
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : "Tes cetak gagal.",
                      "error"
                    );
                  } finally {
                    setTestingPrint(false);
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-elevated border border-line text-xs sm:text-sm font-semibold hover:opacity-85 disabled:opacity-50"
              >
                <Printer className="w-4 h-4" />
                <span>{testingPrint ? "Mencetak..." : "Tes Cetak Struk 58mm"}</span>
              </button>
            </div>

            <div className="rounded-xl bg-canvas border border-line p-3 text-xs text-muted space-y-1">
              <div className="font-bold text-ink">Panduan Singkat:</div>
              <p>1. Nyalakan printer thermal 58mm & aktifkan Bluetooth HP/Laptop.</p>
              <p>2. Pasangkan (Pair) dulu di Pengaturan Bluetooth perangkat jika belum pernah.</p>
              <p>3. Klik tombol &ldquo;Pilih & Hubungkan Printer&rdquo; di atas, lalu pilih nama printer Anda.</p>
              <p>4. Jika memakai iPhone/Safari atau printer kabel USB, gunakan tombol &ldquo;Cetak / PDF 58mm&rdquo; pada struk.</p>
            </div>
          </div>
        )}

        {/* Tab 3: Integrasi Google Drive */}
        {tab === "gdrive" && (
          <form
            onSubmit={handleSaveSettings}
            className="rounded-2xl bg-surface border border-line p-4 sm:p-5 space-y-4 max-w-2xl shadow-sm"
          >
            <div>
              <h2 className="font-bold text-base">
                Penyimpanan Foto Otomatis ke Google Drive
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Semua foto barang dikompresi ringan lalu dikirim otomatis ke Google Drive agar database Neon tidak cepat penuh.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted mb-1">
                URL Web App Google Apps Script (`.../exec`)
              </label>
              <input
                type="url"
                value={settings.gdrivebridgeurl}
                onChange={(e) =>
                  setSettings((p) => ({
                    ...p,
                    gdrivebridgeurl: e.target.value,
                  }))
                }
                placeholder="https://script.google.com/macros/s/xxxxx/exec"
                className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-xs sm:text-sm font-mono"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand text-brand-fg text-xs sm:text-sm font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{savingSettings ? "Menyimpan..." : "Simpan URL"}</span>
              </button>
              <button
                type="button"
                disabled={testingDrive}
                onClick={handleTestDrive}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-accent text-white text-xs sm:text-sm font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <CloudUpload className="w-4 h-4" />
                <span>{testingDrive ? "Menguji..." : "Tes Koneksi Google Drive"}</span>
              </button>
            </div>

            <div className="rounded-xl bg-canvas border border-line p-3.5 text-xs text-muted space-y-1.5">
              <div className="font-bold text-ink">
                Cara Pasang Jembatan Google Drive (Sekali Saja):
              </div>
              <p>1. Buka <strong>script.google.com</strong> lalu buat proyek baru.</p>
              <p>2. Salin seluruh kode dari file <span className="font-mono text-ink">gdrive-bridge.gs</span> di folder proyek Anda dan tempel ke sana.</p>
              <p>3. Klik <strong>Deploy &rarr; New deployment &rarr; Web app</strong>, atur <em>Execute as: Me</em> dan <em>Who has access: Anyone</em>.</p>
              <p>4. Salin URL Web App yang muncul lalu tempel ke kolom di atas, klik <strong>Simpan URL</strong>, lalu klik <strong>Tes Koneksi</strong>.</p>
            </div>
          </form>
        )}

        {/* Tab 4: Akun & Kasir */}
        {tab === "users" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <form
              onSubmit={handleCreateUser}
              className="lg:col-span-5 rounded-2xl bg-surface border border-line p-4 space-y-3 shadow-sm"
            >
              <div className="flex items-center gap-2 font-bold text-sm">
                <UserPlus className="w-4 h-4 text-accent" />
                <span>Tambah Akun Admin / Kasir</span>
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted mb-1">
                  Username *
                </label>
                <input
                  type="text"
                  required
                  value={newUser.username}
                  onChange={(e) =>
                    setNewUser((p) => ({ ...p, username: e.target.value }))
                  }
                  placeholder="contoh: kasir2"
                  className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted mb-1">
                  Nama Lengkap *
                </label>
                <input
                  type="text"
                  required
                  value={newUser.fullname}
                  onChange={(e) =>
                    setNewUser((p) => ({ ...p, fullname: e.target.value }))
                  }
                  placeholder="contoh: Budi Santoso"
                  className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1">
                    Password *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={newUser.password}
                    onChange={(e) =>
                      setNewUser((p) => ({ ...p, password: e.target.value }))
                    }
                    placeholder="Min 4 huruf"
                    className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1">
                    Peran
                  </label>
                  <select
                    value={newUser.role}
                    onChange={(e) =>
                      setNewUser((p) => ({
                        ...p,
                        role: e.target.value as "admin" | "kasir",
                      }))
                    }
                    className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm"
                  >
                    <option value="kasir">Kasir</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={creatingUser}
                className="w-full py-2.5 rounded-xl bg-brand text-brand-fg text-xs sm:text-sm font-semibold hover:opacity-90 disabled:opacity-50"
              >
                {creatingUser ? "Menyimpan..." : "Buat Akun Baru"}
              </button>
            </form>

            <div className="lg:col-span-7 rounded-2xl bg-surface border border-line overflow-hidden shadow-sm">
              <div className="px-4 py-3 border-b border-line font-bold text-sm">
                Daftar Akun Terdaftar
              </div>
              <div className="divide-y divide-line">
                {usersList.map((u) => (
                  <div
                    key={u.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm">{u.fullname}</span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                            u.role === "admin"
                              ? "bg-brand text-brand-fg"
                              : "bg-elevated border border-line"
                          }`}
                        >
                          {u.role}
                        </span>
                        {!u.isactive && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-300">
                            Nonaktif
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted font-mono">
                        @{u.username}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="password"
                        value={resetPassMap[u.id] || ""}
                        onChange={(e) =>
                          setResetPassMap((p) => ({
                            ...p,
                            [u.id]: e.target.value,
                          }))
                        }
                        placeholder="Password baru"
                        className="w-28 rounded-lg bg-canvas border border-line px-2 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleResetPassword(u.id)}
                        className="px-2.5 py-1 rounded-lg bg-elevated border border-line text-xs font-semibold hover:opacity-85"
                      >
                        Ubah PW
                      </button>
                      {u.id !== user?.id && (
                        <button
                          type="button"
                          onClick={() => handleToggleActive(u)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                            u.isactive
                              ? "bg-rose-500/10 text-rose-600 dark:text-rose-300"
                              : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          }`}
                        >
                          {u.isactive ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
