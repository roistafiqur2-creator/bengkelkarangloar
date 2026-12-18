"use client";

import React, { useState } from "react";
import { Printer, Bluetooth, Share2, X, CheckCircle2 } from "lucide-react";
import { formatDateID, formatRupiah } from "@/lib/format";
import {
  buildReceiptPlainText,
  printThermalBluetooth58mm,
  ReceiptPrintPayload,
} from "@/lib/thermal-printer";
import { useApp } from "./AppContext";

interface ReceiptModalProps {
  receipt: ReceiptPrintPayload | null;
  onClose: () => void;
}

export function ReceiptModal({ receipt, onClose }: ReceiptModalProps) {
  const { showToast } = useApp();
  const [printingBt, setPrintingBt] = useState(false);

  if (!receipt) return null;

  const handlePrintBluetooth = async () => {
    setPrintingBt(true);
    try {
      const printerName = await printThermalBluetooth58mm(receipt);
      showToast(`Nota berhasil dicetak ke ${printerName}.`, "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal mencetak via Bluetooth.",
        "error"
      );
    } finally {
      setPrintingBt(false);
    }
  };

  const handlePrintBrowser = () => {
    window.print();
  };

  const handleShareText = async () => {
    const text = buildReceiptPlainText(receipt);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Nota ${receipt.invoiceno}`,
          text,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast("Teks struk disalin! Siap ditempel ke WhatsApp.", "success");
    } catch {
      showToast("Tidak dapat menyalin teks struk.", "error");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-md bg-surface border border-line rounded-2xl shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-4 py-3 border-b border-line">
          <div className="flex items-center gap-2 font-bold text-sm text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            <span>Nota Transaksi — {receipt.invoiceno}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-elevated hover:opacity-80"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Preview Struk 58mm (juga dipakai sebagai target @media print) */}
          <div
            id="thermal-print-area"
            className="mx-auto max-w-[260px] bg-[#FFFDF8] text-[#111827] border border-dashed border-stone-400 rounded-lg p-3 font-mono text-[11px] leading-snug shadow-inner"
          >
            <div className="text-center font-bold uppercase text-xs">
              {receipt.shop?.shopname || "BENGKEL KARANG LOAR"}
            </div>
            {receipt.shop?.shopaddress && (
              <div className="text-center text-[10px]">
                {receipt.shop.shopaddress}
              </div>
            )}
            {receipt.shop?.shopphone && (
              <div className="text-center text-[10px]">
                Telp: {receipt.shop.shopphone}
              </div>
            )}

            <div className="border-t border-dashed border-stone-400 my-2" />
            <div className="flex justify-between">
              <span>Nota</span>
              <span className="font-semibold">{receipt.invoiceno}</span>
            </div>
            <div className="flex justify-between">
              <span>Tgl</span>
              <span>{formatDateID(receipt.createdat)}</span>
            </div>
            <div className="flex justify-between">
              <span>Kasir</span>
              <span>{receipt.cashiername}</span>
            </div>
            <div className="flex justify-between">
              <span>Bayar</span>
              <span>{receipt.paymentmethod}</span>
            </div>
            <div className="border-t border-dashed border-stone-400 my-2" />

            <div className="space-y-1.5">
              {receipt.items.map((item, idx) => (
                <div key={idx}>
                  <div className="font-semibold">{item.productname}</div>
                  <div className="flex justify-between">
                    <span>
                      {item.qty} x {item.sellprice.toLocaleString("id-ID")}
                    </span>
                    <span>{item.subtotal.toLocaleString("id-ID")}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-dashed border-stone-400 my-2" />
            <div className="flex justify-between font-bold text-xs">
              <span>TOTAL</span>
              <span>{formatRupiah(receipt.totalamount)}</span>
            </div>
            <div className="flex justify-between">
              <span>BAYAR</span>
              <span>{formatRupiah(receipt.paidamount)}</span>
            </div>
            <div className="flex justify-between">
              <span>KEMBALI</span>
              <span>{formatRupiah(receipt.changeamount)}</span>
            </div>
            <div className="border-t border-dashed border-stone-400 my-2" />
            <div className="text-center text-[10px]">
              {receipt.shop?.receiptfooter || "Terima kasih atas kunjungan Anda!"}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              disabled={printingBt}
              onClick={handlePrintBluetooth}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-brand text-brand-fg font-semibold text-sm hover:opacity-90 disabled:opacity-50"
            >
              <Bluetooth className="w-4 h-4" />
              <span>
                {printingBt
                  ? "Mengirim ke Printer..."
                  : "Cetak Thermal 58mm (Bluetooth)"}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handlePrintBrowser}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-elevated border border-line text-xs font-semibold hover:opacity-85"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak / PDF 58mm</span>
              </button>
              <button
                type="button"
                onClick={handleShareText}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-elevated border border-line text-xs font-semibold hover:opacity-85"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Kirim / Salin WA</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
