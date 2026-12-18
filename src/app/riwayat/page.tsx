"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Printer,
  Search,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { ReceiptModal } from "@/components/ReceiptModal";
import {
  getCached,
  setCached,
  subscribeCacheInvalidation,
} from "@/lib/client-cache";
import { formatDateID, formatRupiah } from "@/lib/format";
import { ReceiptPrintPayload } from "@/lib/thermal-printer";

interface TxRow {
  id: number;
  invoiceno: string;
  totalamount: number;
  totalcost?: number;
  paymentmethod: string;
  paidamount: number;
  changeamount: number;
  cashiername: string;
  createdat: string;
}

interface StockInRow {
  id: number;
  refcode: string;
  productid: number;
  productname: string;
  qty: number;
  buyprice?: number;
  supplier: string;
  notes: string;
  username: string;
  createdat: string;
}

export default function RiwayatPage() {
  const { user, showToast, lastSyncedAt } = useApp();
  const isAdmin = user?.role === "admin";

  const [tab, setTab] = useState<"out" | "in">("out");
  const [q, setQ] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const [txItems, setTxItems] = useState<TxRow[]>([]);
  const [txSummary, setTxSummary] = useState<{
    totalSales: number;
    totalProfit?: number;
  }>({ totalSales: 0 });
  const [stockInItems, setStockInItems] = useState<StockInRow[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [receipt, setReceipt] = useState<ReceiptPrintPayload | null>(null);

  const loadHistory = useCallback(
    async (force = false) => {
      const cacheKey = `${tab === "out" ? "transactions" : "stockin"}:${q.trim()}:${paymentMethod}:${dateFrom}:${dateTo}:${page}`;
      if (!force) {
        const cached = getCached<{
          items: unknown[];
          summary?: { totalSales: number; totalProfit?: number };
          pagination: { page: number; total: number; totalPages: number };
        }>(cacheKey);
        if (cached) {
          if (tab === "out") {
            setTxItems(cached.items as TxRow[]);
            if (cached.summary) setTxSummary(cached.summary);
          } else {
            setStockInItems(cached.items as StockInRow[]);
          }
          setPagination(cached.pagination);
          setLoading(false);
          return;
        }
      }

      setLoading(true);
      try {
        const params = new URLSearchParams({
          q: q.trim(),
          dateFrom,
          dateTo,
          page: String(page),
          limit: "20",
        });
        if (tab === "out") {
          params.set("paymentmethod", paymentMethod);
        }

        const endpoint =
          tab === "out" ? "/api/transactions" : "/api/stock-in";
        const res = await fetch(`${endpoint}?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = await res.json();
        setCached(cacheKey, json);

        if (tab === "out") {
          setTxItems(json.items || []);
          setTxSummary(json.summary || { totalSales: 0 });
        } else {
          setStockInItems(json.items || []);
        }
        setPagination(
          json.pagination || { page: 1, total: 0, totalPages: 1 }
        );
      } catch {
        // ignore network hiccup
      } finally {
        setLoading(false);
      }
    },
    [tab, q, paymentMethod, dateFrom, dateTo, page]
  );

  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      loadHistory();
    }, 180);
    return () => clearTimeout(timer);
  }, [user, loadHistory, lastSyncedAt]);

  useEffect(() => {
    return subscribeCacheInvalidation(() => {
      loadHistory(true);
    });
  }, [loadHistory]);

  const openReceipt = async (txId: number) => {
    try {
      const res = await fetch(`/api/transactions/${txId}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal memuat detail nota.");
      setReceipt({
        ...json.transaction,
        items: json.items,
        shop: json.shop,
      });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal memuat nota.",
        "error"
      );
    }
  };

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Riwayat Keluar & Masuk
            </h1>
            <p className="text-xs sm:text-sm text-muted">
              Lihat riwayat penjualan kasir (cetak ulang nota 58mm) dan barang masuk.
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-surface border border-line p-1 shadow-sm self-start">
            <button
              type="button"
              onClick={() => {
                setTab("out");
                setPage(1);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
                tab === "out"
                  ? "bg-brand text-brand-fg"
                  : "text-muted hover:text-ink"
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Barang Keluar</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("in");
                setPage(1);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${
                tab === "in"
                  ? "bg-brand text-brand-fg"
                  : "text-muted hover:text-ink"
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>Barang Masuk</span>
            </button>
          </div>
        </div>

        {/* Summary untuk Tab Penjualan */}
        {tab === "out" && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-surface border border-line p-3.5 shadow-sm">
              <div className="text-[11px] text-muted font-semibold">
                Total Penjualan (Filter)
              </div>
              <div className="text-base sm:text-lg font-extrabold font-mono mt-1">
                {formatRupiah(txSummary.totalSales)}
              </div>
            </div>
            <div className="rounded-2xl bg-surface border border-line p-3.5 shadow-sm">
              <div className="text-[11px] text-muted font-semibold">
                Jumlah Nota
              </div>
              <div className="text-base sm:text-lg font-extrabold font-mono mt-1">
                {pagination.total} Nota
              </div>
            </div>
            {isAdmin && (
              <div className="col-span-2 sm:col-span-1 rounded-2xl bg-surface border border-line p-3.5 shadow-sm">
                <div className="text-[11px] text-muted font-semibold">
                  Estimasi Laba (Filter)
                </div>
                <div className="text-base sm:text-lg font-extrabold font-mono mt-1 text-emerald-700 dark:text-emerald-400">
                  {formatRupiah(txSummary.totalProfit || 0)}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Search & Date Filter */}
        <div className="rounded-2xl bg-surface border border-line p-3 space-y-2.5 shadow-sm">
          <div className="relative">
            <Search className="w-4 h-4 text-muted absolute left-3 top-2.5" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder={
                tab === "out"
                  ? "Cari nomor nota (TRX-...) atau nama kasir..."
                  : "Cari kode masuk (IN-...), nama barang, atau supplier..."
              }
              className="w-full rounded-xl bg-canvas border border-line pl-9 pr-3 py-2 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {tab === "out" && (
              <select
                value={paymentMethod}
                onChange={(e) => {
                  setPaymentMethod(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl bg-canvas border border-line px-3 py-1.5 font-medium"
              >
                <option value="ALL">Semua Metode</option>
                <option value="TUNAI">TUNAI</option>
                <option value="QRIS">QRIS</option>
                <option value="TRANSFER">TRANSFER</option>
              </select>
            )}
            <div className="flex items-center gap-1.5">
              <span className="text-muted">Dari:</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl bg-canvas border border-line px-2.5 py-1.5"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-muted">Sampai:</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl bg-canvas border border-line px-2.5 py-1.5"
              />
            </div>
            {(dateFrom || dateTo || q || paymentMethod !== "ALL") && (
              <button
                type="button"
                onClick={() => {
                  setQ("");
                  setDateFrom("");
                  setDateTo("");
                  setPaymentMethod("ALL");
                  setPage(1);
                }}
                className="px-2.5 py-1.5 rounded-xl bg-elevated border border-line font-semibold"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Tabel */}
        <div className="rounded-2xl bg-surface border border-line overflow-hidden shadow-sm">
          {loading ? (
            <div className="p-8 text-center text-sm text-muted">
              Memuat riwayat...
            </div>
          ) : tab === "out" ? (
            txItems.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">
                Belum ada riwayat penjualan.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="fluid-table">
                  <thead>
                    <tr className="bg-elevated/70 text-left text-muted border-b border-line">
                      <th>No. Nota</th>
                      <th>Tanggal</th>
                      <th>Kasir</th>
                      <th>Metode</th>
                      <th className="text-right">Total</th>
                      {isAdmin && <th className="text-right">Laba</th>}
                      <th className="text-right">Nota</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {txItems.map((tx) => (
                      <tr key={tx.id} className="hover:bg-elevated/40">
                        <td className="font-mono font-bold">{tx.invoiceno}</td>
                        <td>{formatDateID(tx.createdat)}</td>
                        <td>{tx.cashiername}</td>
                        <td>
                          <span className="inline-block px-2 py-0.5 rounded-lg bg-elevated border border-line text-[11px] font-semibold">
                            {tx.paymentmethod}
                          </span>
                        </td>
                        <td className="text-right font-mono font-bold">
                          {formatRupiah(tx.totalamount)}
                        </td>
                        {isAdmin && (
                          <td className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            {formatRupiah(tx.totalamount - (tx.totalcost || 0))}
                          </td>
                        )}
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={() => openReceipt(tx.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand text-brand-fg text-[11px] font-semibold hover:opacity-90"
                          >
                            <Printer className="w-3 h-3" />
                            <span>Struk</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : stockInItems.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted">
              Belum ada riwayat barang masuk.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="fluid-table">
                <thead>
                  <tr className="bg-elevated/70 text-left text-muted border-b border-line">
                    <th>Kode Masuk</th>
                    <th>Tanggal</th>
                    <th>Barang</th>
                    <th className="text-center">Qty</th>
                    {isAdmin && <th className="text-right">Harga Beli</th>}
                    <th>Supplier / Ket</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {stockInItems.map((row) => (
                    <tr key={row.id} className="hover:bg-elevated/40">
                      <td className="font-mono font-bold">{row.refcode}</td>
                      <td>{formatDateID(row.createdat)}</td>
                      <td className="font-semibold">{row.productname}</td>
                      <td className="text-center">
                        <span className="inline-block px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono font-bold text-xs">
                          +{row.qty}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="text-right font-mono">
                          {formatRupiah(row.buyprice || 0)}
                        </td>
                      )}
                      <td>
                        <div>{row.supplier || "-"}</div>
                        {row.notes && (
                          <div className="text-[11px] text-muted">
                            {row.notes}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {pagination.total > 0 && (
            <div className="px-4 py-3 border-t border-line flex items-center justify-between text-xs text-muted">
              <span>
                Total <strong className="text-ink">{pagination.total}</strong>{" "}
                data · Hal {pagination.page}/{pagination.totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg bg-elevated border border-line disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(pagination.totalPages, p + 1))
                  }
                  className="p-1.5 rounded-lg bg-elevated border border-line disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </AppShell>
  );
}
