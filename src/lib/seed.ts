import { sql } from "./db";
import { todayIso } from "./calc";

function shiftDays(base: Date, days: number): string {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return todayIso(d);
}

function dayOfMonth(year: number, month: number, day: number): string {
  return todayIso(new Date(year, month - 1, day));
}

function publishedBooks(): boolean {
  return (process.env.CURSOR_APP_ID?.trim() ?? "") !== "" || (process.env.DATABASE_URL?.trim() ?? "") !== "";
}

export async function ensureSampleBooks(): Promise<void> {
  const setting = await sql<{ value: string }>("select value from settings where key = $1", ["sample"]);
  if (publishedBooks()) {
    if (setting[0]?.value === "pending") {
      await sql("update settings set value = $1 where key = $2", ["cleared", "sample"]);
    }
    return;
  }
  if (setting[0]?.value !== "pending") {
    await alignSampleLeases();
    return;
  }
  const existing = await sql<{ id: string }>("select id from renters limit 1");
  if (existing.length > 0) {
    await sql("update settings set value = $1 where key = $2", ["ready", "sample"]);
    return;
  }

  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth() + 1;
  const due = Math.min(4, Math.ceil(today.getDate() / 7));
  const prev = new Date(year, month - 2, 1);
  const prevYear = prev.getFullYear();
  const prevMonth = prev.getMonth() + 1;

  const vehicles = [
    ["v-accord", "llc-247", 2019, "Honda", "Accord", "247-HK4", "1HGCV1F34KA000247", 275, "rented"],
    ["v-camry", "llc-247", 2020, "Toyota", "Camry", "247-CM8", "4T1G11AK5LU000248", 290, "rented"],
    ["v-altima", "llc-247", 2018, "Nissan", "Altima", "247-NX2", "1N4AL3AP8JC000249", 260, "rented"],
    ["v-elantra", "llc-247", 2021, "Hyundai", "Elantra", "247-EL9", "5NPD84LF8MH000250", 250, "rented"],
    ["v-malibu", "llc-247", 2017, "Chevrolet", "Malibu", "247-MB1", "1G1ZD5ST8HF000251", 240, "available"],
    ["v-k5", "llc-nex", 2022, "Kia", "K5", "NX-4412", "5XXG64J25NG000441", 310, "rented"],
    ["v-fusion", "llc-nex", 2019, "Ford", "Fusion", "NX-2208", "3FA6P0HD5KR000220", 270, "rented"],
    ["v-mazda", "llc-nex", 2020, "Mazda", "6", "NX-7731", "JM1GL1VY5L1000773", 295, "rented"],
    ["v-civic", "llc-nex", 2018, "Honda", "Civic", "NX-1184", "2HGFC2F54JH000118", 255, "rented"],
    ["v-jetta", "llc-nex", 2021, "Volkswagen", "Jetta", "NX-9055", "3VWC57BU5MM000905", 280, "rented"],
    ["v-impreza", "llc-nex", 2019, "Subaru", "Impreza", "NX-6620", "4S3GTAB65K3000662", 265, "rented"],
  ] as const;

  for (const v of vehicles) {
    await sql(
      `insert into vehicles (id, company_id, year, make, model, plate, vin, weekly_rate, status, sample)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,true)`,
      [...v],
    );
    await rememberMakeModel(v[3], v[4]);
  }

  const renters = [
    ["r-marcus", "llc-247", "v-accord", "Marcus Hale", "2195550142", "", "text", 275, dayOfMonth(prevYear, prevMonth, 1), shiftDays(today, 140), "Pays by text transfer, usually Monday."],
    ["r-aisha", "llc-247", "v-camry", "Aisha Bennett", "3125550176", "", "call", 290, dayOfMonth(prevYear, prevMonth, 1), shiftDays(today, 80), ""],
    ["r-diego", "llc-247", "v-altima", "Diego Morales", "2195550194", "", "text", 260, dayOfMonth(prevYear, prevMonth, 1), shiftDays(today, 160), "Week 1 still open. Speeding ticket was paid by the company."],
    ["r-keisha", "llc-247", "v-elantra", "Keisha Ward", "3125550118", "", "text", 250, dayOfMonth(prevYear, prevMonth, 1), shiftDays(today, 18), "Lease is almost up. Asked about the open Malibu."],
    ["r-jordan", "llc-nex", "v-k5", "Jordan Ellis", "2195550160", "", "call", 310, dayOfMonth(prevYear, prevMonth, 1), shiftDays(today, 60), "Parking ticket from last month is fully settled."],
    ["r-priya", "llc-nex", "v-fusion", "Priya Shah", "3125550188", "priya.shah@example.com", "email", 270, dayOfMonth(prevYear, prevMonth, 1), shiftDays(today, 200), "Prefers email over calls."],
    ["r-andre", "llc-nex", "v-mazda", "Andre Cole", "2195550127", "", "text", 295, dayOfMonth(prevYear, prevMonth, 1), shiftDays(today, 150), ""],
    ["r-lila", "llc-nex", "v-civic", "Lila Nguyen", "3125550133", "", "text", 255, dayOfMonth(prevYear, prevMonth, 1), shiftDays(today, 100), ""],
    ["r-omar", "llc-nex", "v-jetta", "Omar Hassan", "2195550104", "", "text", 280, dayOfMonth(prevYear, prevMonth, 1), shiftDays(today, 90), "Two weeks behind. Text only."],
    ["r-elena", "llc-nex", "v-impreza", "Elena Brooks", "3125550190", "", "call", 265, dayOfMonth(prevYear, prevMonth, 1), shiftDays(today, 40), ""],
  ] as const;

  for (const r of renters) {
    await sql(
      `insert into renters (id, company_id, vehicle_id, name, phone, email, preferred_contact, weekly_rate, lease_start, lease_end, notes, sample)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,true)`,
      [...r],
    );
  }

  const currentPaid: Record<string, number[]> = {
    "r-marcus": [1, 2, 3, 4],
    "r-aisha": [1, 2, 3, 4],
    "r-diego": [],
    "r-keisha": [1],
    "r-jordan": [1, 2, 3, 4],
    "r-priya": [1],
    "r-andre": [1, 2, 3, 4],
    "r-lila": [1],
    "r-omar": [],
    "r-elena": [1, 2, 3, 4],
  };

  for (const r of renters) {
    const weeks = currentPaid[r[0]].filter((week) => week <= due);
    for (const week of weeks) {
      await insertPayment(r[0], r[1], r[2], year, month, week, r[7], dayOfMonth(year, month, Math.min(week * 7 - 5, 28)));
    }
    const prevWeeks = r[0] === "r-omar" ? [1, 2, 3] : [1, 2, 3, 4];
    for (const week of prevWeeks) {
      await insertPayment(r[0], r[1], r[2], prevYear, prevMonth, week, r[7], dayOfMonth(prevYear, prevMonth, Math.min(week * 7 - 5, 28)));
    }
  }

  await sql(
    `insert into expenses (id, company_id, vehicle_id, date, category, amount, note, sample) values
     ($1,$2,$3,$4,$5,$6,$7,true),
     ($8,$9,$10,$11,$12,$13,$14,true),
     ($15,$16,$17,$18,$19,$20,$21,true),
     ($22,$23,$24,$25,$26,$27,$28,true)`,
    [
      "e-ins-247", "llc-247", "", dayOfMonth(year, month, 1), "Insurance", 820, "Monthly commercial policy",
      "e-oil-accord", "llc-247", "v-accord", dayOfMonth(year, month, Math.min(4, today.getDate() || 4)), "Maintenance", 74.2, "Oil change",
      "e-tires-civic", "llc-nex", "v-civic", dayOfMonth(year, month, Math.min(6, today.getDate() || 6)), "Maintenance", 468, "Two tires",
      "e-wash-nex", "llc-nex", "", dayOfMonth(year, month, Math.min(3, today.getDate() || 3)), "Cleaning", 40, "Lot wash",
    ],
  );

  await insertCharge("t-diego", "ticket", "llc-247", "v-altima", "r-diego", shiftDays(today, -18), 150, "Speeding · citation AX-20491", 150, shiftDays(today, -12), 0, "");
  await insertCharge("t-omar", "ticket", "llc-nex", "v-jetta", "r-omar", shiftDays(today, -9), 220, "Red light camera · citation RL-8831", 0, "", 0, "");
  await insertCharge("t-jordan", "ticket", "llc-nex", "v-k5", "r-jordan", shiftDays(today, -40), 65, "Expired meter", 65, shiftDays(today, -36), 65, shiftDays(today, -30));
  await insertCharge("o-aisha", "toll", "llc-247", "v-camry", "r-aisha", shiftDays(today, -6), 18.4, "Indiana Toll Road", 18.4, shiftDays(today, -5), 0, "");
  await insertCharge("o-elena", "toll", "llc-nex", "v-impreza", "r-elena", shiftDays(today, -14), 7.8, "Chicago Skyway", 7.8, shiftDays(today, -13), 7.8, shiftDays(today, -8));
  await insertCharge("o-omar", "toll", "llc-nex", "v-jetta", "r-omar", shiftDays(today, -4), 42.15, "I-Pass · stacked tolls", 42.15, shiftDays(today, -3), 0, "");
  await insertCharge("o-lila", "toll", "llc-nex", "v-civic", "r-lila", shiftDays(today, -11), 6.5, "Indiana Toll Road", 6.5, shiftDays(today, -10), 6.5, shiftDays(today, -7));

  await sql("update settings set value = $1 where key = $2", ["ready", "sample"]);
  await sql(
    "insert into settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value",
    ["sample_leases", "aligned"],
  );
}

async function alignSampleLeases() {
  const flag = await sql<{ value: string }>("select value from settings where key = $1", ["sample_leases"]);
  if (flag[0]?.value === "aligned") return;
  const today = new Date();
  const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const start = dayOfMonth(prev.getFullYear(), prev.getMonth() + 1, 1);
  await sql("update renters set lease_start = $1 where sample = true", [start]);
  await sql(
    "insert into settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value",
    ["sample_leases", "aligned"],
  );
}

async function insertPayment(
  renterId: string,
  companyId: string,
  vehicleId: string,
  year: number,
  month: number,
  week: number,
  amount: number,
  paidOn: string,
) {
  await sql(
    `insert into payments (id, company_id, vehicle_id, renter_id, year, month, week, amount, paid_on, note)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'')`,
    [`p-${renterId}-${year}-${month}-w${week}`, companyId, vehicleId, renterId, year, month, week, amount, paidOn],
  );
}

async function insertCharge(
  id: string,
  kind: string,
  companyId: string,
  vehicleId: string,
  renterId: string,
  issuedOn: string,
  amount: number,
  description: string,
  ownerPaid: number,
  ownerOn: string,
  renterPaid: number,
  renterOn: string,
) {
  await sql(
    `insert into charges (id, kind, company_id, vehicle_id, renter_id, issued_on, amount, description, owner_paid_amount, owner_paid_on, renter_paid_amount, renter_paid_on, sample)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true)`,
    [id, kind, companyId, vehicleId, renterId, issuedOn, amount, description, ownerPaid, ownerOn, renterPaid, renterOn],
  );
}

export async function rememberMakeModel(make: string, model: string): Promise<void> {
  const makeName = make.trim();
  if (!makeName) return;
  const makeId = `make-${makeName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  await sql("insert into makes (id, name) values ($1, $2) on conflict (name) do nothing", [makeId, makeName]);
  const found = await sql<{ id: string }>("select id from makes where lower(name) = lower($1)", [makeName]);
  const id = found[0]?.id;
  const modelName = model.trim();
  if (!id || !modelName) return;
  const modelId = `model-${id}-${modelName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  await sql(
    "insert into models (id, make_id, name) values ($1, $2, $3) on conflict (make_id, name) do nothing",
    [modelId, id, modelName],
  );
}
