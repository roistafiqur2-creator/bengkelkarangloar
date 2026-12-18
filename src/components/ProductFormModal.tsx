"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Upload,
  X,
  Loader2,
  Image as ImageIcon,
  MapPin,
} from "lucide-react";
import { compressImageToBase64 } from "@/lib/image-compress";
import { invalidateCache } from "@/lib/client-cache";
import {
  DEFAULT_UNITS,
  mergeCategoryOptions,
} from "@/lib/catalog-presets";
import { playScannerBeep, useHidScanner } from "@/lib/use-hid-scanner";
import { useApp } from "./AppContext";
import { BarcodeScannerModal } from "./BarcodeScannerModal";

export interface EditableProduct {
  id?: number;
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

interface ProductFormModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  initialProduct?: EditableProduct | null;
  existingCategories?: string[];
}

function sanitizeDigits(raw: string): string {
  return raw.replace(/[^\d]/g, "");
}

export function ProductFormModal({
  open,
  onClose,
  onSaved,
  initialProduct,
  existingCategories = [],
}: ProductFormModalProps) {
  const { showToast } = useApp();
  const isEdit = Boolean(initialProduct?.id);

  const [barcode, setBarcode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Sparepart Lainnya");
  const [customCategory, setCustomCategory] = useState("");
  const [unit, setUnit] = useState("Pcs");
  const [customUnit, setCustomUnit] = useState("");

  // Simpan sebagai string agar angka 0 mudah dihapus & tidak terkunci
  const [buypriceStr, setBuypriceStr] = useState("");
  const [sellpriceStr, setSellpriceStr] = useState("");
  const [stockStr, setStockStr] = useState("");
  const [minstockStr, setMinstockStr] = useState("5");

  const [photourl, setPhotourl] = useState("");
  const [locationphotourl, setLocationphotourl] = useState("");
  const [supplier, setSupplier] = useState("");
  const [notes, setNotes] = useState("");

  const [uploadingProductPhoto, setUploadingProductPhoto] = useState(false);
  const [uploadingLocationPhoto, setUploadingLocationPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const categoryOptions = mergeCategoryOptions(existingCategories);
  const unitOptions = Array.from(new Set<string>([...DEFAULT_UNITS]));

  useEffect(() => {
    if (!open) return;
    if (initialProduct) {
      setBarcode(initialProduct.barcode || "");
      setName(initialProduct.name || "");

      const initCat = initialProduct.category || "Sparepart Lainnya";
      if (categoryOptions.includes(initCat)) {
        setCategory(initCat);
        setCustomCategory("");
      } else {
        setCategory("__CUSTOM__");
        setCustomCategory(initCat);
      }

      const initUnit = initialProduct.unit || "Pcs";
      if (unitOptions.includes(initUnit)) {
        setUnit(initUnit);
        setCustomUnit("");
      } else {
        setUnit("__CUSTOM__");
        setCustomUnit(initUnit);
      }

      setBuypriceStr(
        initialProduct.buyprice ? String(initialProduct.buyprice) : ""
      );
      setSellpriceStr(
        initialProduct.sellprice ? String(initialProduct.sellprice) : ""
      );
      setStockStr(String(initialProduct.stock ?? 0));
      setMinstockStr(String(initialProduct.minstock ?? 5));
      setPhotourl(initialProduct.photourl || "");
      setLocationphotourl(initialProduct.locationphotourl || "");
    } else {
      setBarcode("");
      setName("");
      setCategory("Oli & Pelumas");
      setCustomCategory("");
      setUnit("Pcs");
      setCustomUnit("");
      setBuypriceStr("");
      setSellpriceStr("");
      setStockStr("");
      setMinstockStr("5");
      setPhotourl("");
      setLocationphotourl("");
      setSupplier("");
      setNotes("");

      // Auto-fokus ke kolom barcode agar alat scanner Indomaret bisa langsung tembak saat modal dibuka
      setTimeout(() => {
        barcodeInputRef.current?.focus();
      }, 80);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialProduct]);

  // Tangkap hasil scanner HID meski fokus tidak sedang di kolom barcode
  useHidScanner({
    enabled: open && !scannerOpen,
    targetInputId: "kl-form-barcode",
    onScan: (code) => {
      setBarcode(code);
      showToast(`Barcode terbaca: ${code}`, "success");
      setTimeout(() => nameInputRef.current?.focus(), 40);
    },
  });

  if (!open) return null;

  const uploadToDrive = async (
    file: File,
    prefix: "produk" | "penyimpanan"
  ) => {
    const compressed = await compressImageToBase64(file);
    compressed.fileName = `${prefix}-${Date.now()}-${compressed.fileName}`;
    const res = await fetch("/api/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(compressed),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Gagal upload foto ke Google Drive.");
    }
    return String(data.url || "");
  };

  const handleProductPhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProductPhoto(true);
    try {
      const url = await uploadToDrive(file, "produk");
      setPhotourl(url);
      showToast("Foto produk tersimpan di Google Drive!", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Upload foto produk gagal.",
        "error"
      );
    } finally {
      setUploadingProductPhoto(false);
      e.target.value = "";
    }
  };

  const handleLocationPhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLocationPhoto(true);
    try {
      const url = await uploadToDrive(file, "penyimpanan");
      setLocationphotourl(url);
      showToast("Foto tempat penyimpanan tersimpan di Google Drive!", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Upload foto penyimpanan gagal.",
        "error"
      );
    } finally {
      setUploadingLocationPhoto(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalCategory =
      category === "__CUSTOM__" ? customCategory.trim() : category;
    const finalUnit = unit === "__CUSTOM__" ? customUnit.trim() : unit;
    const sellprice = Number(sellpriceStr || 0);
    const buyprice = Number(buypriceStr || 0);
    const stock = Number(stockStr || 0);
    const minstock = Number(minstockStr || 5);

    if (!name.trim()) {
      showToast("Nama barang wajib diisi.", "error");
      return;
    }
    if (!finalCategory) {
      showToast("Pilih atau isi kategori barang.", "error");
      return;
    }
    if (!finalUnit) {
      showToast("Pilih atau isi satuan barang.", "error");
      return;
    }
    if (sellprice <= 0) {
      showToast("Harga jual harus lebih dari 0.", "error");
      return;
    }

    setSaving(true);
    try {
      const url = isEdit
        ? `/api/products/${initialProduct?.id}`
        : "/api/products";
      const method = isEdit ? "PATCH" : "POST";

      const payload = {
        barcode: barcode.trim(),
        name: name.trim(),
        category: finalCategory,
        unit: finalUnit,
        buyprice,
        sellprice,
        stock,
        minstock,
        photourl: photourl.trim(),
        locationphotourl: locationphotourl.trim(),
        supplier: supplier.trim(),
        notes: notes.trim(),
      };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal menyimpan data barang.");
      }

      invalidateCache(["products", "dashboard", "stockin", "categories"]);
      showToast(
        isEdit ? "Data barang diperbarui." : "Barang baru berhasil ditambahkan!",
        "success"
      );
      onSaved();
      onClose();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menyimpan barang.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
        <div className="w-full max-w-lg bg-surface border border-line rounded-2xl shadow-2xl overflow-hidden my-auto">
          <div className="flex items-center justify-between px-4 py-3 border-b border-line">
            <h2 className="font-bold text-sm sm:text-base">
              {isEdit ? "Edit Data Barang" : "Tambah Barang Baru"}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-elevated hover:opacity-80"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            className="p-4 space-y-3.5 max-h-[84vh] overflow-y-auto"
          >
            {/* Barcode — cegah Enter/Tab agar alat scanner tidak men-submit form */}
            <div>
              <label className="block text-xs font-semibold text-muted mb-1">
                Kode / Barcode (kosongkan untuk kode otomatis BRG-...)
              </label>
              <div className="flex gap-2">
                <input
                  id="kl-form-barcode"
                  ref={barcodeInputRef}
                  type="text"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.keyCode === 13) {
                      e.preventDefault();
                      playScannerBeep();
                      nameInputRef.current?.focus();
                    }
                  }}
                  placeholder="Scan pakai alat scanner atau tombol Kamera..."
                  className="flex-1 rounded-xl bg-canvas border border-line px-3 py-2 text-sm font-mono"
                />
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="px-3 py-2 rounded-xl bg-elevated border border-line text-xs font-semibold flex items-center gap-1.5 hover:opacity-85"
                >
                  <Camera className="w-4 h-4 text-accent" />
                  <span>Kamera</span>
                </button>
              </div>
              <p className="text-[11px] text-muted mt-1">
                Siap scan: arahkan alat scanner langsung ke barcode kemasan, atau klik Kamera (mendukung semua barcode pabrik &amp; foto).
              </p>
            </div>

            {/* Nama */}
            <div>
              <label className="block text-xs font-semibold text-muted mb-1">
                Nama Barang *
              </label>
              <input
                ref={nameInputRef}
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Oli Yamalube Matic 0.8L"
                className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm"
              />
            </div>

            {/* Kategori & Satuan Dropdown Seragam */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-muted">
                  Kategori *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm"
                >
                  {categoryOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Kategori Lainnya...</option>
                </select>
                {category === "__CUSTOM__" && (
                  <input
                    type="text"
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    placeholder="Tulis nama kategori baru"
                    className="w-full rounded-xl bg-canvas border border-line px-3 py-1.5 text-xs"
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-muted">
                  Satuan *
                </label>
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm"
                >
                  {unitOptions.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Satuan Lainnya...</option>
                </select>
                {unit === "__CUSTOM__" && (
                  <input
                    type="text"
                    value={customUnit}
                    onChange={(e) => setCustomUnit(e.target.value)}
                    placeholder="Tulis satuan baru"
                    className="w-full rounded-xl bg-canvas border border-line px-3 py-1.5 text-xs"
                  />
                )}
              </div>
            </div>

            {/* Harga Beli & Harga Jual (Angka 0 bisa dihapus bebas) */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-muted mb-1">
                  Harga Beli / Modal (Rp)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={buypriceStr}
                  onChange={(e) => setBuypriceStr(sanitizeDigits(e.target.value))}
                  placeholder="0"
                  className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted mb-1">
                  Harga Jual (Rp) *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={sellpriceStr}
                  onChange={(e) => setSellpriceStr(sanitizeDigits(e.target.value))}
                  placeholder="0"
                  className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            {/* Stok Awal & Batas Menipis */}
            <div className="grid grid-cols-2 gap-3">
              {!isEdit && (
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1">
                    Stok Masuk Awal
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={stockStr}
                    onChange={(e) => setStockStr(sanitizeDigits(e.target.value))}
                    placeholder="0"
                    className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm font-mono"
                  />
                </div>
              )}
              <div className={isEdit ? "col-span-2" : ""}>
                <label className="block text-xs font-semibold text-muted mb-1">
                  Batas Peringatan Menipis
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={minstockStr}
                  onChange={(e) => setMinstockStr(sanitizeDigits(e.target.value))}
                  placeholder="5"
                  className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            {!isEdit && Number(stockStr || 0) > 0 && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1">
                    Supplier (Opsional)
                  </label>
                  <input
                    type="text"
                    value={supplier}
                    onChange={(e) => setSupplier(e.target.value)}
                    placeholder="Nama toko/sales"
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
                    placeholder="Keterangan"
                    className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            {/* 1. Foto Produk */}
            <div className="rounded-xl border border-line bg-canvas p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-muted">
                  1. Foto Produk (Otomatis ke Google Drive)
                </span>
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand text-brand-fg text-xs font-semibold hover:opacity-90">
                  {uploadingProductPhoto ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Mengunggah...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Foto Produk</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingProductPhoto}
                    onChange={handleProductPhotoUpload}
                  />
                </label>
              </div>

              <div className="flex items-center gap-3">
                {photourl ? (
                  <img
                    src={photourl}
                    alt="Preview Produk"
                    className="w-12 h-12 rounded-lg object-cover border border-line shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-lg bg-elevated border border-line flex items-center justify-center shrink-0">
                    <ImageIcon className="w-5 h-5 text-muted" />
                  </div>
                )}
                <input
                  type="url"
                  value={photourl}
                  onChange={(e) => setPhotourl(e.target.value)}
                  placeholder="Link foto produk Google Drive..."
                  className="flex-1 rounded-lg bg-surface border border-line px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            {/* 2. Foto Tempat Penyimpanan / Rak */}
            <div className="rounded-xl border border-line bg-canvas p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-muted">
                  2. Foto Tempat Penyimpanan / Rak (Google Drive)
                </span>
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-white text-xs font-semibold hover:opacity-90">
                  {uploadingLocationPhoto ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Mengunggah...</span>
                    </>
                  ) : (
                    <>
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Upload Foto Rak</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingLocationPhoto}
                    onChange={handleLocationPhotoUpload}
                  />
                </label>
              </div>

              <div className="flex items-center gap-3">
                {locationphotourl ? (
                  <img
                    src={locationphotourl}
                    alt="Preview Penyimpanan"
                    className="w-12 h-12 rounded-lg object-cover border border-line shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-lg bg-elevated border border-line flex items-center justify-center shrink-0">
                    <MapPin className="w-5 h-5 text-muted" />
                  </div>
                )}
                <input
                  type="url"
                  value={locationphotourl}
                  onChange={(e) => setLocationphotourl(e.target.value)}
                  placeholder="Link foto tempat penyimpanan Google Drive..."
                  className="flex-1 rounded-lg bg-surface border border-line px-2.5 py-1.5 text-xs"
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
                disabled={
                  saving || uploadingProductPhoto || uploadingLocationPhoto
                }
                className="px-5 py-2 rounded-xl bg-brand text-brand-fg text-sm font-semibold hover:opacity-90 disabled:opacity-50"
              >
                {saving
                  ? "Menyimpan..."
                  : isEdit
                  ? "Simpan Perubahan"
                  : "Simpan Barang"}
              </button>
            </div>
          </form>
        </div>
      </div>

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={(code) => {
          setBarcode(code);
          showToast(`Barcode terbaca: ${code}`, "success");
          setTimeout(() => nameInputRef.current?.focus(), 60);
        }}
      />
    </>
  );
}
