export function formatRupiah(value: number): string {
  const num = Number.isFinite(value) ? Math.round(value) : 0;
  return "Rp " + num.toLocaleString("id-ID");
}

export function formatNumber(value: number): string {
  const num = Number.isFinite(value) ? Math.round(value) : 0;
  return num.toLocaleString("id-ID");
}

export function formatDateID(input: string | Date): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function getJakartaDateParts(): {
  year: string;
  month: string;
  day: string;
  ymd: string;
  ym: string;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find((p) => p.type === "year")?.value || "2026";
  const month = parts.find((p) => p.type === "month")?.value || "01";
  const day = parts.find((p) => p.type === "day")?.value || "01";

  return {
    year,
    month,
    day,
    ymd: year + month + day,
    ym: year + month,
  };
}

export function sanitizeString(val: unknown, maxLen = 200): string {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

export function sanitizeInt(val: unknown, fallback = 0): number {
  const n = typeof val === "number" ? val : Number(String(val || "").replace(/[^\d-]/g, ""));
  if (!Number.isFinite(n)) return fallback;
  return Math.round(n);
}
