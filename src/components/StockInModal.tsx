"use client";

import React, { useEffect, useState } from "react";
import { Camera, PackagePlus, Search, X } from "lucide-react";
import { invalidateCache } from "@/lib/client-cache";
import { formatRupiah } from "@/lib/format";
import { useApp } from "./AppContext";
import { BarcodeScannerModal } from "./BarcodeScannerModal";

export interface StockInTarget {
  id: number;
  barcode: string;
  name: string;
  unit: string;
  stock: number;
  buyprice?: number;
  sellprice: number;
}

interface StockInModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  preselected?: StockInTarget | null;
}

export function StockInModal({
  open,
  onClose,
  onSaved,
  preselected,
}: StockInModalProps) {
  const { showToast } = useApp();
  const [searchQuery, setSearchQuery] = useState("");
  const [results, setResults] = useState<StockInTarget[]>([]);
  const [selected, setSelected] = useState<StockInTarget | null>(null);
  const [qty, setQty] = useState(1);
  const [buyprice, setBuyprice] = useState<string>("");
  const [sellprice, setSellprice] = useState<string>("");
  const [supplier, setSupplier] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (preselected) {
      setSelected(preselected);
      setBuyprice(String(preselected.buyprice ?? 0));
      setSellprice(String(preselected.sellprice ?? 0));
    } else {
      setSelected(null);
      setBuyprice("");
      setSellprice("");
    }
    setQty(1);
    setSupplier("");
    setNotes("");
    setSearchQuery("");
    setResults([]);
  }, [open, preselected]);

  useEffect(() => {
    if (!open || selected) return;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/products?q=${encodeURIComponent(searchQuery)}&limit=8`
        );
        if (!res.ok) return;
        const data = await res.json();
        setResults(data.items || []);
      } catch {
        // ignore
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [open, selected, searchQuery]);

  if (!open) return null;

  const pickProduct = (p: StockInTarget) => {
    setSelected(p);
    setBuyprice(String(p.buyprice ?? 0));
    setSellprice(String(p.sellprice ?? 0));
  };

  const handleBarcodeLookup = async (code: string) => {
    try {
      const res = await fetch(
        `/api/products?barcodeExact=${encodeURIComponent(code)}`
      );
      const data = await res.json();
      if (!res.ok || !data.item) {
        showToast(`Barcode "${code}" belum terdaftar di Data Barang.`, "error");
        return;
      }
      pickProduct(data.item);
    } catch {
      showToast("Gagal mencari barang.", "error");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) {
      showToast("Pilih barang yang masuk terlebih dahulu.", "error");
      return;
    }
    if (qty <= 0) {
      showToast("Jumlah stok masuk minimal 1.", "error");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/stock-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: selected.id,
          qty: Number(qty),
          buyprice: buyprice === "" ? undefined : Number(buyprice),
          sellprice: sellprice === "" ? undefined : Number(sellprice),
          supplier: supplier.trim(),
          notes: notes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mencatat stok masuk.");
      }

      invalidateCache(["products", "dashboard", "stockin"]);
      showToast(
        `Stok "${selected.name}" bertambah +${qty} ${selected.unit} (${data.stockIn.refcode}).`,
        "success"
      );
      onSaved();
      onClose();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menyimpan stok masuk.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
        <div className="w-full max-w-md bg-surface border border-line rounded-2xl shadow-2xl overflow-hidden my-auto">
          <div className="flex items-center justify-between px-4 py-3 border-b border-line">
            <div className="flex items-center gap-2 font-bold text-sm sm:text-base">
              <PackagePlus className="w-4 h-4 text-accent" />
              <span>Barang Datang / Tambah Stok</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-elevated hover:opacity-80"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-4 space-y-3.5">
            {!selected ? (
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-muted">
                  Cari atau Scan Barang yang Datang
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-muted absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Ketik nama atau barcode..."
                      className="w-full rounded-xl bg-canvas border border-line pl-9 pr-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="px-3 py-2 rounded-xl bg-elevated border border-line text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Camera className="w-4 h-4 text-accent" />
                    <span>Scan</span>
                  </button>
                </div>

                <div className="max-h-56 overflow-y-auto divide-y divide-line rounded-xl border border-line bg-canvas">
                  {results.length === 0 ? (
                    <div className="p-4 text-center text-xs text-muted">
                      Barang tidak ditemukan. Jika ini barang baru, tambah lewat menu Data Barang.
                    </div>
                  ) : (
                    results.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => pickProduct(item)}
                        className="w-full text-left px-3 py-2.5 hover:bg-elevated flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold truncate">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-muted font-mono">
                            {item.barcode}
                          </div>
                        </div>
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-lg bg-elevated shrink-0">
                          Stok: {item.stock} {item.unit}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="rounded-xl bg-canvas border border-line p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate">
                      {selected.name}
                    </div>
                    <div className="text-xs text-muted">
                      Stok saat ini:{" "}
                      <span className="font-bold text-ink">
                        {selected.stock} {selected.unit}
                      </span>{" "}
                      · Jual {formatRupiah(selected.sellprice)}
                    </div>
                  </div>
                  {!preselected && (
                    <button
                      type="button"
                      onClick={() => setSelected(null)}
                      className="text-xs font-semibold text-accent underline shrink-0"
                    >
                      Ganti
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-muted mb-1">
                    Jumlah Barang Masuk ({selected.unit}) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={qty}
                    onChange={(e) =>
                      setQty(Math.max(1, Number(e.target.value || 1)))
                    }
                    className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm font-mono font-bold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-muted mb-1">
                      Harga Beli Baru (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={buyprice}
                      onChange={(e) => setBuyprice(e.target.value)}
                      className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted mb-1">
                      Harga Jual (Rp)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={sellprice}
                      onChange={(e) => setSellprice(e.target.value)}
                      className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-muted mb-1">
                      Supplier (Opsional)
                    </label>
                    <input
                      type="text"
                      value={supplier}
                      onChange={(e) => setSupplier(e.target.value)}
                      placeholder="Nama supplier/sales"
                      className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted mb-1">
                      Catatan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="No faktur / ket"
                      className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl bg-elevated border border-line text-sm font-semibold"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-xl bg-brand text-brand-fg text-sm font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    {saving ? "Menyimpan..." : "Tambah Stok"}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      </div>

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleBarcodeLookup}
      />
    </>
  );
}
