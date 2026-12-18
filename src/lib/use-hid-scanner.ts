"use client";

import { useEffect, useRef } from "react";

export function playScannerBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 1280;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
  } catch {
    // ignore audio errors
  }
}

interface UseHidScannerOptions {
  enabled: boolean;
  onScan: (code: string) => void;
  /** ID input pencarian/barcode khusus jika ingin juga dipicu saat tekan Enter */
  targetInputId?: string;
}

/**
 * Listener global untuk alat scanner barcode fisik (USB / Bluetooth HID ala kasir minimarket).
 * Menangkap ketikan cepat scanner meskipun pengguna belum mengklik kolom pencarian.
 */
export function useHidScanner({
  enabled,
  onScan,
  targetInputId,
}: UseHidScannerOptions) {
  const bufferRef = useRef("");
  const lastKeyTimeRef = useRef(0);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTargetInput = Boolean(targetInputId && target?.id === targetInputId);
      const isOtherInput =
        !isTargetInput &&
        Boolean(
          target &&
            (target.tagName === "INPUT" ||
              target.tagName === "TEXTAREA" ||
              target.tagName === "SELECT" ||
              target.isContentEditable)
        );

      if (isOtherInput) return;

      const now = Date.now();

      if (e.key === "Enter" || e.key === "Tab") {
        if (isTargetInput && target instanceof HTMLInputElement) {
          const val = target.value.trim();
          if (val.length >= 2 && e.key === "Enter") {
            e.preventDefault();
            bufferRef.current = "";
            playScannerBeep();
            onScanRef.current(val);
            return;
          }
        }
        if (!isTargetInput && bufferRef.current.length >= 3) {
          e.preventDefault();
          const code = bufferRef.current.trim();
          bufferRef.current = "";
          if (code) {
            playScannerBeep();
            onScanRef.current(code);
          }
        }
        return;
      }

      if (!isTargetInput && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (now - lastKeyTimeRef.current > 180) {
          bufferRef.current = "";
        }
        bufferRef.current += e.key;
        lastKeyTimeRef.current = now;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled, targetInputId]);
}
