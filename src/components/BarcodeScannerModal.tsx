"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { playScannerBeep } from "@/lib/use-hid-scanner";

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onScan: (code: string) => void;
  title?: string;
}

export function BarcodeScannerModal({
  open,
  onClose,
  onScan,
  title = "Scan Barcode Pakai Kamera",
}: BarcodeScannerModalProps) {
  const [errorMsg, setErrorMsg] = useState("");
  const handledRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    handledRef.current = false;
    setErrorMsg("");

    let scannerInstance: {
      stop: () => Promise<void>;
      clear: () => void;
    } | null = null;
    let cancelled = false;

    const startScanner = async () => {
      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import(
          "html5-qrcode"
        );
        if (cancelled) return;

        // Aktifkan BarcodeDetector bawaan Chrome Android & dukung semua barcode 1D produk + QR
        const scanner = new Html5Qrcode("kl-camera-scanner-box", {
          verbose: false,
          formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.ITF,
            Html5QrcodeSupportedFormats.QR_CODE,
          ],
          experimentalFeatures: {
            useBarCodeDetectorIfSupported: true,
          },
        });
        scannerInstance = scanner;

        await scanner.start(
          { facingMode: "environment" },
          {
            fps: 15,
            qrbox: (viewfinderWidth, viewfinderHeight) => {
              const w = Math.min(300, Math.floor(viewfinderWidth * 0.85));
              const h = Math.min(160, Math.floor(viewfinderHeight * 0.55));
              return { width: Math.max(180, w), height: Math.max(110, h) };
            },
            videoConstraints: {
              facingMode: "environment",
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          },
          (decodedText) => {
            if (handledRef.current || cancelled) return;
            handledRef.current = true;
            playScannerBeep();
            const code = decodedText.trim();
            scanner
              .stop()
              .catch(() => {})
              .finally(() => {
                onScan(code);
                onClose();
              });
          },
          () => {
            // ignore frame decode miss
          }
        );
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof Error
              ? err.message
              : "Tidak dapat mengakses kamera. Pastikan izin kamera diizinkan dan dibuka lewat HTTPS.";
          setErrorMsg(msg);
        }
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      if (scannerInstance) {
        scannerInstance
          .stop()
          .then(() => scannerInstance?.clear())
          .catch(() => {});
      }
    };
  }, [open, onClose, onScan]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-surface border border-line rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-line">
          <div className="flex items-center gap-2 font-bold text-sm">
            <Camera className="w-4 h-4 text-accent" />
            <span>{title}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-elevated hover:opacity-80"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {errorMsg ? (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-600 dark:text-rose-300">
              {errorMsg}
            </div>
          ) : (
            <div
              id="kl-camera-scanner-box"
              className="w-full rounded-xl overflow-hidden bg-black min-h-[250px]"
            />
          )}
          <p className="text-xs text-muted text-center">
            Posisikan garis barcode kemasan di dalam kotak terang dengan jarak ±15 cm agar fokus kamera tajam.
          </p>
        </div>
      </div>
    </div>
  );
}
