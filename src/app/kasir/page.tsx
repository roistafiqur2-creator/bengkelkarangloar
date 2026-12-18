"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bluetooth,
  Camera,
  CheckCircle2,
  Eye,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { BarcodeScannerModal } from "@/components/BarcodeScannerModal";
import { ReceiptModal } from "@/components/ReceiptModal";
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
import {
  connectBluetoothPrinter,
  getConnectedPrinterName,
  ReceiptPrintPayload,
} from "@/lib/thermal-printer";
import { useHidScanner } from "@/lib/use-hid-scanner";

interface PosProduct {
  id: number;
  barcode: string;
  name: string;
  category: string;
  unit: string;
  sellprice: number;
  stock: number;
  minstock: number;
  photourl: string;
  locationphotourl?: string;
}

interface CartItem {
  product: PosProduct;
  qty: number;
}

export default function KasirPage() {
  const { user, showToast, lastSyncedAt } = useApp();

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [categories, setCategories] = useState<string[]>(
    () => getCached<string[]>("categories") || []
  );

  const [products, setProducts] = useState<PosProduct[]>(() => {
    return getCached<PosProduct[]>("products:pos:ALL:init") || [];
  });
  const [loadingProducts, setLoadingProducts] = useState(
    () => !getCached("products:pos:ALL:init")
  );
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<
    "TUNAI" | "QRIS" | "TRANSFER"
  >("TUNAI");
  const [paidAmount, setPaidAmount] = useState<string>("");
  const [processingCheckout, setProcessingCheckout] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptPrintPayload | null>(null);
  const [photoPreviewTarget, setPhotoPreviewTarget] =
    useState<PhotoPreviewTarget | null>(null);
  const [printerName, setPrinterName] = useState<string | null>(() =>
    getConnectedPrinterName()
  );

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
      const list = json.categories || [];
      setCached("categories", list);
      setCategories(list);
    } catch {
      // ignore
    }
  }, []);

  const loadProducts = useCallback(
    async (query: string, cat: string, force = false) => {
      const cacheKey = `products:pos:${cat}:${query.trim().toLowerCase() || "init"}`;
      if (!force) {
        const cached = getCached<PosProduct[]>(cacheKey);
        if (cached) {
          setProducts(cached);
          setLoadingProducts(false);
          return;
        }
      }

      try {
        const params = new URLSearchParams({
          q: query.trim(),
          category: cat,
          limit: "36",
          sort: "name",
        });
        const res = await fetch(`/api/products?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = await res.json();
        const items: PosProduct[] = json.items || [];
        setCached(cacheKey, items);
        setProducts(items);
      } catch {
        // keep stale list on hiccup
      } finally {
        setLoadingProducts(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!user) return;
    loadCategories();
  }, [user, lastSyncedAt, loadCategories]);

  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      loadProducts(search, category);
    }, 100);
    return () => clearTimeout(timer);
  }, [user, search, category, lastSyncedAt, loadProducts]);

  useEffect(() => {
    return subscribeCacheInvalidation(() => {
      loadProducts(search, category, true);
      loadCategories();
    });
  }, [search, category, loadProducts, loadCategories]);

  const addToCart = useCallback(
    (product: PosProduct) => {
      if (product.stock <= 0) {
        showToast(`Stok "${product.name}" sedang habis.`, "error");
        return;
      }
      setCart((prev) => {
        const existing = prev.find((c) => c.product.id === product.id);
        if (existing) {
          if (existing.qty + 1 > product.stock) {
            showToast(
              `Stok "${product.name}" maksimal ${product.stock} ${product.unit}.`,
              "error"
            );
            return prev;
          }
          return prev.map((c) =>
            c.product.id === product.id ? { ...c, qty: c.qty + 1 } : c
          );
        }
        return [...prev, { product, qty: 1 }];
      });
    },
    [showToast]
  );

  const handleBarcodeScanned = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim();
      if (!code) return;
      setSearch("");

      // Cek dulu di daftar produk lokal agar 0ms instan!
      const localMatch = products.find(
        (p) => p.barcode.toLowerCase() === code.toLowerCase()
      );
      if (localMatch) {
        addToCart(localMatch);
        showToast(`+ ${localMatch.name}`, "success");
        return;
      }

      // Fallback cari langsung ke backend Neon
      try {
        const res = await fetch(
          `/api/products?barcodeExact=${encodeURIComponent(code)}`
        );
        const json = await res.json();
        if (!res.ok || !json.item) {
          showToast(
            `Barang dengan barcode "${code}" tidak ditemukan.`,
            "error"
          );
          return;
        }
        addToCart(json.item);
        showToast(`+ ${json.item.name}`, "success");
      } catch {
        showToast("Gagal mencari barcode di server.", "error");
      }
    },
    [products, addToCart, showToast]
  );

  useHidScanner({
    enabled: !scannerOpen && !receipt && !photoPreviewTarget,
    targetInputId: "kl-pos-search",
    onScan: handleBarcodeScanned,
  });

  const updateCartQty = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.product.id !== productId) return c;
          const nextQty = c.qty + delta;
          if (nextQty <= 0) return null;
          if (nextQty > c.product.stock) {
            showToast(
              `Stok "${c.product.name}" hanya ${c.product.stock} ${c.product.unit}.`,
              "error"
            );
            return c;
          }
          return { ...c, qty: nextQty };
        })
        .filter((x): x is CartItem => x !== null)
    );
  };

  const totalAmount = cart.reduce(
    (sum, item) => sum + item.product.sellprice * item.qty,
    0
  );
  const paidNum =
    paymentMethod === "TUNAI" ? Number(paidAmount || 0) : totalAmount;
  const changeAmount = Math.max(0, paidNum - totalAmount);

  const handleConnectPrinter = async () => {
    try {
      const name = await connectBluetoothPrinter();
      setPrinterName(name);
      showToast(`Printer terhubung: ${name}`, "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menghubungkan printer.",
        "error"
      );
    }
  };

  const handleCheckout = async () => {
    if (cart.length === 0) {
      showToast("Keranjang masih kosong.", "error");
      return;
    }
    if (paymentMethod === "TUNAI" && paidNum < totalAmount) {
      showToast("Uang bayar Tunai masih kurang dari total belanja.", "error");
      return;
    }

    setProcessingCheckout(true);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((c) => ({
            productId: c.product.id,
            qty: c.qty,
          })),
          paymentMethod,
          paidAmount: paymentMethod === "TUNAI" ? paidNum : totalAmount,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Transaksi gagal diproses.");
      }

      const soldMap = new Map(cart.map((c) => [c.product.id, c.qty]));
      setProducts((prev) =>
        prev.map((p) =>
          soldMap.has(p.id)
            ? { ...p, stock: Math.max(0, p.stock - (soldMap.get(p.id) || 0)) }
            : p
        )
      );

      setCart([]);
      setPaidAmount("");
      invalidateCache(["products", "dashboard", "transactions"]);
      showToast(`Nota ${data.transaction.invoiceno} tersimpan!`, "success");

      setReceipt({
        ...data.transaction,
        items: data.items,
        shop: data.shop,
      });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menyelesaikan transaksi.",
        "error"
      );
    } finally {
      setProcessingCheckout(false);
    }
  };

  const categoryTabs = mergeCategoryOptions(categories);

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Kasir Bengkel
            </h1>
            <p className="text-xs text-muted">
              Scan alat scanner kasir otomatis masuk keranjang, atau cari per kategori.
            </p>
          </div>
          <button
            type="button"
            onClick={handleConnectPrinter}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border ${
              printerName
                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                : "bg-surface border-line hover:bg-elevated"
            }`}
          >
            <Bluetooth className="w-4 h-4" />
            <span>
              {printerName ? `Terhubung: ${printerName}` : "Hubungkan Printer 58mm"}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Kiri: Pencarian, Filter Kategori, Scanner & Katalog Cepat */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-muted absolute left-3.5 top-3" />
                <input
                  id="kl-pos-search"
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Scan barcode atau ketik nama barang..."
                  className="w-full rounded-xl bg-surface border border-line pl-10 pr-3 py-2.5 text-sm shadow-sm"
                />
              </div>
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="px-3.5 py-2.5 rounded-xl bg-accent text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 hover:opacity-90 shadow-sm shrink-0"
              >
                <Camera className="w-4 h-4" />
                <span>Kamera</span>
              </button>
            </div>

            {/* Filter Per Kategori */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCategory("ALL")}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 border ${
                  category === "ALL"
                    ? "bg-brand text-brand-fg border-brand"
                    : "bg-surface border-line text-muted hover:text-ink"
                }`}
              >
                Semua
              </button>
              {categoryTabs.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 border ${
                    category === cat
                      ? "bg-brand text-brand-fg border-brand"
                      : "bg-surface border-line text-muted hover:text-ink"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {loadingProducts ? (
              <div className="rounded-2xl bg-surface border border-line p-8 text-center text-sm text-muted">
                Memuat daftar barang...
              </div>
            ) : products.length === 0 ? (
              <div className="rounded-2xl bg-surface border border-line p-8 text-center text-sm text-muted">
                Barang tidak ditemukan. Coba kata kunci atau kategori lain.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {products.map((p) => {
                  const outOfStock = p.stock <= 0;
                  const lowStock = p.stock > 0 && p.stock <= p.minstock;
                  const hasAnyPhoto = Boolean(p.photourl || p.locationphotourl);
                  return (
                    <div
                      key={p.id}
                      role="button"
                      tabIndex={outOfStock ? -1 : 0}
                      onClick={() => !outOfStock && addToCart(p)}
                      onKeyDown={(e) => {
                        if ((e.key === "Enter" || e.key === " ") && !outOfStock) {
                          e.preventDefault();
                          addToCart(p);
                        }
                      }}
                      className={`relative text-left rounded-2xl bg-surface border border-line p-2.5 flex flex-col justify-between gap-2 shadow-sm hover:border-accent/70 active:scale-[0.98] cursor-pointer ${
                        outOfStock ? "opacity-55 cursor-not-allowed" : ""
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        {p.photourl ? (
                          <img
                            src={p.photourl}
                            alt={p.name}
                            loading="lazy"
                            decoding="async"
                            className="w-11 h-11 rounded-lg object-cover border border-line shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-lg bg-elevated border border-line flex items-center justify-center shrink-0">
                            <Package className="w-5 h-5 text-muted" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 pr-5">
                          <div className="text-xs sm:text-sm font-bold leading-snug line-clamp-2">
                            {p.name}
                          </div>
                          <div className="text-[10px] text-muted font-mono truncate">
                            {p.barcode}
                          </div>
                        </div>

                        {hasAnyPhoto && (
                          <button
                            type="button"
                            title="Lihat & Perbesar Foto Produk / Tempat Penyimpanan"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPhotoPreviewTarget(p);
                            }}
                            className="absolute top-2 right-2 p-1 rounded-lg bg-elevated border border-line text-muted hover:text-ink hover:border-accent"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-1 pt-1 border-t border-line/70">
                        <span className="font-mono font-extrabold text-xs sm:text-sm text-brand">
                          {formatRupiah(p.sellprice)}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                            outOfStock
                              ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              : lowStock
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                              : "bg-elevated text-muted"
                          }`}
                        >
                          {outOfStock ? "Habis" : `${p.stock} ${p.unit}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Kanan: Keranjang & Pembayaran */}
          <div className="lg:col-span-5 rounded-2xl bg-surface border border-line p-4 shadow-sm space-y-4 lg:sticky lg:top-4">
            <div className="flex items-center justify-between border-b border-line pb-2.5">
              <div className="flex items-center gap-2 font-bold text-sm sm:text-base">
                <ShoppingCart className="w-4 h-4 text-accent" />
                <span>Keranjang ({cart.reduce((s, c) => s + c.qty, 0)})</span>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                >
                  Kosongkan
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="py-8 text-center text-xs sm:text-sm text-muted">
                Klik barang atau scan barcode untuk menambahkan ke keranjang.
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto divide-y divide-line pr-1">
                {cart.map((c) => (
                  <div
                    key={c.product.id}
                    className="py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs sm:text-sm font-bold truncate">
                        {c.product.name}
                      </div>
                      <div className="text-[11px] text-muted font-mono">
                        {formatRupiah(c.product.sellprice)} x {c.qty} ={" "}
                        <span className="font-bold text-ink">
                          {formatRupiah(c.product.sellprice * c.qty)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCartQty(c.product.id, -1)}
                        className="w-7 h-7 rounded-lg bg-elevated border border-line flex items-center justify-center"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-7 text-center font-mono text-xs font-bold">
                        {c.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(c.product.id, 1)}
                        className="w-7 h-7 rounded-lg bg-elevated border border-line flex items-center justify-center"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateCartQty(c.product.id, -c.qty)}
                        className="w-7 h-7 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center ml-0.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-line pt-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-muted">
                  Total Tagihan
                </span>
                <span className="text-xl font-extrabold font-mono text-brand">
                  {formatRupiah(totalAmount)}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(["TUNAI", "QRIS", "TRANSFER"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`py-2 rounded-xl text-xs font-bold border ${
                      paymentMethod === m
                        ? "bg-brand text-brand-fg border-brand"
                        : "bg-canvas border-line hover:bg-elevated"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              {paymentMethod === "TUNAI" && (
                <div className="space-y-2">
                  <div>
                    <label className="block text-xs font-semibold text-muted mb-1">
                      Uang Diterima (Rp)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={paidAmount}
                      onChange={(e) =>
                        setPaidAmount(e.target.value.replace(/[^\d]/g, ""))
                      }
                      placeholder="Masukkan nominal bayar..."
                      className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm font-mono font-bold"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPaidAmount(String(totalAmount))}
                      className="px-2.5 py-1 rounded-lg bg-elevated border border-line text-[11px] font-semibold hover:opacity-85"
                    >
                      Uang Pas
                    </button>
                    {[20000, 50000, 100000, 200000].map((nom) => (
                      <button
                        key={nom}
                        type="button"
                        onClick={() => setPaidAmount(String(nom))}
                        className="px-2.5 py-1 rounded-lg bg-elevated border border-line text-[11px] font-mono font-semibold hover:opacity-85"
                      >
                        {nom / 1000}rb
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="text-muted font-semibold">Kembalian</span>
                    <span className="font-mono font-extrabold text-sm text-emerald-700 dark:text-emerald-400">
                      {formatRupiah(changeAmount)}
                    </span>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={processingCheckout || cart.length === 0}
                onClick={handleCheckout}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-brand text-brand-fg font-bold text-sm hover:opacity-90 disabled:opacity-50 shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {processingCheckout
                    ? "Memproses Transaksi..."
                    : "Bayar & Cetak Nota 58mm"}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleBarcodeScanned}
      />

      <PhotoPreviewModal
        target={photoPreviewTarget}
        onClose={() => setPhotoPreviewTarget(null)}
      />

      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </AppShell>
  );
}
