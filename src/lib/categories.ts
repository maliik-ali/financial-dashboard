export type Kind = "income" | "expense" | "transfer" | "cash";

export type Category = {
  slug: string;
  name: string;
  section: string;
  kind: Kind;
  isRecurring: boolean;
  sortOrder: number;
};

/**
 * Sheet sections Malik already uses. Grocery is itemized (Edeka / Pathan / Outing)
 * and rolls up inside Autodebit. Internal N26 space transfers and unclassified
 * cash withdrawals stay out of income and expenses until he says otherwise.
 */
export const CATEGORIES: Category[] = [
  { slug: "rent", name: "Rent", section: "Autodebit", kind: "expense", isRecurring: true, sortOrder: 10 },
  { slug: "garage", name: "Garage", section: "Autodebit", kind: "expense", isRecurring: true, sortOrder: 20 },
  { slug: "aok", name: "AOK", section: "Autodebit", kind: "expense", isRecurring: true, sortOrder: 30 },
  { slug: "vodafone", name: "Vodafone", section: "Autodebit", kind: "expense", isRecurring: true, sortOrder: 40 },
  { slug: "internet", name: "Internet", section: "Autodebit", kind: "expense", isRecurring: true, sortOrder: 50 },
  { slug: "pocket-money", name: "Pocket Money", section: "Autodebit", kind: "expense", isRecurring: true, sortOrder: 60 },
  { slug: "grocery", name: "Grocery", section: "Autodebit", kind: "expense", isRecurring: true, sortOrder: 70 },
  { slug: "one-time", name: "One Time Bills/Payment", section: "One Time Bills/Payment", kind: "expense", isRecurring: false, sortOrder: 80 },
  { slug: "shopping", name: "Shopping", section: "Shopping", kind: "expense", isRecurring: false, sortOrder: 90 },
  { slug: "business", name: "Business Payments", section: "Business Payments", kind: "expense", isRecurring: false, sortOrder: 100 },
  { slug: "car", name: "Car", section: "Car", kind: "expense", isRecurring: false, sortOrder: 110 },
  { slug: "tour", name: "Tour/Outing", section: "Tour/Outing", kind: "expense", isRecurring: false, sortOrder: 120 },
  { slug: "kindergeld", name: "Kindergeld", section: "Income", kind: "income", isRecurring: true, sortOrder: 200 },
  { slug: "kinderzuschlag", name: "Kinderzuschlag", section: "Income", kind: "income", isRecurring: true, sortOrder: 210 },
  { slug: "alg1", name: "ALG 1", section: "Income", kind: "income", isRecurring: true, sortOrder: 220 },
  { slug: "freelance", name: "Freelance", section: "Income", kind: "income", isRecurring: false, sortOrder: 230 },
  { slug: "other-income", name: "Other income", section: "Income", kind: "income", isRecurring: false, sortOrder: 240 },
  { slug: "transfer", name: "Transfer", section: "Transfer", kind: "transfer", isRecurring: false, sortOrder: 300 },
  { slug: "cash-unclassified", name: "Cash (classify)", section: "Cash", kind: "cash", isRecurring: false, sortOrder: 310 },
  { slug: "cash-savings", name: "Cash savings", section: "Cash", kind: "cash", isRecurring: false, sortOrder: 320 },
  { slug: "cash-spending", name: "Cash spending", section: "Cash", kind: "cash", isRecurring: false, sortOrder: 330 },
];

export const SECTIONS = [
  "Income",
  "Autodebit",
  "One Time Bills/Payment",
  "Shopping",
  "Business Payments",
  "Car",
  "Tour/Outing",
  "Cash",
  "Transfer",
] as const;

/** Fixed autodebit amounts he quoted. Internet and pocket money are editable placeholders. */
export const DEFAULT_RECURRING: { name: string; amount: number; categorySlug: string }[] = [
  { name: "Rent", amount: 1338, categorySlug: "rent" },
  { name: "Garage", amount: 90, categorySlug: "garage" },
  { name: "AOK", amount: 403.7, categorySlug: "aok" },
  { name: "Vodafone", amount: 44.99, categorySlug: "vodafone" },
  { name: "Internet", amount: 39.99, categorySlug: "internet" },
  { name: "Pocket Money", amount: 50, categorySlug: "pocket-money" },
];

export function categoryBySlug(slug: string, categories: Category[] = CATEGORIES) {
  return categories.find((category) => category.slug === slug);
}

export function isKnownSlug(slug: string) {
  return CATEGORIES.some((category) => category.slug === slug);
}
