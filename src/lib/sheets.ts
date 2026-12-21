export type SheetKind = "renters" | "vehicles" | "payments" | "expenses";

export type SheetTable = { headers: string[]; rows: string[][] };

export type SheetField = { key: string; label: string; required?: boolean };

export const SHEET_FIELDS: Record<SheetKind, SheetField[]> = {
  renters: [
    { key: "name", label: "Name", required: true },
    { key: "phone", label: "Phone" },
    { key: "email", label: "Email" },
    { key: "llc", label: "Company" },
    { key: "plate", label: "Plate" },
    { key: "year", label: "Year" },
    { key: "make", label: "Make" },
    { key: "model", label: "Model" },
    { key: "vin", label: "VIN" },
    { key: "weekly", label: "Weekly rent" },
    { key: "leaseStart", label: "Lease start" },
    { key: "leaseEnd", label: "Lease end" },
    { key: "notes", label: "Notes" },
  ],
  vehicles: [
    { key: "year", label: "Year" },
    { key: "make", label: "Make", required: true },
    { key: "model", label: "Model" },
    { key: "plate", label: "Plate" },
    { key: "vin", label: "VIN" },
    { key: "weekly", label: "Weekly rent" },
    { key: "llc", label: "Company" },
    { key: "status", label: "Status" },
  ],
  payments: [
    { key: "name", label: "Renter" },
    { key: "phone", label: "Phone" },
    { key: "week", label: "Week", required: true },
    { key: "month", label: "Month" },
    { key: "year", label: "Year" },
    { key: "amount", label: "Amount", required: true },
    { key: "paidOn", label: "Paid on" },
    { key: "note", label: "Note" },
  ],
  expenses: [
    { key: "date", label: "Date", required: true },
    { key: "category", label: "Category" },
    { key: "amount", label: "Amount", required: true },
    { key: "note", label: "Note" },
    { key: "plate", label: "Plate" },
    { key: "llc", label: "Company" },
  ],
};

const ALIASES: Record<string, string[]> = {
  name: ["name", "renter", "driver", "customer", "full name"],
  phone: ["phone", "cell", "mobile", "tel"],
  email: ["email", "e-mail"],
  llc: ["llc", "company", "entity"],
  plate: ["plate", "tag", "license plate"],
  vin: ["vin"],
  year: ["year"],
  make: ["make"],
  model: ["model"],
  weekly: ["weekly", "weekly rate", "weekly rent", "rate", "rent"],
  leaseStart: ["lease start", "start date", "start"],
  leaseEnd: ["lease end", "end date", "end"],
  notes: ["notes", "note", "comments"],
  note: ["note", "notes", "memo"],
  status: ["status"],
  week: ["week", "wk"],
  month: ["month"],
  amount: ["amount", "paid", "payment", "total"],
  paidOn: ["paid on", "date paid", "paid date", "date"],
  date: ["date", "spent on"],
  category: ["category", "type", "expense"],
};

export function parseSheetUrl(input: string): { id: string; gid: string } | null {
  const trimmed = input.trim();
  const id = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]{10,})/)?.[1];
  if (!id) return null;
  const gid = trimmed.match(/[?&#]gid=(\d+)/)?.[1] ?? "0";
  return { id, gid };
}

export function parseTable(text: string): SheetTable {
  const cleaned = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const sample = cleaned.slice(0, 4000);
  const delim = (sample.match(/\t/g) ?? []).length > (sample.match(/,/g) ?? []).length ? "\t" : ",";
  const rows: string[][] = [];
  let cell = "";
  let row: string[] = [];
  let quoted = false;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (quoted) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') {
      quoted = true;
      continue;
    }
    if (ch === delim) {
      row.push(cell.trim());
      cell = "";
      continue;
    }
    if (ch === "\n") {
      row.push(cell.trim());
      cell = "";
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      continue;
    }
    cell += ch;
  }
  row.push(cell.trim());
  if (row.some((c) => c !== "")) rows.push(row);
  if (rows.length === 0) return { headers: [], rows: [] };
  const width = Math.max(...rows.map((r) => r.length));
  const headers = rows[0].map((h, i) => h || `Column ${i + 1}`);
  while (headers.length < width) headers.push(`Column ${headers.length + 1}`);
  const body = rows.slice(1).map((r) => {
    const next = r.slice();
    while (next.length < headers.length) next.push("");
    return next;
  });
  return { headers, rows: body };
}

function norm(value: string) {
  return value.toLowerCase().replace(/[_/]+/g, " ").replace(/\s+/g, " ").trim();
}

export function guessMap(headers: string[], kind: SheetKind): Record<string, number> {
  const map: Record<string, number> = {};
  const used = new Set<number>();
  for (const field of SHEET_FIELDS[kind]) {
    const aliases = ALIASES[field.key] ?? [field.key];
    const index = headers.findIndex((header, i) => {
      if (used.has(i)) return false;
      const h = norm(header);
      return aliases.some((alias) => h === alias || h.includes(alias));
    });
    map[field.key] = index;
    if (index >= 0) used.add(index);
  }
  return map;
}

export function cell(row: string[], map: Record<string, number>, key: string): string {
  const index = map[key];
  if (index === undefined || index < 0) return "";
  return row[index]?.trim() ?? "";
}
