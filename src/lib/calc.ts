import type { Books, Charge, Payment, Renter, Vehicle, WeekNum } from "./types";

export function todayIso(date = new Date()): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function usd(n: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    Number.isFinite(n) ? n : 0,
  );
}

export function phoneDigits(raw: string): string {
  const d = raw.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) return d.slice(1);
  return d;
}

export function phonePretty(raw: string): string {
  const n = phoneDigits(raw);
  if (n.length !== 10) return raw.trim();
  return `(${n.slice(0, 3)}) ${n.slice(3, 6)}-${n.slice(6)}`;
}

export function monthLabel(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

export function shiftMonth(year: number, month: number, delta: number) {
  const d = new Date(year, month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

export function isMonthClosed(year: number, month: number, today = new Date()): boolean {
  const ty = today.getFullYear();
  const tm = today.getMonth() + 1;
  return year < ty || (year === ty && month < tm);
}

export function dueWeeks(year: number, month: number, today = new Date()): number {
  const ty = today.getFullYear();
  const tm = today.getMonth() + 1;
  if (year < ty || (year === ty && month < tm)) return 4;
  if (year > ty || (year === ty && month > tm)) return 0;
  return Math.min(4, Math.ceil(today.getDate() / 7));
}

export type WeekTone = "paid" | "partial" | "late" | "due" | "future";

export function weekTone(
  week: number,
  due: number,
  monthClosed: boolean,
  paid: number,
  rate: number,
): WeekTone {
  if (rate > 0 && paid >= rate - 0.009) return "paid";
  if (week > due) return "future";
  if (paid > 0) return "partial";
  if (monthClosed || week < due) return "late";
  return "due";
}

export function carLabel(vehicle?: Vehicle | null): string {
  if (!vehicle) return "No car assigned";
  const name = `${vehicle.year || ""} ${vehicle.make} ${vehicle.model}`.trim();
  return vehicle.plate ? `${name} · ${vehicle.plate}` : name || "Car";
}

export function findPayment(
  payments: Payment[],
  renterId: string,
  year: number,
  month: number,
  week: WeekNum,
): Payment | undefined {
  return payments.find(
    (p) => p.renterId === renterId && p.year === year && p.month === month && p.week === week,
  );
}

export function rentCollected(payments: Payment[], renterId: string): number {
  return payments.filter((p) => p.renterId === renterId).reduce((s, p) => s + p.amount, 0);
}

export function chargeSettled(charge: Charge, side: "owner" | "renter"): boolean {
  if (side === "renter" && (!charge.renterOwes || charge.amount <= 0)) return true;
  const paid = side === "owner" ? charge.ownerPaidAmount : charge.renterPaidAmount;
  return charge.amount > 0 && paid >= charge.amount - 0.009;
}

export function weekOverlapsLease(renter: Renter, year: number, month: number, week: number): boolean {
  const lastDay = new Date(year, month, 0).getDate();
  const startDay = Math.min((week - 1) * 7 + 1, lastDay);
  const endDay = Math.min(week * 7, lastDay);
  const weekStart = `${year}-${String(month).padStart(2, "0")}-${String(startDay).padStart(2, "0")}`;
  const weekEnd = `${year}-${String(month).padStart(2, "0")}-${String(endDay).padStart(2, "0")}`;
  if (renter.leaseStart && renter.leaseStart > weekEnd) return false;
  if (renter.leaseEnd && renter.leaseEnd < weekStart) return false;
  return true;
}

export function openRentFor(
  renter: Renter,
  payments: Payment[],
  year: number,
  month: number,
  today = new Date(),
): number {
  const due = dueWeeks(year, month, today);
  const closed = isMonthClosed(year, month, today);
  let open = 0;
  for (let week = 1; week <= 4; week += 1) {
    if (!weekOverlapsLease(renter, year, month, week)) continue;
    const payment = findPayment(payments, renter.id, year, month, week as WeekNum);
    const paid = payment?.amount ?? 0;
    const tone = weekTone(week, due, closed, paid, renter.weeklyRate);
    if (tone === "late" || tone === "due" || tone === "partial") {
      open += Math.max(0, renter.weeklyRate - paid);
    }
  }
  return open;
}

export function owedByRenter(books: Books, renter: Renter, today = new Date()): number {
  const year = today.getFullYear();
  const month = today.getMonth() + 1;
  let owed = 0;
  for (const paymentMonth of monthsOwed(renter, today)) {
    owed += openRentFor(renter, books.payments, paymentMonth.year, paymentMonth.month, today);
  }
  if (!monthsOwed(renter, today).length) {
    owed += openRentFor(renter, books.payments, year, month, today);
  }
  for (const charge of books.charges) {
    if (charge.renterId !== renter.id || !charge.renterOwes) continue;
    owed += Math.max(0, charge.amount - charge.renterPaidAmount);
  }
  return owed;
}

function monthsOwed(renter: Renter, today: Date) {
  const end = { year: today.getFullYear(), month: today.getMonth() + 1 };
  if (!renter.leaseStart) return [end];
  const startDate = new Date(renter.leaseStart + "T12:00:00");
  if (Number.isNaN(startDate.getTime())) return [end];
  const months: { year: number; month: number }[] = [];
  let cursor = { year: startDate.getFullYear(), month: startDate.getMonth() + 1 };
  for (let i = 0; i < 36; i += 1) {
    months.push(cursor);
    if (cursor.year === end.year && cursor.month === end.month) break;
    cursor = shiftMonth(cursor.year, cursor.month, 1);
    if (cursor.year > end.year || (cursor.year === end.year && cursor.month > end.month)) break;
  }
  return months.length ? months : [end];
}

export function prettyDate(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso + "T12:00:00");
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function isoDate(value: string): string {
  const v = value.trim();
  if (!v) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  const m = v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (!m) return "";
  const year = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${year}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
}

export function markFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.trim().slice(0, 3).toUpperCase() || "CO";
}

export function money(value: string): number {
  const n = Number(String(value).replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}
