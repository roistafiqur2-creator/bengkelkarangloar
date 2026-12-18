"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Boxes,
  PackagePlus,
  Plus,
  Receipt,
  ShoppingCart,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { ProductFormModal } from "@/components/ProductFormModal";
import { StockInModal, StockInTarget } from "@/components/StockInModal";
import { ReceiptModal } from "@/components/ReceiptModal";
import {
  getCached,
  setCached,
  subscribeCacheInvalidation,
} from "@/lib/client-cache";
import { formatDateID, formatNumber, formatRupiah } from "@/lib/format";
import { ReceiptPrintPayload } from "@/lib/thermal-printer";

interface DashboardData {
  metrics: {
    todaySales: number;
    todayTxCount: number;
    todayProfit?: number;
    totalProducts: number;
    totalStockQty: number;
    lowStockCount: number;
  };
  lowStockItems: Array<{
    id: number;
    barcode: string;
    name: string;
    category: string;
    unit: string;
    stock: number;
    minstock: number;
    sellprice: number;
    buyprice?: number;
    photourl: string;
  }>;
  recentTransactions: Array<{
    id: number;
    invoiceno: string;
    totalamount: number;
    paymentmethod: string;
    cashiername: string;
    createdat: string;
  }>;
}

export default function DashboardPage() {
  const { user, showToast, lastSyncedAt } = useApp();
  const isAdmin = user?.role === "admin";

  const [data, setData] = useState<DashboardData | null>(() =>
    getCached<DashboardData>("dashboard")
  );
  const [loading, setLoading] = useState(() => !getCached("dashboard"));
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [stockInOpen, setStockInOpen] = useState(false);
  const [stockInTarget, setStockInTarget] = useState<StockInTarget | null>(null);
  const [receiptModal, setReceiptModal] = useState<ReceiptPrintPayload | null>(
    null
  );

  const loadDashboard = useCallback(async (force = false) => {
    if (!force) {
      const cached = getCached<DashboardData>("dashboard");
      if (cached) {
        setData(cached);
        setLoading(false);
        return;
      }
    }
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (!res.ok) return;
      const json: DashboardData = await res.json();
      setCached("dashboard", json);
      setData(json);
    } catch {
      // keep existing UI if offline hiccup
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    loadDashboard();
  }, [user, lastSyncedAt, loadDashboard]);

  useEffect(() => {
    return subscribeCacheInvalidation(() => {
      loadDashboard();
    });
  }, [loadDashboard]);

  const openReceiptById = async (txId: number) => {
    try {
      const res = await fetch(`/api/transactions/${txId}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal memuat struk.");
      setReceiptModal({
        ...json.transaction,
        items: json.items,
        shop: json.shop,
      });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal membuka struk.",
        "error"
      );
    }
  };

  const m = data?.metrics;

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header & Quick Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Dashboard Bengkel
            </h1>
            <p className="text-xs sm:text-sm text-muted">
              Pantau stok menipis, barang masuk, dan transaksi hari ini secara real-time.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/kasir"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand text-brand-fg text-xs sm:text-sm font-semibold hover:opacity-90 shadow-sm"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Buka Kasir</span>
            </Link>
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setStockInTarget(null);
                    setStockInOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-white text-xs sm:text-sm font-semibold hover:opacity-90 shadow-sm"
                >
                  <PackagePlus className="w-4 h-4" />
                  <span>Barang Datang</span>
                </button>
                <button
                  type="button"
                  onClick={() => setProductModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface border border-line text-xs sm:text-sm font-semibold hover:bg-elevated"
                >
                  <Plus className="w-4 h-4" />
                  <span>Barang Baru</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Metrics Grid 2-3 Kolom (Anti-Tumpuk Vertikal) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl bg-surface border border-line p-3.5 sm:p-4 shadow-sm hover:border-accent/60">
            <div className="flex items-center justify-between text-muted mb-2">
              <span className="text-[11px] sm:text-xs font-semibold">
                Penjualan Hari Ini
              </span>
              <Banknote className="w-4 h-4 text-accent" />
            </div>
            <div className="text-base sm:text-xl font-extrabold font-mono">
              {loading ? "..." : formatRupiah(m?.todaySales || 0)}
            </div>
            <div className="text-[11px] text-muted mt-1">
              {m?.todayTxCount || 0} nota hari ini
            </div>
          </div>

          {isAdmin ? (
            <div className="rounded-2xl bg-surface border border-line p-3.5 sm:p-4 shadow-sm hover:border-accent/60">
              <div className="flex items-center justify-between text-muted mb-2">
                <span className="text-[11px] sm:text-xs font-semibold">
                  Laba Kotor Hari Ini
                </span>
                <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="text-base sm:text-xl font-extrabold font-mono text-emerald-700 dark:text-emerald-400">
                {loading ? "..." : formatRupiah(m?.todayProfit || 0)}
              </div>
              <div className="text-[11px] text-muted mt-1">
                Khusus tampilan Admin
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-surface border border-line p-3.5 sm:p-4 shadow-sm hover:border-accent/60">
              <div className="flex items-center justify-between text-muted mb-2">
                <span className="text-[11px] sm:text-xs font-semibold">
                  Transaksi Hari Ini
                </span>
                <Receipt className="w-4 h-4 text-accent" />
              </div>
              <div className="text-base sm:text-xl font-extrabold font-mono">
                {loading ? "..." : `${m?.todayTxCount || 0} Nota`}
              </div>
              <div className="text-[11px] text-muted mt-1">
                Tercatat real-time
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-surface border border-line p-3.5 sm:p-4 shadow-sm hover:border-accent/60">
            <div className="flex items-center justify-between text-muted mb-2">
              <span className="text-[11px] sm:text-xs font-semibold">
                Total Jenis Barang
              </span>
              <Boxes className="w-4 h-4 text-brand" />
            </div>
            <div className="text-base sm:text-xl font-extrabold font-mono">
              {loading ? "..." : formatNumber(m?.totalProducts || 0)}
            </div>
            <div className="text-[11px] text-muted mt-1">
              {formatNumber(m?.totalStockQty || 0)} total unit stok
            </div>
          </div>

          <div className="rounded-2xl bg-surface border border-line p-3.5 sm:p-4 shadow-sm hover:border-amber-500/60">
            <div className="flex items-center justify-between text-muted mb-2">
              <span className="text-[11px] sm:text-xs font-semibold">
                Barang Menipis
              </span>
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div
              className={`text-base sm:text-xl font-extrabold font-mono ${
                (m?.lowStockCount || 0) > 0
                  ? "text-amber-700 dark:text-amber-400"
                  : ""
              }`}
            >
              {loading ? "..." : `${m?.lowStockCount || 0} Item`}
            </div>
            <Link
              href="/barang?lowstock=true"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent mt-1 hover:underline"
            >
              <span>Lihat semua</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* Dua Panel Bawah: Barang Menipis & Transaksi Terakhir */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Barang Menipis */}
          <div className="lg:col-span-7 rounded-2xl bg-surface border border-line overflow-hidden shadow-sm">
            <div className="px-4 py-3 border-b border-line flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Barang Stok Menipis / Habis</span>
              </div>
              <Link
                href="/barang?lowstock=true"
                className="text-xs font-semibold text-accent hover:underline"
              >
                Kelola
              </Link>
            </div>

            {!data || data.lowStockItems.length === 0 ? (
              <div className="p-6 text-center text-xs sm:text-sm text-muted">
                {loading
                  ? "Memuat data stok..."
                  : "Semua stok barang dalam kondisi aman!"}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="fluid-table">
                  <thead>
                    <tr className="bg-elevated/60 text-left text-muted border-b border-line">
                      <th>Barang</th>
                      <th className="text-center">Sisa</th>
                      <th className="text-right">Harga Jual</th>
                      {isAdmin && <th className="text-right">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.lowStockItems.map((item) => (
                      <tr key={item.id} className="hover:bg-elevated/40">
                        <td>
                          <div className="font-semibold">{item.name}</div>
                          <div className="text-[11px] text-muted font-mono">
                            {item.barcode}
                          </div>
                        </td>
                        <td className="text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-lg font-mono font-bold text-xs ${
                              item.stock <= 0
                                ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            }`}
                          >
                            {item.stock} {item.unit}
                          </span>
                        </td>
                        <td className="text-right font-mono font-semibold">
                          {formatRupiah(item.sellprice)}
                        </td>
                        {isAdmin && (
                          <td className="text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setStockInTarget(item);
                                setStockInOpen(true);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-brand text-brand-fg text-xs font-semibold hover:opacity-90"
                            >
                              + Stok
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Transaksi Terakhir */}
          <div className="lg:col-span-5 rounded-2xl bg-surface border border-line overflow-hidden shadow-sm">
            <div className="px-4 py-3 border-b border-line flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Receipt className="w-4 h-4 text-accent" />
                <span>Transaksi Terbaru</span>
              </div>
              <Link
                href="/riwayat"
                className="text-xs font-semibold text-accent hover:underline"
              >
                Semua Riwayat
              </Link>
            </div>

            {!data || data.recentTransactions.length === 0 ? (
              <div className="p-6 text-center text-xs sm:text-sm text-muted">
                {loading
                  ? "Memuat riwayat..."
                  : "Belum ada transaksi penjualan hari ini."}
              </div>
            ) : (
              <div className="divide-y divide-line">
                {data.recentTransactions.map((tx) => (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => openReceiptById(tx.id)}
                    className="w-full text-left px-4 py-3 hover:bg-elevated/50 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-xs sm:text-sm">
                        {tx.invoiceno}
                      </div>
                      <div className="text-[11px] text-muted">
                        {formatDateID(tx.createdat)} · {tx.cashiername}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono font-bold text-xs sm:text-sm">
                        {formatRupiah(tx.totalamount)}
                      </div>
                      <span className="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-elevated border border-line">
                        {tx.paymentmethod}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {isAdmin && (
        <>
          <ProductFormModal
            open={productModalOpen}
            onClose={() => setProductModalOpen(false)}
            onSaved={() => loadDashboard(true)}
          />
          <StockInModal
            open={stockInOpen}
            onClose={() => setStockInOpen(false)}
            onSaved={() => loadDashboard(true)}
            preselected={stockInTarget}
          />
        </>
      )}

      <ReceiptModal
        receipt={receiptModal}
        onClose={() => setReceiptModal(null)}
      />
    </AppShell>
  );
}
