"use client";

import React, { useEffect, useState } from "react";
import { Camera, Upload, X, Loader2, Image as ImageIcon } from "lucide-react";
import { compressImageToBase64 } from "@/lib/image-compress";
import { invalidateCache } from "@/lib/client-cache";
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
}

interface ProductFormModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  initialProduct?: EditableProduct | null;
}

const DEFAULT_FORM: EditableProduct = {
  barcode: "",
  name: "",
  category: "Sparepart",
  unit: "Pcs",
  buyprice: 0,
  sellprice: 0,
  stock: 0,
  minstock: 5,
  photourl: "",
};

export function ProductFormModal({
  open,
  onClose,
  onSaved,
  initialProduct,
}: ProductFormModalProps) {
  const { showToast } = useApp();
  const isEdit = Boolean(initialProduct?.id);

  const [form, setForm] = useState<EditableProduct>(DEFAULT_FORM);
  const [supplier, setSupplier] = useState("");
  const [notes, setNotes] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialProduct) {
      setForm({
        ...DEFAULT_FORM,
        ...initialProduct,
      });
    } else {
      setForm(DEFAULT_FORM);
      setSupplier("");
      setNotes("");
    }
  }, [open, initialProduct]);

  if (!open) return null;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const compressed = await compressImageToBase64(file);
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(compressed),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal upload foto ke Google Drive.");
      }
      setForm((prev) => ({ ...prev, photourl: data.url || "" }));
      showToast("Foto otomatis tersimpan di Google Drive!", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Upload foto gagal.",
        "error"
      );
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showToast("Nama barang wajib diisi.", "error");
      return;
    }
    if (form.sellprice <= 0) {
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
        barcode: String(form.barcode || "").trim(),
        name: String(form.name || "").trim(),
        category: String(form.category || "Sparepart").trim(),
        unit: String(form.unit || "Pcs").trim(),
        buyprice: Number(form.buyprice || 0),
        sellprice: Number(form.sellprice || 0),
        stock: Number(form.stock || 0),
        minstock: Number(form.minstock || 5),
        photourl: String(form.photourl || "").trim(),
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

          <form onSubmit={handleSubmit} className="p-4 space-y-3.5 max-h-[82vh] overflow-y-auto">
            {/* Barcode */}
            <div>
              <label className="block text-xs font-semibold text-muted mb-1">
                Kode / Barcode (kosongkan untuk kode otomatis BRG-...)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={form.barcode}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, barcode: e.target.value }))
                  }
                  placeholder="Scan atau ketik kode..."
                  className="flex-1 rounded-xl bg-canvas border border-line px-3 py-2 text-sm font-mono"
                />
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="px-3 py-2 rounded-xl bg-elevated border border-line text-xs font-semibold flex items-center gap-1.5 hover:opacity-85"
                >
                  <Camera className="w-4 h-4 text-accent" />
                  <span className="hidden sm:inline">Scan</span>
                </button>
              </div>
            </div>

            {/* Nama */}
            <div>
              <label className="block text-xs font-semibold text-muted mb-1">
                Nama Barang *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) =>
                  setForm((p) => ({ ...p, name: e.target.value }))
                }
                placeholder="Contoh: Oli Yamalube Matic 0.8L"
                className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm"
              />
            </div>

            {/* Kategori & Satuan */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-muted mb-1">
                  Kategori
                </label>
                <input
                  type="text"
                  value={form.category}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, category: e.target.value }))
                  }
                  placeholder="Oli / Ban / Kampas / Baut"
                  className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted mb-1">
                  Satuan
                </label>
                <input
                  type="text"
                  value={form.unit}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, unit: e.target.value }))
                  }
                  placeholder="Pcs / Botol / Set"
                  className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Harga Beli & Harga Jual */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-muted mb-1">
                  Harga Beli / Modal (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.buyprice ?? 0}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      buyprice: Math.max(0, Number(e.target.value || 0)),
                    }))
                  }
                  className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted mb-1">
                  Harga Jual (Rp) *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.sellprice || ""}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      sellprice: Math.max(0, Number(e.target.value || 0)),
                    }))
                  }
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
                    type="number"
                    min={0}
                    value={form.stock}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        stock: Math.max(0, Number(e.target.value || 0)),
                      }))
                    }
                    className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm font-mono"
                  />
                </div>
              )}
              <div className={isEdit ? "col-span-2" : ""}>
                <label className="block text-xs font-semibold text-muted mb-1">
                  Batas Peringatan Menipis
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.minstock}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      minstock: Math.max(0, Number(e.target.value || 0)),
                    }))
                  }
                  className="w-full rounded-xl bg-canvas border border-line px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            {!isEdit && form.stock > 0 && (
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

            {/* Foto Google Drive */}
            <div className="rounded-xl border border-line bg-canvas p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-muted">
                  Foto Barang (Otomatis ke Google Drive)
                </span>
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand text-brand-fg text-xs font-semibold hover:opacity-90">
                  {uploadingPhoto ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Mengunggah...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" />
                      <span>Pilih / Foto Kamera</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingPhoto}
                    onChange={handlePhotoUpload}
                  />
                </label>
              </div>

              <div className="flex items-center gap-3">
                {form.photourl ? (
                  <img
                    src={form.photourl}
                    alt="Preview"
                    className="w-14 h-14 rounded-lg object-cover border border-line shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-lg bg-elevated border border-line flex items-center justify-center shrink-0">
                    <ImageIcon className="w-5 h-5 text-muted" />
                  </div>
                )}
                <input
                  type="url"
                  value={form.photourl}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, photourl: e.target.value }))
                  }
                  placeholder="Link foto Google Drive terisi otomatis..."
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
                disabled={saving || uploadingPhoto}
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
        onScan={(code) => setForm((p) => ({ ...p, barcode: code }))}
      />
    </>
  );
}
