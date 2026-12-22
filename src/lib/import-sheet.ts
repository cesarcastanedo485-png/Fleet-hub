import { isoDate, money, phoneDigits } from "./calc";
import { loadBooks, saveExpense, savePayment, saveRenter, saveVehicle } from "./books";
import { cell, type SheetKind, type SheetTable } from "./sheets";
import type { VehicleStatus, WeekNum } from "./types";

export type ApplyResult = { added: number; updated: number; skipped: number; notes: string[] };

function matchCompany(value: string, companies: { id: string; name: string; mark: string }[], fallback: string) {
  const text = value.toLowerCase();
  if (!text) return fallback;
  const hit = companies.find((company) => {
    const name = company.name.toLowerCase();
    const mark = company.mark.toLowerCase();
    return text.includes(name) || (mark.length > 1 && text.includes(mark));
  });
  return hit?.id ?? fallback;
}

function statusOf(value: string): VehicleStatus {
  const text = value.toLowerCase();
  if (text.includes("shop") || text.includes("repair")) return "shop";
  if (text.includes("retir")) return "retired";
  if (text.includes("rent")) return "rented";
  return "available";
}

function weekOf(value: string): WeekNum | null {
  const n = Number(value.match(/\d/)?.[0]);
  if (n === 1 || n === 2 || n === 3 || n === 4) return n;
  return null;
}

function monthOf(value: string, fallback: number) {
  const n = Number(value);
  if (n >= 1 && n <= 12) return n;
  const names = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const hit = names.findIndex((name) => value.toLowerCase().startsWith(name));
  return hit >= 0 ? hit + 1 : fallback;
}

export async function applySheet(
  kind: SheetKind,
  table: SheetTable,
  map: Record<string, number>,
  companyId: string,
): Promise<ApplyResult> {
  const books = await loadBooks();
  const notes: string[] = [];
  let added = 0;
  let updated = 0;
  let skipped = 0;
  const fallback = books.companies.some((c) => c.id === companyId) ? companyId : books.companies[0]?.id ?? "";
  const today = new Date();

  const findVehicle = (plate: string) => {
    const key = plate.toUpperCase().replace(/\s/g, "");
    if (!key) return undefined;
    return books.vehicles.find((v) => v.plate.replace(/\s/g, "") === key);
  };

  if (kind === "vehicles") {
    for (const [index, row] of table.rows.entries()) {
      const make = cell(row, map, "make");
      if (!make) {
        skipped++;
        if (notes.length < 6) notes.push(`Row ${index + 2} needs a make.`);
        continue;
      }
      const plate = cell(row, map, "plate").toUpperCase().replace(/\s/g, "");
      const before = findVehicle(plate);
      await saveVehicle({
        id: before?.id,
        companyId: matchCompany(cell(row, map, "llc"), books.companies, fallback),
        year: Number(cell(row, map, "year")) || before?.year || today.getFullYear(),
        make,
        model: cell(row, map, "model") || before?.model || "",
        plate,
        vin: cell(row, map, "vin") || before?.vin || "",
        weeklyRate: money(cell(row, map, "weekly")) || before?.weeklyRate || 0,
        status: cell(row, map, "status") ? statusOf(cell(row, map, "status")) : before?.status || "available",
      });
      if (before) updated++;
      else added++;
      const savedId = before?.id;
      if (savedId) {
        books.vehicles = books.vehicles.map((vehicle) =>
          vehicle.id === savedId
            ? {
                ...vehicle,
                make,
                model: cell(row, map, "model") || vehicle.model,
                plate,
                vin: cell(row, map, "vin") || vehicle.vin,
              }
            : vehicle,
        );
      } else {
        const refreshed = await loadBooks();
        books.vehicles = refreshed.vehicles;
      }
    }
  }

  if (kind === "renters") {
    for (const [index, row] of table.rows.entries()) {
      const name = cell(row, map, "name").replace(/\s+/g, " ");
      if (name.length < 2) {
        skipped++;
        if (notes.length < 6) notes.push(`Row ${index + 2} has no renter name.`);
        continue;
      }
      const phone = phoneDigits(cell(row, map, "phone"));
      const plate = cell(row, map, "plate").toUpperCase().replace(/\s/g, "");
      const llcId = matchCompany(cell(row, map, "llc"), books.companies, fallback);
      let vehicleId = "";
      if (plate || cell(row, map, "make")) {
        const existing = findVehicle(plate);
        if (existing) vehicleId = existing.id;
        else if (cell(row, map, "make") || plate) {
          vehicleId = await saveVehicle({
            companyId: llcId,
            year: Number(cell(row, map, "year")) || today.getFullYear(),
            make: cell(row, map, "make") || "Vehicle",
            model: cell(row, map, "model"),
            plate,
            vin: cell(row, map, "vin"),
            weeklyRate: money(cell(row, map, "weekly")),
            status: "rented",
          });
        }
      }
      const previous = books.renters.find(
        (r) => (phone.length >= 7 && phoneDigits(r.phone) === phone) || r.name.toLowerCase() === name.toLowerCase(),
      );
      await saveRenter({
        id: previous?.id,
        companyId: llcId,
        vehicleId: vehicleId || previous?.vehicleId || "",
        name,
        phone: phone || previous?.phone || "",
        email: cell(row, map, "email") || previous?.email || "",
        preferredContact: previous?.preferredContact ?? (phone ? "text" : "call"),
        weeklyRate: money(cell(row, map, "weekly")) || previous?.weeklyRate || 0,
        leaseStart: isoDate(cell(row, map, "leaseStart")) || previous?.leaseStart || "",
        leaseEnd: isoDate(cell(row, map, "leaseEnd")) || previous?.leaseEnd || "",
        notes: cell(row, map, "notes") || previous?.notes || "",
        insuranceName: previous?.insuranceName,
        insurancePrice: previous?.insurancePrice,
      });
      if (previous) updated++;
      else added++;
      const refreshed = await loadBooks();
      books.vehicles = refreshed.vehicles;
      books.renters = refreshed.renters;
    }
  }

  if (kind === "payments") {
    for (const [index, row] of table.rows.entries()) {
      const week = weekOf(cell(row, map, "week"));
      const amount = money(cell(row, map, "amount"));
      const name = cell(row, map, "name").toLowerCase();
      const phone = phoneDigits(cell(row, map, "phone"));
      const renter = books.renters.find(
        (r) => (phone.length >= 7 && phoneDigits(r.phone) === phone) || (name && r.name.toLowerCase() === name),
      );
      if (!renter || !week || amount <= 0) {
        skipped++;
        if (notes.length < 6) notes.push(`Row ${index + 2} needs a renter already in the books, a week (1–4), and an amount.`);
        continue;
      }
      const year = Number(cell(row, map, "year")) || today.getFullYear();
      const month = monthOf(cell(row, map, "month"), today.getMonth() + 1);
      const existing = books.payments.find(
        (p) => p.renterId === renter.id && p.year === year && p.month === month && p.week === week,
      );
      await savePayment({
        renterId: renter.id,
        year,
        month,
        week,
        amount,
        paidOn: isoDate(cell(row, map, "paidOn")),
        note: cell(row, map, "note"),
      });
      if (existing) updated++;
      else added++;
    }
  }

  if (kind === "expenses") {
    for (const [index, row] of table.rows.entries()) {
      const amount = money(cell(row, map, "amount"));
      const date = isoDate(cell(row, map, "date"));
      if (!date || amount <= 0) {
        skipped++;
        if (notes.length < 6) notes.push(`Row ${index + 2} needs a date and an amount.`);
        continue;
      }
      const vehicle = findVehicle(cell(row, map, "plate"));
      await saveExpense({
        companyId: vehicle?.companyId ?? matchCompany(cell(row, map, "llc"), books.companies, fallback),
        vehicleId: vehicle?.id ?? "",
        date,
        category: cell(row, map, "category") || "Other",
        amount,
        note: cell(row, map, "note"),
      });
      added++;
    }
  }

  return { added, updated, skipped, notes };
}
