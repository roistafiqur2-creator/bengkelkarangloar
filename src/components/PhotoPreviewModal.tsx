"use client";

import React, { useEffect, useState } from "react";
import { Image as ImageIcon, MapPin, Package, X } from "lucide-react";
import { formatRupiah } from "@/lib/format";

export interface PhotoPreviewTarget {
  name: string;
  barcode: string;
  category?: string;
  unit?: string;
  stock?: number;
  sellprice?: number;
  photourl?: string;
  locationphotourl?: string;
}

interface PhotoPreviewModalProps {
  target: PhotoPreviewTarget | null;
  onClose: () => void;
}

export function PhotoPreviewModal({ target, onClose }: PhotoPreviewModalProps) {
  const [activeTab, setActiveTab] = useState<"product" | "location">("product");

  useEffect(() => {
    if (!target) return;
    if (target.photourl) {
      setActiveTab("product");
    } else if (target.locationphotourl) {
      setActiveTab("location");
    }
  }, [target]);

  if (!target) return null;

  const hasProduct = Boolean(target.photourl);
  const hasLocation = Boolean(target.locationphotourl);
  const activeUrl =
    activeTab === "product"
      ? target.photourl || target.locationphotourl
      : target.locationphotourl || target.photourl;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-surface border border-line rounded-2xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-line flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-bold text-sm sm:text-base truncate">
              {target.name}
            </h3>
            <div className="text-xs text-muted flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
              <span className="font-mono">{target.barcode}</span>
              {typeof target.sellprice === "number" && (
                <span>· {formatRupiah(target.sellprice)}</span>
              )}
              {typeof target.stock === "number" && (
                <span>
                  · Stok: {target.stock} {target.unit || "Pcs"}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-elevated hover:opacity-80 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Switcher Foto Produk & Foto Tempat Penyimpanan */}
        {(hasProduct || hasLocation) && (
          <div className="px-4 pt-3 flex gap-2">
            <button
              type="button"
              disabled={!hasProduct}
              onClick={() => setActiveTab("product")}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold border ${
                activeTab === "product"
                  ? "bg-brand text-brand-fg border-brand"
                  : "bg-canvas border-line text-muted hover:text-ink"
              } disabled:opacity-40`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Foto Produk</span>
            </button>
            <button
              type="button"
              disabled={!hasLocation}
              onClick={() => setActiveTab("location")}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold border ${
                activeTab === "location"
                  ? "bg-brand text-brand-fg border-brand"
                  : "bg-canvas border-line text-muted hover:text-ink"
              } disabled:opacity-40`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Tempat Penyimpanan</span>
            </button>
          </div>
        )}

        <div className="p-4">
          {activeUrl ? (
            <div className="rounded-xl bg-black/90 border border-line overflow-hidden flex items-center justify-center max-h-[65vh]">
              <img
                src={activeUrl}
                alt={
                  activeTab === "product"
                    ? `Foto ${target.name}`
                    : `Tempat penyimpanan ${target.name}`
                }
                className="max-h-[62vh] w-auto max-w-full object-contain"
              />
            </div>
          ) : (
            <div className="rounded-xl bg-canvas border border-line py-14 flex flex-col items-center justify-center text-muted gap-2">
              <ImageIcon className="w-8 h-8" />
              <span className="text-xs font-medium">
                Belum ada foto produk maupun foto tempat penyimpanan.
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
