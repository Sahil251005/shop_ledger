import type { StoreType } from "./types";

export interface StorePreset {
  type: StoreType;
  labelEn: string;
  labelMr: string;
  defaultUnit: string;
  units: string[];
  categories: string[];
}

export const STORE_PRESETS: Record<StoreType, StorePreset> = {
  general: {
    type: "general",
    labelEn: "General store",
    labelMr: "किराणा / सर्वसाधारण",
    defaultUnit: "pcs",
    units: ["pcs", "kg", "g", "L", "ml", "pack", "box", "dozen", "m"],
    categories: ["General", "Grocery", "Household", "Other"],
  },
  grocery: {
    type: "grocery",
    labelEn: "Grocery / Kirana",
    labelMr: "किराणा",
    defaultUnit: "pcs",
    units: ["pcs", "kg", "g", "L", "ml", "pack", "dozen"],
    categories: ["Grains", "Oils", "Dairy", "Snacks", "Beverages", "Spices", "Household"],
  },
  clothing: {
    type: "clothing",
    labelEn: "Clothing / Apparel",
    labelMr: "कपडे",
    defaultUnit: "pcs",
    units: ["pcs", "set", "pair", "box"],
    categories: ["Men", "Women", "Kids", "Footwear", "Accessories"],
  },
  electronics: {
    type: "electronics",
    labelEn: "Electronics / Mobile",
    labelMr: "इलेक्ट्रॉनिक्स / मोबाइल",
    defaultUnit: "pcs",
    units: ["pcs", "box", "set"],
    categories: ["Mobile", "Audio", "Chargers", "Accessories", "Appliances"],
  },
  pharmacy: {
    type: "pharmacy",
    labelEn: "Pharmacy / Medical",
    labelMr: "औषध / वैद्यकीय",
    defaultUnit: "strip",
    units: ["strip", "bottle", "tube", "pcs", "box"],
    categories: ["Tablets", "Syrups", "Ointments", "Baby Care", "First Aid"],
  },
  salon: {
    type: "salon",
    labelEn: "Salon / Services",
    labelMr: "सलून / सेवा",
    defaultUnit: "service",
    units: ["service", "pcs", "set"],
    categories: ["Hair", "Skin", "Nails", "Services", "Products"],
  },
  restaurant: {
    type: "restaurant",
    labelEn: "Restaurant / Food",
    labelMr: "रेस्टॉरंट / खाद्य",
    defaultUnit: "plate",
    units: ["plate", "cup", "pcs", "box", "kg"],
    categories: ["Starters", "Main Course", "Beverages", "Desserts", "Combos"],
  },
  hardware: {
    type: "hardware",
    labelEn: "Hardware / Tools",
    labelMr: "हार्डवेअर / साधने",
    defaultUnit: "pcs",
    units: ["pcs", "kg", "g", "m", "box", "pack"],
    categories: ["Tools", "Paints", "Electrical", "Plumbing", "Fasteners"],
  },
  stationery: {
    type: "stationery",
    labelEn: "Stationery / Books",
    labelMr: "लेखनसाहित्य / पुस्तके",
    defaultUnit: "pcs",
    units: ["pcs", "pack", "box", "ream", "set"],
    categories: ["Pens", "Notebooks", "Paper", "Art", "Office"],
  },
};

export const STORE_TYPE_LIST: StoreType[] = [
  "grocery",
  "general",
  "clothing",
  "electronics",
  "pharmacy",
  "salon",
  "restaurant",
  "hardware",
  "stationery",
];

export function presetFor(type?: string | null): StorePreset {
  return STORE_PRESETS[(type as StoreType) ?? "general"] ?? STORE_PRESETS.general;
}

export function storeTypeLabel(type: string | null | undefined, lang: "en" | "mr"): string {
  const p = presetFor(type);
  return lang === "mr" ? p.labelMr : p.labelEn;
}
