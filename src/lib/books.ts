import { bool, num, sql, str } from "./db";
import { safeFileName, sniffMime } from "./files";
import { ensureSampleBooks, rememberMakeModel } from "./seed";
import type {
  Books,
  Category,
  Charge,
  ChargeKind,
  ContactPref,
  DocKind,
  DocMeta,
  Expense,
  Make,
  Model,
  Payment,
  Renter,
  Vehicle,
  VehicleStatus,
  WeekNum,
} from "./types";

function uid(): string {
  return crypto.randomUUID();
}

export async function loadBooks(): Promise<Books> {
  await ensureSampleBooks();
  const [companies, makes, models, categories, vehicles, renters, payments, expenses, charges, documents, sample] =
    await Promise.all([
      sql("select id, name, mark from companies order by name"),
      sql("select id, name from makes order by name"),
      sql("select id, make_id, name from models order by name"),
      sql("select id, name from expense_categories order by name"),
      sql("select * from vehicles order by make, model"),
      sql("select * from renters order by name"),
      sql("select * from payments"),
      sql("select * from expenses order by date desc"),
      sql("select * from charges order by issued_on desc"),
      sql("select id, company_id, renter_id, kind, name, mime, added_at from documents order by added_at desc"),
      sql<{ value: string }>("select value from settings where key = $1", ["sample"]),
    ]);

  return {
    sample: sample[0]?.value === "ready",
    companies: companies.map((row) => ({ id: str(row.id), name: str(row.name), mark: str(row.mark) })),
    makes: makes.map((row) => ({ id: str(row.id), name: str(row.name) }) satisfies Make),
    models: models.map((row) => ({ id: str(row.id), makeId: str(row.make_id), name: str(row.name) }) satisfies Model),
    categories: categories.map((row) => ({ id: str(row.id), name: str(row.name) }) satisfies Category),
    vehicles: vehicles.map(mapVehicle),
    renters: renters.map(mapRenter),
    payments: payments.map(mapPayment),
    expenses: expenses.map(mapExpense),
    charges: charges.map(mapCharge),
    documents: documents.map(mapDoc),
  };
}

function mapVehicle(row: Record<string, unknown>): Vehicle {
  return {
    id: str(row.id),
    companyId: str(row.company_id),
    year: num(row.year),
    make: str(row.make),
    model: str(row.model),
    plate: str(row.plate),
    vin: str(row.vin),
    weeklyRate: num(row.weekly_rate),
    status: (str(row.status) || "available") as VehicleStatus,
  };
}

function mapRenter(row: Record<string, unknown>): Renter {
  return {
    id: str(row.id),
    companyId: str(row.company_id),
    vehicleId: str(row.vehicle_id),
    name: str(row.name),
    phone: str(row.phone),
    email: str(row.email),
    preferredContact: (str(row.preferred_contact) || "text") as ContactPref,
    weeklyRate: num(row.weekly_rate),
    leaseStart: str(row.lease_start),
    leaseEnd: str(row.lease_end),
    notes: str(row.notes),
    insuranceName: str(row.insurance_name),
    insurancePrice: num(row.insurance_price),
    tollsNone: bool(row.tolls_none),
    archived: bool(row.archived),
  };
}

function mapPayment(row: Record<string, unknown>): Payment {
  return {
    id: str(row.id),
    companyId: str(row.company_id),
    vehicleId: str(row.vehicle_id),
    renterId: str(row.renter_id),
    year: num(row.year),
    month: num(row.month),
    week: num(row.week) as WeekNum,
    amount: num(row.amount),
    paidOn: str(row.paid_on),
    note: str(row.note),
  };
}

function mapExpense(row: Record<string, unknown>): Expense {
  return {
    id: str(row.id),
    companyId: str(row.company_id),
    vehicleId: str(row.vehicle_id),
    date: str(row.date),
    category: str(row.category),
    amount: num(row.amount),
    note: str(row.note),
  };
}

function mapCharge(row: Record<string, unknown>): Charge {
  return {
    id: str(row.id),
    kind: (str(row.kind) === "toll" ? "toll" : "ticket") as ChargeKind,
    companyId: str(row.company_id),
    vehicleId: str(row.vehicle_id),
    renterId: str(row.renter_id),
    issuedOn: str(row.issued_on),
    amount: num(row.amount),
    description: str(row.description),
    ownerPaidAmount: num(row.owner_paid_amount),
    ownerPaidOn: str(row.owner_paid_on),
    ownerReceiptId: str(row.owner_receipt_id),
    renterPaidAmount: num(row.renter_paid_amount),
    renterPaidOn: str(row.renter_paid_on),
    renterReceiptId: str(row.renter_receipt_id),
    renterOwes: row.renter_owes == null ? true : bool(row.renter_owes),
  };
}

function mapDoc(row: Record<string, unknown>): DocMeta {
  const added = row.added_at;
  return {
    id: str(row.id),
    companyId: str(row.company_id),
    renterId: str(row.renter_id),
    kind: (str(row.kind) || "other") as DocKind,
    name: str(row.name),
    mime: str(row.mime),
    addedAt: added instanceof Date ? added.toISOString() : str(added),
  };
}

export async function saveCompany(input: { id?: string; name: string; mark: string }): Promise<string> {
  const name = input.name.trim();
  if (name.length < 2) throw new Error("Company name needs at least two letters.");
  const mark = input.mark.trim().toUpperCase() || name.slice(0, 3).toUpperCase();
  const id = input.id || uid();
  await sql(
    `insert into companies (id, name, mark) values ($1, $2, $3)
     on conflict (id) do update set name = excluded.name, mark = excluded.mark`,
    [id, name, mark],
  );
  return id;
}

export async function saveMake(name: string): Promise<string> {
  const clean = name.trim();
  if (!clean) throw new Error("Type a make.");
  await rememberMakeModel(clean, "");
  const rows = await sql<{ id: string }>("select id from makes where lower(name) = lower($1)", [clean]);
  return rows[0]?.id ?? "";
}

export async function saveModel(makeName: string, modelName: string): Promise<void> {
  if (!makeName.trim() || !modelName.trim()) throw new Error("Type both a make and a model.");
  await rememberMakeModel(makeName, modelName);
}

export async function saveCategory(name: string): Promise<void> {
  const clean = name.trim();
  if (!clean) throw new Error("Type a category.");
  await sql("insert into expense_categories (id, name) values ($1, $2) on conflict (name) do nothing", [
    uid(),
    clean,
  ]);
}

export async function saveVehicle(input: Partial<Vehicle> & { companyId: string }): Promise<string> {
  const id = input.id || uid();
  const make = (input.make ?? "").trim();
  const model = (input.model ?? "").trim();
  if (!make) throw new Error("Type the make.");
  await rememberMakeModel(make, model);
  const plate = (input.plate ?? "").trim().toUpperCase();
  await sql(
    `insert into vehicles (id, company_id, year, make, model, plate, vin, weekly_rate, status, sample)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,false)
     on conflict (id) do update set
       company_id = excluded.company_id,
       year = excluded.year,
       make = excluded.make,
       model = excluded.model,
       plate = excluded.plate,
       vin = excluded.vin,
       weekly_rate = excluded.weekly_rate,
       status = excluded.status,
       sample = false`,
    [
      id,
      input.companyId,
      Number(input.year) || 0,
      make,
      model,
      plate,
      (input.vin ?? "").trim().toUpperCase(),
      Number(input.weeklyRate) || 0,
      input.status || "available",
    ],
  );
  return id;
}

export async function saveRenter(input: Partial<Renter> & { companyId: string; name: string }): Promise<string> {
  const name = input.name.trim();
  if (name.length < 2) throw new Error("Type the renter's name.");
  const id = input.id || uid();
  const vehicleId = input.vehicleId?.trim() || null;
  if (vehicleId) {
    await sql(
      "update renters set vehicle_id = null where vehicle_id = $1 and id <> $2 and archived = false",
      [vehicleId, id],
    );
    await sql("update vehicles set status = 'rented', sample = false where id = $1", [vehicleId]);
  }
  const previous = input.id
    ? await sql<{ vehicle_id: string | null }>("select vehicle_id from renters where id = $1", [id])
    : [];
  await sql(
    `insert into renters (
       id, company_id, vehicle_id, name, phone, email, preferred_contact, weekly_rate,
       lease_start, lease_end, notes, insurance_name, insurance_price, tolls_none, archived, sample
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,false,false)
     on conflict (id) do update set
       company_id = excluded.company_id,
       vehicle_id = excluded.vehicle_id,
       name = excluded.name,
       phone = excluded.phone,
       email = excluded.email,
       preferred_contact = excluded.preferred_contact,
       weekly_rate = excluded.weekly_rate,
       lease_start = excluded.lease_start,
       lease_end = excluded.lease_end,
       notes = excluded.notes,
       insurance_name = excluded.insurance_name,
       insurance_price = excluded.insurance_price,
       sample = false`,
    [
      id,
      input.companyId,
      vehicleId,
      name,
      (input.phone ?? "").replace(/\D/g, ""),
      (input.email ?? "").trim(),
      input.preferredContact || "text",
      Number(input.weeklyRate) || 0,
      input.leaseStart ?? "",
      input.leaseEnd ?? "",
      input.notes ?? "",
      (input.insuranceName ?? "").trim(),
      Number(input.insurancePrice) || 0,
      Boolean(input.tollsNone),
    ],
  );
  const oldVehicle = previous[0]?.vehicle_id;
  if (oldVehicle && oldVehicle !== vehicleId) await releaseVehicle(oldVehicle);
  return id;
}

async function releaseVehicle(vehicleId: string) {
  const still = await sql("select id from renters where vehicle_id = $1 and archived = false limit 1", [vehicleId]);
  if (still.length) return;
  await sql(
    "update vehicles set status = 'available' where id = $1 and status not in ('shop', 'retired')",
    [vehicleId],
  );
}

export async function archiveRenter(id: string): Promise<void> {
  const rows = await sql<{ vehicle_id: string | null }>("select vehicle_id from renters where id = $1", [id]);
  await sql("update renters set archived = true, vehicle_id = null, sample = false where id = $1", [id]);
  if (rows[0]?.vehicle_id) await releaseVehicle(rows[0].vehicle_id);
}

export async function markNoTolls(id: string): Promise<void> {
  await sql("update renters set tolls_none = true, sample = false where id = $1", [id]);
  await sql("update charges set renter_owes = false where renter_id = $1 and kind = 'toll'", [id]);
}

export async function savePayment(input: {
  renterId: string;
  year: number;
  month: number;
  week: WeekNum;
  amount: number;
  paidOn: string;
  note: string;
}): Promise<void> {
  const renters = await sql<{ company_id: string; vehicle_id: string | null }>(
    "select company_id, vehicle_id from renters where id = $1",
    [input.renterId],
  );
  const renter = renters[0];
  if (!renter) throw new Error("That renter is not in the books.");
  if (!(input.amount > 0)) throw new Error("Enter the amount that was paid.");
  const existing = await sql<{ id: string }>(
    "select id from payments where renter_id = $1 and year = $2 and month = $3 and week = $4",
    [input.renterId, input.year, input.month, input.week],
  );
  const id = existing[0]?.id ?? uid();
  await sql(
    `insert into payments (id, company_id, vehicle_id, renter_id, year, month, week, amount, paid_on, note)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     on conflict (renter_id, year, month, week) do update set
       amount = excluded.amount, paid_on = excluded.paid_on, note = excluded.note`,
    [
      id,
      renter.company_id,
      renter.vehicle_id ?? "",
      input.renterId,
      input.year,
      input.month,
      input.week,
      input.amount,
      input.paidOn,
      input.note,
    ],
  );
}

export async function clearPayment(renterId: string, year: number, month: number, week: number): Promise<void> {
  await sql("delete from payments where renter_id = $1 and year = $2 and month = $3 and week = $4", [
    renterId,
    year,
    month,
    week,
  ]);
}

export async function saveExpense(input: Partial<Expense> & { companyId: string; date: string; amount: number }): Promise<string> {
  if (!input.date) throw new Error("Type the date as 2026-03-01.");
  if (!(input.amount > 0)) throw new Error("Enter the expense amount.");
  const id = input.id || uid();
  const category = (input.category ?? "").trim() || "Other";
  await saveCategory(category);
  await sql(
    `insert into expenses (id, company_id, vehicle_id, date, category, amount, note, sample)
     values ($1,$2,$3,$4,$5,$6,$7,false)
     on conflict (id) do update set
       company_id = excluded.company_id,
       vehicle_id = excluded.vehicle_id,
       date = excluded.date,
       category = excluded.category,
       amount = excluded.amount,
       note = excluded.note,
       sample = false`,
    [id, input.companyId, input.vehicleId ?? "", input.date, category, input.amount, input.note ?? ""],
  );
  return id;
}

export async function removeExpense(id: string): Promise<void> {
  await sql("delete from expenses where id = $1", [id]);
}

export async function saveCharge(input: Partial<Charge> & { kind: ChargeKind; renterId: string; amount: number }): Promise<string> {
  const renters = await sql<{ company_id: string; vehicle_id: string | null }>(
    "select company_id, vehicle_id from renters where id = $1",
    [input.renterId],
  );
  const renter = renters[0];
  if (!renter) throw new Error("Pick the renter.");
  if (!(input.amount > 0)) throw new Error("Enter the amount.");
  const id = input.id || uid();
  await sql(
    `insert into charges (
       id, kind, company_id, vehicle_id, renter_id, issued_on, amount, description,
       owner_paid_amount, owner_paid_on, owner_receipt_id, renter_paid_amount, renter_paid_on, renter_receipt_id, renter_owes, sample
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,false)
     on conflict (id) do update set
       renter_id = excluded.renter_id,
       vehicle_id = excluded.vehicle_id,
       company_id = excluded.company_id,
       issued_on = excluded.issued_on,
       amount = excluded.amount,
       description = excluded.description,
       owner_paid_amount = excluded.owner_paid_amount,
       owner_paid_on = excluded.owner_paid_on,
       renter_paid_amount = excluded.renter_paid_amount,
       renter_paid_on = excluded.renter_paid_on,
       renter_owes = excluded.renter_owes,
       sample = false`,
    [
      id,
      input.kind,
      renter.company_id,
      renter.vehicle_id ?? "",
      input.renterId,
      input.issuedOn ?? "",
      input.amount,
      (input.description ?? "").trim(),
      Number(input.ownerPaidAmount) || 0,
      input.ownerPaidOn ?? "",
      input.ownerReceiptId ?? "",
      Number(input.renterPaidAmount) || 0,
      input.renterPaidOn ?? "",
      input.renterReceiptId ?? "",
      input.renterOwes !== false,
    ],
  );
  if (input.kind === "toll" && input.renterOwes !== false) {
    await sql("update renters set tolls_none = false where id = $1", [input.renterId]);
  }
  return id;
}

export async function setChargePaid(id: string, side: "owner" | "renter", paid: boolean, on: string): Promise<void> {
  const rows = await sql<{ amount: string }>("select amount from charges where id = $1", [id]);
  if (!rows[0]) throw new Error("That charge is gone.");
  const amount = paid ? num(rows[0].amount) : 0;
  if (side === "owner") {
    await sql("update charges set owner_paid_amount = $1, owner_paid_on = $2, sample = false where id = $3", [
      amount,
      paid ? on : "",
      id,
    ]);
  } else {
    await sql("update charges set renter_paid_amount = $1, renter_paid_on = $2, sample = false where id = $3", [
      amount,
      paid ? on : "",
      id,
    ]);
  }
}

export async function removeCharge(id: string): Promise<void> {
  await sql("delete from charges where id = $1", [id]);
}

export async function saveDocument(input: {
  companyId: string;
  renterId: string;
  kind: DocKind;
  name: string;
  mime: string;
  contentBase64: string;
}): Promise<string> {
  if (!input.renterId) throw new Error("Pick the renter.");
  if (input.contentBase64.length > 7_000_000) throw new Error("That file is too large. Keep it under 5 MB.");
  const bytes = Buffer.from(input.contentBase64, "base64");
  if (bytes.length === 0 || bytes.length > 5_000_000) throw new Error("That file is too large. Keep it under 5 MB.");
  const id = uid();
  await sql(
    `insert into documents (id, company_id, renter_id, kind, name, mime, content_base64)
     values ($1,$2,$3,$4,$5,$6,$7)`,
    [id, input.companyId, input.renterId, input.kind, safeFileName(input.name), sniffMime(bytes), input.contentBase64],
  );
  return id;
}

export async function readDocument(id: string): Promise<{ name: string; mime: string; contentBase64: string } | null> {
  const rows = await sql<{ name: string; mime: string; content_base64: string }>(
    "select name, mime, content_base64 from documents where id = $1",
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  return { name: row.name, mime: row.mime, contentBase64: row.content_base64 };
}

export async function removeDocument(id: string): Promise<void> {
  await sql("delete from documents where id = $1", [id]);
}

export async function eraseSample(): Promise<void> {
  await sql("delete from documents where renter_id in (select id from renters where sample = true)");
  await sql("delete from payments where renter_id in (select id from renters where sample = true)");
  await sql("delete from charges where sample = true");
  await sql("delete from expenses where sample = true");
  await sql("delete from renters where sample = true");
  await sql("delete from vehicles where sample = true");
  await sql("update settings set value = $1 where key = $2", ["cleared", "sample"]);
}