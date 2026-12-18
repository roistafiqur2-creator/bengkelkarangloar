"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, Flashlight, ImagePlus, Loader2, X } from "lucide-react";
import { playScannerBeep } from "@/lib/use-hid-scanner";

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onScan: (code: string) => void;
  title?: string;
}

interface NativeBarcodeDetector {
  detect: (
    source: ImageBitmapSource
  ) => Promise<Array<{ rawValue?: string }>>;
}

interface NativeBarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
  getSupportedFormats?: () => Promise<string[]>;
}

interface Html5ScannerLike {
  getState?: () => number;
  stop: () => Promise<void>;
  clear: () => void;
}

const DESIRED_NATIVE_FORMATS = [
  "ean_13",
  "ean_8",
  "upc_a",
  "upc_e",
  "code_128",
  "code_39",
  "itf",
  "qr_code",
];

async function safeStopScanner(scanner: Html5ScannerLike | null): Promise<void> {
  if (!scanner) return;
  try {
    // State 2 = SCANNING, 3 = PAUSED di Html5QrcodeScannerState
    const state =
      typeof scanner.getState === "function" ? scanner.getState() : 2;
    if (state === 2 || state === 3) {
      await scanner.stop();
    }
  } catch {
    // abaikan error sinkron/asinkron jika kamera sudah berhenti
  }
  try {
    scanner.clear();
  } catch {
    // abaikan error clear DOM
  }
}

async function normalizePhotoForScan(file: File): Promise<File> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1600;
        let { width, height } = img;
        if (width <= maxDim && height <= maxDim) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) {
              resolve(file);
              return;
            }
            resolve(new File([blob], "scan.jpg", { type: "image/jpeg" }));
          },
          "image/jpeg",
          0.92
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export function BarcodeScannerModal({
  open,
  onClose,
  onScan,
  title = "Scan Barcode Pakai Kamera",
}: BarcodeScannerModalProps) {
  const [errorMsg, setErrorMsg] = useState("");
  const [modeLabel, setModeLabel] = useState("Menyiapkan kamera...");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [scanningFile, setScanningFile] = useState(false);
  const [usingNativeVideo, setUsingNativeVideo] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const handledRef = useRef(false);

  const onCloseRef = useRef(onClose);
  const onScanRef = useRef(onScan);
  onCloseRef.current = onClose;
  onScanRef.current = onScan;

  useEffect(() => {
    if (!open) return;

    handledRef.current = false;
    setErrorMsg("");
    setTorchSupported(false);
    setTorchOn(false);
    setUsingNativeVideo(false);
    setModeLabel("Menyiapkan kamera...");

    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafTimer: number | null = null;
    let html5Scanner: Html5ScannerLike | null = null;

    const finishWithCode = (raw: string) => {
      const code = raw.trim();
      if (!code || handledRef.current || cancelled) return;
      handledRef.current = true;
      playScannerBeep();
      try {
        onScanRef.current(code);
      } catch {
        // guard parent callback
      }
      onCloseRef.current();
    };

    const startScanner = async () => {
      try {
        const DetectorCtor = (
          window as unknown as {
            BarcodeDetector?: NativeBarcodeDetectorConstructor;
          }
        ).BarcodeDetector;

        let canUseNative = false;
        let nativeFormats = DESIRED_NATIVE_FORMATS;
        if (DetectorCtor) {
          if (typeof DetectorCtor.getSupportedFormats === "function") {
            const supported = await DetectorCtor.getSupportedFormats().catch(
              () => [] as string[]
            );
            const filtered = DESIRED_NATIVE_FORMATS.filter((f) =>
              supported.includes(f)
            );
            if (filtered.length > 0) {
              nativeFormats = filtered;
              canUseNative = true;
            }
          } else {
            canUseNative = true;
          }
        }

        if (
          canUseNative &&
          DetectorCtor &&
          navigator.mediaDevices?.getUserMedia
        ) {
          setUsingNativeVideo(true);
          setModeLabel("Kamera HD Aktif — Arahkan ke barcode");

          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: "environment" },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });

          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }

          const track = stream.getVideoTracks()[0];
          trackRef.current = track || null;

          if (track && typeof track.getCapabilities === "function") {
            try {
              const caps = track.getCapabilities() as MediaTrackCapabilities & {
                focusMode?: string[];
                torch?: boolean;
              };
              if (caps.torch) {
                setTorchSupported(true);
              }
              if (
                Array.isArray(caps.focusMode) &&
                caps.focusMode.includes("continuous")
              ) {
                await track.applyConstraints({
                  advanced: [
                    { focusMode: "continuous" } as MediaTrackConstraintSet,
                  ],
                });
              }
            } catch {
              // ignore unsupported track constraints
            }
          }

          const videoEl = videoRef.current;
          if (videoEl) {
            videoEl.srcObject = stream;
            await videoEl.play().catch(() => {});
          }

          const detector = new DetectorCtor({ formats: nativeFormats });
          const scanLoop = async () => {
            if (cancelled || handledRef.current) return;
            const el = videoRef.current;
            if (el && el.readyState >= 2 && el.videoWidth > 0) {
              try {
                const results = await detector.detect(el);
                const hit = results.find(
                  (r) => typeof r.rawValue === "string" && r.rawValue.trim()
                );
                if (hit?.rawValue) {
                  finishWithCode(hit.rawValue);
                  return;
                }
              } catch {
                // ignore single frame error
              }
            }
            rafTimer = window.setTimeout(scanLoop, 110);
          };

          rafTimer = window.setTimeout(scanLoop, 180);
          return;
        }

        // Fallback universal (termasuk iPhone Safari/Chrome iOS)
        setUsingNativeVideo(false);
        setModeLabel("Kamera Aktif — Arahkan ke barcode");

        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import(
          "html5-qrcode"
        );
        if (cancelled) return;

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
        });
        html5Scanner = scanner;

        await scanner.start(
          { facingMode: "environment" },
          {
            fps: 10,
          },
          (decodedText) => {
            if (handledRef.current || cancelled) return;
            const current = html5Scanner;
            html5Scanner = null;
            safeStopScanner(current).finally(() => {
              finishWithCode(decodedText);
            });
          },
          () => {
            // ignore miss frame
          }
        );
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof Error
              ? err.message
              : typeof err === "string"
              ? err
              : "Tidak dapat mengakses kamera live. Gunakan tombol Jepret Foto Barcode di bawah.";
          setErrorMsg(msg);
        }
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      if (rafTimer !== null) {
        clearTimeout(rafTimer);
      }
      if (stream) {
        try {
          stream.getTracks().forEach((t) => t.stop());
        } catch {
          // ignore
        }
      }
      trackRef.current = null;
      const toStop = html5Scanner;
      html5Scanner = null;
      void safeStopScanner(toStop);
    };
  }, [open]);

  const toggleTorch = async () => {
    const track = trackRef.current;
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // ignore if device rejects torch
    }
  };

  const handlePhotoCaptureScan = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const rawFile = e.target.files?.[0];
    e.target.value = "";
    if (!rawFile) return;

    setScanningFile(true);
    setErrorMsg("");
    try {
      const file = await normalizePhotoForScan(rawFile);

      const DetectorCtor = (
        window as unknown as {
          BarcodeDetector?: NativeBarcodeDetectorConstructor;
        }
      ).BarcodeDetector;

      if (DetectorCtor && typeof createImageBitmap === "function") {
        try {
          const bitmap = await createImageBitmap(file);
          const detector = new DetectorCtor({
            formats: DESIRED_NATIVE_FORMATS,
          });
          const hits = await detector.detect(bitmap);
          bitmap.close?.();
          const hit = hits.find((h) => h.rawValue && h.rawValue.trim());
          if (hit?.rawValue) {
            handledRef.current = true;
            playScannerBeep();
            onScanRef.current(hit.rawValue.trim());
            onCloseRef.current();
            return;
          }
        } catch {
          // lanjut ke fallback html5-qrcode
        }
      }

      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import(
        "html5-qrcode"
      );
      const fileScanner = new Html5Qrcode("kl-file-scan-helper", {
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
      });
      const res = await fileScanner.scanFileV2(file, false);
      try {
        fileScanner.clear();
      } catch {
        // ignore clear error
      }
      if (res?.decodedText) {
        handledRef.current = true;
        playScannerBeep();
        onScanRef.current(res.decodedText.trim());
        onCloseRef.current();
        return;
      }
      setErrorMsg(
        "Barcode belum terbaca dari foto. Pastikan garis barcode terlihat jelas, tidak silau, dan cukup dekat."
      );
    } catch {
      setErrorMsg(
        "Barcode belum terbaca dari foto. Coba foto ulang dengan posisi garis barcode lurus dan pencahayaan cukup."
      );
    } finally {
      setScanningFile(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-surface border border-line rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-line">
          <div className="flex items-center gap-2 font-bold text-sm">
            <Camera className="w-4 h-4 text-accent" />
            <span>{title}</span>
          </div>
          <div className="flex items-center gap-1.5">
            {torchSupported && (
              <button
                type="button"
                onClick={toggleTorch}
                title="Nyalakan Lampu Flash"
                className={`p-1.5 rounded-lg border ${
                  torchOn
                    ? "bg-amber-500 text-white border-amber-500"
                    : "bg-elevated border-line"
                }`}
              >
                <Flashlight className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-elevated hover:opacity-80"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3">
          {errorMsg && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-600 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          <div className="relative rounded-xl overflow-hidden bg-black min-h-[240px] flex items-center justify-center">
            {usingNativeVideo ? (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="w-full max-h-[320px] object-cover"
                />
                <div className="pointer-events-none absolute inset-x-8 top-1/2 -translate-y-1/2 h-24 border-2 border-amber-400/80 rounded-xl shadow-[0_0_0_9999px_rgba(0,0,0,0.28)]">
                  <div className="absolute inset-x-2 top-1/2 h-[2px] bg-rose-500/80" />
                </div>
              </>
            ) : (
              <div id="kl-camera-scanner-box" className="w-full" />
            )}
          </div>

          <div id="kl-file-scan-helper" className="hidden" />

          <div className="flex flex-col gap-2">
            <label className="cursor-pointer w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-brand text-brand-fg text-xs font-bold hover:opacity-90">
              {scanningFile ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Membaca Barcode dari Foto...</span>
                </>
              ) : (
                <>
                  <ImagePlus className="w-4 h-4" />
                  <span>Jepret Foto Barcode (Jika Kamera Live Blur)</span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                disabled={scanningFile}
                onChange={handlePhotoCaptureScan}
              />
            </label>

            <p className="text-[11px] text-muted text-center">
              {modeLabel}. Jarak ideal ±12–20 cm dengan cahaya cukup.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
