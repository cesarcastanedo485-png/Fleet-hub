import { changeOfficePassword, requireOffice } from "@/lib/auth";
import { sql } from "@/lib/db";
import {
  archiveRenter,
  clearPayment,
  eraseSample,
  markNoTolls,
  removeCharge,
  removeDocument,
  removeExpense,
  saveCategory,
  saveCharge,
  saveCompany,
  saveDocument,
  saveExpense,
  saveMake,
  saveModel,
  savePayment,
  saveRenter,
  saveVehicle,
  setChargePaid,
} from "@/lib/books";
import { isoDate, todayIso } from "@/lib/calc";
import type { ChargeKind, ContactPref, DocKind, VehicleStatus, WeekNum } from "@/lib/types";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { type?: string; payload?: Record<string, unknown> } | null;
  const denied = await requireOffice(request, { allowPasswordChange: body?.type === "changePassword" });
  if (denied) return denied;
  if (!body?.type) return Response.json({ error: "Missing action." }, { status: 400 });
  const payload = body.payload ?? {};
  try {
    const id = await run(body.type, payload);
    return Response.json({ ok: true, id }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save that.";
    return Response.json({ error: message }, { status: 400 });
  }
}

async function run(type: string, payload: Record<string, unknown>): Promise<string | undefined> {
  switch (type) {
    case "company":
      return saveCompany({
        id: text(payload.id) || undefined,
        name: text(payload.name),
        mark: text(payload.mark),
      });
    case "make":
      return saveMake(text(payload.name));
    case "model":
      await saveModel(text(payload.make), text(payload.model));
      return;
    case "category":
      await saveCategory(text(payload.name));
      return;
    case "vehicle":
      return saveVehicle({
        id: text(payload.id) || undefined,
        companyId: text(payload.companyId),
        year: Number(payload.year) || 0,
        make: text(payload.make),
        model: text(payload.model),
        plate: text(payload.plate),
        vin: text(payload.vin),
        weeklyRate: Number(payload.weeklyRate) || 0,
        status: (text(payload.status) || "available") as VehicleStatus,
      });
    case "renter":
      return saveRenter({
        id: text(payload.id) || undefined,
        companyId: text(payload.companyId),
        vehicleId: text(payload.vehicleId),
        name: text(payload.name),
        phone: text(payload.phone),
        email: text(payload.email),
        preferredContact: (text(payload.preferredContact) || "text") as ContactPref,
        weeklyRate: Number(payload.weeklyRate) || 0,
        leaseStart: isoDate(text(payload.leaseStart)),
        leaseEnd: isoDate(text(payload.leaseEnd)),
        notes: text(payload.notes),
        insuranceName: text(payload.insuranceName),
        insurancePrice: Number(payload.insurancePrice) || 0,
        tollsNone: Boolean(payload.tollsNone),
      });
    case "archiveRenter":
      await archiveRenter(text(payload.id));
      return;
    case "noTolls":
      await markNoTolls(text(payload.id));
      return;
    case "payment":
      await savePayment({
        renterId: text(payload.renterId),
        year: Number(payload.year),
        month: Number(payload.month),
        week: Number(payload.week) as WeekNum,
        amount: Number(payload.amount) || 0,
        paidOn: isoDate(text(payload.paidOn)) || todayIso(),
        note: text(payload.note),
      });
      return;
    case "clearPayment":
      await clearPayment(text(payload.renterId), Number(payload.year), Number(payload.month), Number(payload.week));
      return;
    case "expense":
      return saveExpense({
        id: text(payload.id) || undefined,
        companyId: text(payload.companyId),
        vehicleId: text(payload.vehicleId),
        date: isoDate(text(payload.date)),
        category: text(payload.category),
        amount: Number(payload.amount) || 0,
        note: text(payload.note),
      });
    case "removeExpense":
      await removeExpense(text(payload.id));
      return;
    case "charge":
      return saveCharge({
        id: text(payload.id) || undefined,
        kind: (text(payload.kind) === "toll" ? "toll" : "ticket") as ChargeKind,
        renterId: text(payload.renterId),
        issuedOn: isoDate(text(payload.issuedOn)),
        amount: Number(payload.amount) || 0,
        description: text(payload.description),
        ownerPaidAmount: Number(payload.ownerPaidAmount) || 0,
        ownerPaidOn: isoDate(text(payload.ownerPaidOn)),
        renterPaidAmount: Number(payload.renterPaidAmount) || 0,
        renterPaidOn: isoDate(text(payload.renterPaidOn)),
        renterOwes: payload.renterOwes !== false,
      });
    case "chargePaid":
      await setChargePaid(
        text(payload.id),
        text(payload.side) === "renter" ? "renter" : "owner",
        Boolean(payload.paid),
        isoDate(text(payload.on)) || todayIso(),
      );
      return;
    case "removeCharge":
      await removeCharge(text(payload.id));
      return;
    case "document":
      return saveDocument({
        companyId: text(payload.companyId),
        renterId: text(payload.renterId),
        kind: (text(payload.kind) || "other") as DocKind,
        name: text(payload.name) || "Document",
        mime: text(payload.mime),
        contentBase64: text(payload.contentBase64),
      });
    case "removeDocument":
      await removeDocument(text(payload.id));
      return;
    case "eraseSample":
      await eraseSample();
      return;
    case "changePassword":
      await changeOfficePassword(text(payload.current), text(payload.next));
      return;
    case "lockAll":
      await sql("delete from sessions");
      return;
    default:
      throw new Error("Unknown action.");
  }
}

function text(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}
