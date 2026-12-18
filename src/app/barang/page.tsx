"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  MapPin,
  Package,
  PackagePlus,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import {
  EditableProduct,
  ProductFormModal,
} from "@/components/ProductFormModal";
import { StockInModal, StockInTarget } from "@/components/StockInModal";
import { BarcodeScannerModal } from "@/components/BarcodeScannerModal";
import {
  PhotoPreviewModal,
  PhotoPreviewTarget,
} from "@/components/PhotoPreviewModal";
import {
  getCached,
  invalidateCache,
  setCached,
  subscribeCacheInvalidation,
} from "@/lib/client-cache";
import { mergeCategoryOptions } from "@/lib/catalog-presets";
import { formatRupiah } from "@/lib/format";
import { useHidScanner } from "@/lib/use-hid-scanner";

interface ProductRow {
  id: number;
  barcode: string;
  name: string;
  category: string;
  unit: string;
  buyprice?: number;
  sellprice: number;
  stock: number;
  minstock: number;
  photourl: string;
  locationphotourl?: string;
}

interface ProductsResponse {
  items: ProductRow[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

function BarangContent() {
  const { user, showToast, lastSyncedAt } = useApp();
  const isAdmin = user?.role === "admin";
  const searchParams = useSearchParams();

  const [q, setQ] = useState("");
  const [category, setCategory] = useState("ALL");
  const [lowStockOnly, setLowStockOnly] = useState(
    () => searchParams.get("lowstock") === "true"
  );
  const [sort, setSort] = useState("name");
  const [page, setPage] = useState(1);

  const [categories, setCategories] = useState<string[]>(() => {
    return getCached<string[]>("categories") || [];
  });
  const [data, setData] = useState<ProductsResponse | null>(() =>
    getCached<ProductsResponse>("products:list:ALL:false:name:1:")
  );
  const [loading, setLoading] = useState(
    () => !getCached("products:list:ALL:false:name:1:")
  );

  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<EditableProduct | null>(null);
  const [stockInOpen, setStockInOpen] = useState(false);
  const [stockInTarget, setStockInTarget] = useState<StockInTarget | null>(
    null
  );
  const [scannerOpen, setScannerOpen] = useState(false);
  const [photoPreviewTarget, setPhotoPreviewTarget] =
    useState<PhotoPreviewTarget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProductRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (isAdmin && searchParams.get("action") === "stockin") {
      setStockInTarget(null);
      setStockInOpen(true);
    }
  }, [isAdmin, searchParams]);

  const loadCategories = useCallback(async () => {
    const cached = getCached<string[]>("categories");
    if (cached) {
      setCategories(cached);
      return;
    }
    try {
      const res = await fetch("/api/products/categories");
      if (!res.ok) return;
      const json = await res.json();
      setCached("categories", json.categories || []);
      setCategories(json.categories || []);
    } catch {
      // ignore
    }
  }, []);

  const loadProducts = useCallback(
    async (force = false) => {
      const cacheKey = `products:list:${category}:${lowStockOnly}:${sort}:${page}:${q.trim()}`;
      if (!force) {
        const cached = getCached<ProductsResponse>(cacheKey);
        if (cached) {
          setData(cached);
          setLoading(false);
          return;
        }
      }
      try {
        const params = new URLSearchParams({
          q: q.trim(),
          category,
          lowstock: String(lowStockOnly),
          sort,
          page: String(page),
          limit: "20",
        });
        const res = await fetch(`/api/products?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json: ProductsResponse = await res.json();
        setCached(cacheKey, json);
        setData(json);
      } catch {
        // keep current
      } finally {
        setLoading(false);
      }
    },
    [q, category, lowStockOnly, sort, page]
  );

  useEffect(() => {
    if (!user) return;
    loadCategories();
  }, [user, lastSyncedAt, loadCategories]);

  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      loadProducts();
    }, 120);
    return () => clearTimeout(timer);
  }, [user, loadProducts, lastSyncedAt]);

  useEffect(() => {
    return subscribeCacheInvalidation(() => {
      loadProducts(true);
      loadCategories();
    });
  }, [loadProducts, loadCategories]);

  // Pendengar alat scanner fisik HID langsung saat di halaman Data Barang
  useHidScanner({
    enabled:
      !formOpen &&
      !stockInOpen &&
      !scannerOpen &&
      !deleteTarget &&
      !photoPreviewTarget,
    targetInputId: "kl-barang-search",
    onScan: (code) => {
      setQ(code);
      setPage(1);
    },
  });

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/products/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menghapus barang.");
      invalidateCache(["products", "dashboard", "categories"]);
      showToast(`"${deleteTarget.name}" dihapus.`, "success");
      setDeleteTarget(null);
      loadProducts(true);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menghapus barang.",
        "error"
      );
    } finally {
      setDeleting(false);
    }
  };

  const items = data?.items || [];
  const pagination = data?.pagination || {
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  };
  const allCategories = mergeCategoryOptions(categories);

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Data Barang Lengkap
            </h1>
            <p className="text-xs sm:text-sm text-muted">
              {isAdmin
                ? "Kelola harga beli, harga jual, foto produk & tempat penyimpanan, serta stok barang."
                : "Cek harga jual, kode barcode, foto lokasi rak, dan stok secara real-time."}
            </p>
          </div>
          {isAdmin && (
            <div className="flex flex-wrap gap-2">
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
                onClick={() => {
                  setEditTarget(null);
                  setFormOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand text-brand-fg text-xs sm:text-sm font-semibold hover:opacity-90 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Barang Baru</span>
              </button>
            </div>
          )}
        </div>

        {/* Filter & Search Bar */}
        <div className="rounded-2xl bg-surface border border-line p-3 space-y-2.5 shadow-sm">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted absolute left-3 top-2.5" />
              <input
                id="kl-barang-search"
                type="text"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="Scan barcode atau ketik nama barang..."
                className="w-full rounded-xl bg-canvas border border-line pl-9 pr-3 py-2 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="px-3 py-2 rounded-xl bg-elevated border border-line text-xs font-semibold flex items-center gap-1.5 shrink-0"
            >
              <Camera className="w-4 h-4 text-accent" />
              <span className="hidden sm:inline">Scan</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="rounded-xl bg-canvas border border-line px-3 py-1.5 text-xs font-medium"
            >
              <option value="ALL">Semua Kategori</option>
              {allCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="rounded-xl bg-canvas border border-line px-3 py-1.5 text-xs font-medium"
            >
              <option value="name">Urut: Nama A–Z</option>
              <option value="stock_asc">Urut: Stok Terendah</option>
              <option value="newest">Urut: Terbaru</option>
              <option value="price_asc">Urut: Harga Termurah</option>
            </select>

            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-canvas border border-line text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={lowStockOnly}
                onChange={(e) => {
                  setLowStockOnly(e.target.checked);
                  setPage(1);
                }}
              />
              <span>Stok Menipis Saja</span>
            </label>
          </div>
        </div>

        {/* Tabel Data Barang */}
        <div className="rounded-2xl bg-surface border border-line overflow-hidden shadow-sm">
          {loading ? (
            <div className="p-8 text-center text-sm text-muted">
              Memuat data barang...
            </div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted">
              Belum ada barang yang cocok dengan pencarian.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="fluid-table">
                <thead>
                  <tr className="bg-elevated/70 text-left text-muted border-b border-line">
                    <th>Barang & Foto</th>
                    <th>Kategori</th>
                    <th className="text-center">Stok</th>
                    {isAdmin && <th className="text-right">Modal</th>}
                    <th className="text-right">Harga Jual</th>
                    {isAdmin && <th className="text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((item) => {
                    const low = item.stock <= item.minstock;
                    const empty = item.stock <= 0;
                    const hasAnyPhoto = Boolean(
                      item.photourl || item.locationphotourl
                    );
                    return (
                      <tr key={item.id} className="hover:bg-elevated/40">
                        <td>
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              disabled={!hasAnyPhoto}
                              onClick={() =>
                                hasAnyPhoto && setPhotoPreviewTarget(item)
                              }
                              title={
                                hasAnyPhoto
                                  ? "Klik untuk perbesar foto produk & tempat penyimpanan"
                                  : "Belum ada foto"
                              }
                              className={`relative w-11 h-11 rounded-lg border border-line overflow-hidden shrink-0 flex items-center justify-center bg-elevated ${
                                hasAnyPhoto
                                  ? "cursor-pointer hover:border-accent"
                                  : "cursor-default"
                              }`}
                            >
                              {item.photourl ? (
                                <img
                                  src={item.photourl}
                                  alt={item.name}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-full object-cover"
                                />
                              ) : item.locationphotourl ? (
                                <img
                                  src={item.locationphotourl}
                                  alt={`Rak ${item.name}`}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Package className="w-4 h-4 text-muted" />
                              )}
                              {item.locationphotourl && (
                                <span className="absolute bottom-0 right-0 bg-accent text-white p-0.5 rounded-tl-md">
                                  <MapPin className="w-2.5 h-2.5" />
                                </span>
                              )}
                            </button>

                            <div className="min-w-0">
                              <div className="font-bold flex items-center gap-1.5 flex-wrap">
                                <span>{item.name}</span>
                                {hasAnyPhoto && (
                                  <button
                                    type="button"
                                    onClick={() => setPhotoPreviewTarget(item)}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-elevated border border-line text-[10px] font-semibold text-muted hover:text-ink"
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>Foto</span>
                                  </button>
                                )}
                              </div>
                              <div className="text-[11px] text-muted font-mono">
                                {item.barcode}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="inline-block px-2 py-0.5 rounded-lg bg-elevated text-[11px] font-medium">
                            {item.category}
                          </span>
                        </td>
                        <td className="text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-lg font-mono font-bold text-xs ${
                              empty
                                ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                : low
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            }`}
                          >
                            {item.stock} {item.unit}
                          </span>
                        </td>
                        {isAdmin && (
                          <td className="text-right font-mono text-muted">
                            {formatRupiah(item.buyprice || 0)}
                          </td>
                        )}
                        <td className="text-right font-mono font-bold text-brand">
                          {formatRupiah(item.sellprice)}
                        </td>
                        {isAdmin && (
                          <td className="text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setStockInTarget(item);
                                  setStockInOpen(true);
                                }}
                                title="Tambah Stok Masuk"
                                className="px-2 py-1 rounded-lg bg-accent text-white text-[11px] font-semibold hover:opacity-90"
                              >
                                +Stok
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditTarget(item);
                                  setFormOpen(true);
                                }}
                                title="Edit Barang"
                                className="p-1.5 rounded-lg bg-elevated border border-line hover:opacity-80"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(item)}
                                title="Hapus Barang"
                                className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {pagination.total > 0 && (
            <div className="px-4 py-3 border-t border-line flex items-center justify-between text-xs text-muted">
              <span>
                Total <strong className="text-ink">{pagination.total}</strong>{" "}
                barang · Hal {pagination.page}/{pagination.totalPages}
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

      {isAdmin && (
        <>
          <ProductFormModal
            open={formOpen}
            onClose={() => setFormOpen(false)}
            onSaved={() => loadProducts(true)}
            initialProduct={editTarget}
            existingCategories={categories}
          />
          <StockInModal
            open={stockInOpen}
            onClose={() => setStockInOpen(false)}
            onSaved={() => loadProducts(true)}
            preselected={stockInTarget}
          />
        </>
      )}

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={(code) => {
          setQ(code);
          setPage(1);
        }}
      />

      <PhotoPreviewModal
        target={photoPreviewTarget}
        onClose={() => setPhotoPreviewTarget(null)}
      />

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm bg-surface border border-line rounded-2xl p-5 shadow-2xl space-y-4">
            <h3 className="font-bold text-base">Hapus Data Barang?</h3>
            <p className="text-xs sm:text-sm text-muted">
              Anda yakin ingin menghapus{" "}
              <strong className="text-ink">{deleteTarget.name}</strong>? Barang
              yang sudah pernah terjual atau masuk stok tidak dapat dihapus.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl bg-elevated border border-line text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-50"
              >
                {deleting ? "Menghapus..." : "Ya, Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function BarangPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-canvas text-ink text-sm">
          Memuat Data Barang...
        </div>
      }
    >
      <BarangContent />
    </Suspense>
  );
}
