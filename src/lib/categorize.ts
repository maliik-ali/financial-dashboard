import { round2 } from "@/lib/money";

/** Standard Familienkasse split: Kindergeld €1,036 + Kinderzuschlag €951 = €1,987. */
export const KINDERGELD = 1036;
export const KINDERZUSCHLAG = 951;
export const FAMILIENKASSE_TOTAL = KINDERGELD + KINDERZUSCHLAG;

export type RawTransaction = {
  date: string;
  counterparty: string;
  description: string;
  bookingType: string;
  amount: number;
  mergedCount: number;
  accountName: string;
};

export type ClassifiedLeg = {
  categorySlug: string;
  name: string;
  amount: number;
  counterparty: string;
  description: string;
  needsReview: boolean;
  flags: string[];
};

const BRANDS = [
  "lidl",
  "aldi",
  "edeka",
  "rewe",
  "müller",
  "muller",
  "netto",
  "penny",
  "kaufland",
  "khan",
  "pathan",
  "shell",
  "aral",
  "amazon",
  "vodafone",
  "easypark",
];

export function merchantKey(counterparty: string, description: string) {
  const text = `${counterparty} ${description}`.toLowerCase();
  for (const brand of BRANDS) {
    if (text.includes(brand)) return brand;
  }
  return counterparty
    .toLowerCase()
    .replace(/[^a-z0-9äöüß]+/gi, " ")
    .trim()
    .slice(0, 40);
}

export function isInternalTransfer(text: string) {
  const normalized = text.toLowerCase().replace(/\s+/g, " ");
  if (
    /\b(an|von|to|from|auf|nach)\s+(?:space\s+|n26\s+)?["']?(savings|business(?:\s+account)?|personal(?:\s+account)?|main(?:\s+account)?)["']?\b/.test(
      normalized,
    )
  ) {
    return true;
  }
  return /\b(space transfer|umbuchung zwischen|zwischen eigenen|eigenes konto)\b/.test(normalized);
}

/** Store label on the grocery list. Aldi, Lidl, Rewe and Edeka stay separate. */
export function groceryStoreName(text: string) {
  const value = text.toLowerCase();
  if (/hak\s*verdi/.test(value)) return "Hak Verdi";
  if (/\b(khan|pathan)\b/.test(value)) return "Pathan";
  if (/\blidl\b/.test(value)) return "Lidl";
  if (/\baldi\b/.test(value)) return "Aldi";
  if (/\brewe\b/.test(value)) return "Rewe";
  if (/e-?\s*center|\bedeka\b/.test(value)) return "Edeka";
  if (/müller|mueller|\bmuller\b/.test(value)) return "Muller";
  if (/\bveit\b/.test(value)) return "Veit";
  if (/\boffice\b/.test(value)) return "Office";
  if (/bars\s*&\s*restaurants|restaurant|imbiss|lieferando|\bwolt\b|uber\s*eats|mcdonald|burger\s*king|\bpizza\b|\bcaf[eé]\b|starbucks|döner|doener|kebab|tombik|bäckerei|baeckerei/.test(value)) {
    return "Outing";
  }
  return null;
}

export function isAtm(text: string) {
  return /\b(bargeldabhebung|bargeldauszahlung|geldautomat|\batm\b|cash withdrawal)\b/i.test(text);
}

function near(amount: number, target: number) {
  return Math.abs(Math.abs(amount) - target) < 0.02;
}

function leg(
  tx: RawTransaction,
  categorySlug: string,
  name: string,
  needsReview: boolean,
  flags: string[],
  amount = tx.amount,
  description = tx.description,
): ClassifiedLeg {
  return {
    categorySlug,
    name,
    amount: round2(amount),
    counterparty: tx.counterparty,
    description,
    needsReview,
    flags,
  };
}

function freelanceName(tx: RawTransaction) {
  const blob = `${tx.counterparty} ${tx.description}`;
  if (/lsat/i.test(blob)) return "LSAT Project";
  const description = tx.description.replace(/\b(gutschrift|payment|payout|überweisung|uberweisung)\b/gi, "").trim();
  if (description.length >= 3) return description;
  if (tx.counterparty && !/paypal|payoneer|toptal|stripe|upwork/i.test(tx.counterparty)) return tx.counterparty;
  return "Freelance";
}

function splitFamilienkasse(tx: RawTransaction): ClassifiedLeg[] {
  const party = tx.counterparty || "Familienkasse";
  if (tx.amount > 0 && near(tx.amount, FAMILIENKASSE_TOTAL)) {
    const note = `Split from Familienkasse credit of ${tx.amount.toFixed(2)} EUR`;
    return [
      {
        categorySlug: "kindergeld",
        name: "KinderGeld",
        amount: KINDERGELD,
        counterparty: party,
        description: note,
        needsReview: false,
        flags: ["split"],
      },
      {
        categorySlug: "kinderzuschlag",
        name: "Kinderzuschlag",
        amount: KINDERZUSCHLAG,
        counterparty: party,
        description: note,
        needsReview: false,
        flags: ["split"],
      },
    ];
  }
  if (tx.amount > 0 && near(tx.amount, KINDERGELD)) {
    return [{ categorySlug: "kindergeld", name: "KinderGeld", amount: round2(tx.amount), counterparty: party, description: tx.description, needsReview: false, flags: [] }];
  }
  if (tx.amount > 0 && near(tx.amount, KINDERZUSCHLAG)) {
    return [{ categorySlug: "kinderzuschlag", name: "Kinderzuschlag", amount: round2(tx.amount), counterparty: party, description: tx.description, needsReview: false, flags: [] }];
  }
  return [
    leg(
      tx,
      tx.amount > 0 ? "other-income" : "one-time",
      "Familienkasse",
      true,
      [],
    ),
  ];
}

function carName(text: string, counterparty: string) {
  if (/easypark|parking|parkhaus|apcoa|q-park/i.test(text)) return "Parking";
  if (/\bkfz\b|\bhuk\b|versicherung/i.test(text)) return "Insurance";
  if (/diesel|benzin|shell|aral|tankstelle|esso/i.test(text)) return "Diesel";
  return counterparty || "Car";
}

function shoppingName(text: string, counterparty: string) {
  if (/amazon/i.test(text)) return "Amazon";
  if (/zalando/i.test(text)) return "Zalando";
  if (/ikea/i.test(text)) return "IKEA";
  return counterparty || "Shopping";
}

function classifyIncome(tx: RawTransaction, text: string): ClassifiedLeg {
  if (/service-?\s*haus/i.test(text)) return leg(tx, "salary", "Salary", true, []);
  if (/agentur für arbeit|agentur fur arbeit|bundesagentur|\balg\s*1\b|arbeitslosengeld/i.test(text)) {
    return leg(tx, "alg1", "ALG 1", false, []);
  }
  if (/\bklarna\b/i.test(text)) return leg(tx, "klarna", "Klarna", false, []);
  if (/paypal|payoneer|toptal|upwork/i.test(text)) return leg(tx, "freelance", freelanceName(tx), false, []);
  if (/\bstripe\b/i.test(text) && tx.amount > 0) return leg(tx, "freelance", freelanceName(tx), false, []);
  return leg(tx, "other-income", tx.counterparty || "Income", true, []);
}

function classifyExpense(tx: RawTransaction, text: string): ClassifiedLeg {
  if (/gwg|wohnungs-?\s*und\s+gewerbebau/i.test(text)) {
    if (near(tx.amount, 90)) return leg(tx, "garage", "Garage Rent Stuttgart", false, []);
    return leg(tx, "rent", "Apartment Rent Stuttgart", false, []);
  }
  if (/roland|rolland/i.test(text)) return leg(tx, "autodebit", "Rolland Legal insurance", false, []);
  if (/vattenfall/i.test(text)) return leg(tx, "autodebit", "Vattenfall", false, []);
  if (/ssb\b|logpay|train ticket/i.test(text)) return leg(tx, "autodebit", "Train Ticket", true, []);
  if (/\b(deutsche bahn|db vertrieb|flixbus|booking\.com|airbnb|ryanair|lufthansa|eurowings)\b|\bhotel\b/i.test(text)) {
    return leg(tx, "tour", tx.counterparty || "Tour", false, []);
  }
  if (/mietforderung|warmmiete|\bmiete\b|\brent\b/i.test(text)) return leg(tx, "rent", "Rent", false, []);
  if (/garage|stellplatz|tiefgarage/i.test(text)) return leg(tx, "garage", "Garage", false, []);
  if (/\baok\b|krankenversicherung/i.test(text)) return leg(tx, "aok", "AOK", false, []);
  if (/ott?onova/i.test(text)) return leg(tx, "autodebit", "Ottonova Insurance", false, []);
  if (/taschengeld|pocket money/i.test(text)) return leg(tx, "pocket-money", "Sam Pocket Money", false, []);
  if (/\bo2\b|iphone internet/i.test(text)) return leg(tx, "internet", "O2 iPhone internet", false, []);
  if (/internet|festnetz|\bdsl\b|kabelinternet/i.test(text) && !/mobilfunk/i.test(text)) {
    return leg(tx, "internet", "Internet", false, []);
  }
  if (/vodafone/i.test(text)) return leg(tx, "vodafone", "VodaFone", false, []);
  const store = groceryStoreName(text);
  if (store) return leg(tx, "grocery", store, false, []);
  if (/\b(shell|aral|esso|avia|tankstelle|diesel|benzin|easypark|parkhaus|apcoa|q-park|kfz|huk)\b|parking|mastercard\s*[•·]\s*auto/i.test(text)) {
    return leg(tx, "car", carName(text, tx.counterparty), false, []);
  }
  if (/grok|\bx\.?ai\b|anthropic/i.test(text)) return leg(tx, "business", /anthropic/i.test(text) ? "Anthropic" : "Grok xAI", false, []);
  if (/name-?cheap|ionos|\bveed\b|capcut/i.test(text)) return leg(tx, "business", tx.counterparty || "Business", false, []);
  if (/stripe/i.test(text)) return leg(tx, "business", "Stripe fees", false, []);
  if (/amazon|zalando|\botto\b|ikea|mediamarkt|saturn|about you|h&m|h_m|primark|\bzara\b|pepco|\btedi\b|euroshop/i.test(text)) {
    return leg(tx, "shopping", shoppingName(text, tx.counterparty), false, []);
  }
  return leg(tx, "one-time", tx.counterparty || "One-time", true, []);
}

export function categorizeTransaction(tx: RawTransaction): ClassifiedLeg[] {
  const text = `${tx.counterparty} ${tx.description} ${tx.bookingType}`;
  if (isInternalTransfer(text)) {
    return [leg(tx, "transfer", "Transfer", false, ["transfer"])];
  }
  if (isAtm(text)) {
    const amount = tx.amount > 0 ? -Math.abs(tx.amount) : tx.amount;
    return [leg(tx, "cash-unclassified", "Cash withdrawal", true, ["cash"], amount)];
  }
  if (/familienkasse|familien\s*kasse/i.test(text)) return splitFamilienkasse(tx);
  if (tx.amount > 0) return [classifyIncome(tx, text)];
  return [classifyExpense(tx, text)];
}

/**
 * Same-day merge is for grocery stores only (several small Lidl receipts become one line).
 * Autodebits, shopping, fuel, business and income rows are never merged, so GWG rent and
 * GWG garage, or two separate Amazon orders, stay distinct.
 */
export function canMergeMerchant(tx: RawTransaction) {
  if (tx.amount >= 0) return false;
  const text = `${tx.counterparty} ${tx.description} ${tx.bookingType}`;
  if (isInternalTransfer(text) || isAtm(text) || /familienkasse|familien\s*kasse|gwg|roland|rolland|vattenfall/i.test(text)) return false;
  const [first] = categorizeTransaction(tx);
  return first?.categorySlug === "grocery" && merchantKey(tx.counterparty, tx.description).length >= 3;
}

export function mergeSameDay(rows: RawTransaction[]) {
  const groups = new Map<string, RawTransaction[]>();
  const order: string[] = [];
  rows.forEach((row, index) => {
    const key = canMergeMerchant(row)
      ? `${row.accountName}|${row.date}|${merchantKey(row.counterparty, row.description)}|${Math.sign(row.amount) || 0}`
      : `solo|${index}`;
    if (!groups.has(key)) {
      groups.set(key, []);
      order.push(key);
    }
    groups.get(key)?.push(row);
  });

  return order.map((key) => {
    const group = groups.get(key) ?? [];
    if (group.length === 1) return group[0];
    const [first, ...rest] = group;
    return {
      ...first,
      amount: round2(group.reduce((sum, row) => sum + row.amount, 0)),
      description: [first.description, ...rest.map((row) => row.description)].filter(Boolean).join(" + "),
      mergedCount: group.reduce((sum, row) => sum + (row.mergedCount || 1), 0),
    };
  });
}
