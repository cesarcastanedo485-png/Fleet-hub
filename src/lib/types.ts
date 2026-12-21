export type ContactPref = "call" | "text" | "email";
export type VehicleStatus = "rented" | "available" | "shop" | "retired";
export type DocKind = "license" | "agreement" | "lease" | "receipt" | "other";
export type WeekNum = 1 | 2 | 3 | 4;
export type ChargeKind = "ticket" | "toll";

export type Company = { id: string; name: string; mark: string };
export type Make = { id: string; name: string };
export type Model = { id: string; makeId: string; name: string };
export type Category = { id: string; name: string };

export type Vehicle = {
  id: string;
  companyId: string;
  year: number;
  make: string;
  model: string;
  plate: string;
  vin: string;
  weeklyRate: number;
  status: VehicleStatus;
};

export type Renter = {
  id: string;
  companyId: string;
  vehicleId: string;
  name: string;
  phone: string;
  email: string;
  preferredContact: ContactPref;
  weeklyRate: number;
  leaseStart: string;
  leaseEnd: string;
  notes: string;
  insuranceName: string;
  insurancePrice: number;
  tollsNone: boolean;
  archived: boolean;
};

export type Payment = {
  id: string;
  companyId: string;
  vehicleId: string;
  renterId: string;
  year: number;
  month: number;
  week: WeekNum;
  amount: number;
  paidOn: string;
  note: string;
};

export type Expense = {
  id: string;
  companyId: string;
  vehicleId: string;
  date: string;
  category: string;
  amount: number;
  note: string;
};

export type Charge = {
  id: string;
  kind: ChargeKind;
  companyId: string;
  vehicleId: string;
  renterId: string;
  issuedOn: string;
  amount: number;
  description: string;
  ownerPaidAmount: number;
  ownerPaidOn: string;
  ownerReceiptId: string;
  renterPaidAmount: number;
  renterPaidOn: string;
  renterReceiptId: string;
  renterOwes: boolean;
};

export type DocMeta = {
  id: string;
  companyId: string;
  renterId: string;
  kind: DocKind;
  name: string;
  mime: string;
  addedAt: string;
};

export type Books = {
  sample: boolean;
  companies: Company[];
  makes: Make[];
  models: Model[];
  categories: Category[];
  vehicles: Vehicle[];
  renters: Renter[];
  payments: Payment[];
  expenses: Expense[];
  charges: Charge[];
  documents: DocMeta[];
};
