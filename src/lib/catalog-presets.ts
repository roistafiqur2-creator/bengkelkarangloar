export const DEFAULT_CATEGORIES = [
  "Oli & Pelumas",
  "Ban & Dalam",
  "Kampas & Rem",
  "Busi & Kelistrikan",
  "Filter & Karburator",
  "Rantai & Gear",
  "Vanbelt & Roller",
  "Aki & Lampu",
  "Baut & Mur",
  "Cairan & Parfum",
  "Sparepart Lainnya",
] as const;

export const DEFAULT_UNITS = [
  "Pcs",
  "Botol",
  "Kaleng",
  "Set",
  "Pasang",
  "Dus",
  "Liter",
  "Meter",
  "Pack",
] as const;

export function mergeCategoryOptions(existingFromDb: string[]): string[] {
  const set = new Set<string>(DEFAULT_CATEGORIES);
  for (const cat of existingFromDb) {
    const clean = cat.trim();
    if (clean) set.add(clean);
  }
  return Array.from(set);
}
