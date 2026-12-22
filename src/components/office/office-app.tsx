"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  carLabel,
  dueWeeks,
  findPayment,
  isMonthClosed,
  weekOverlapsLease,
  monthLabel,
  openRentFor,
  owedByRenter,
  phonePretty,
  prettyDate,
  rentCollected,
  shiftMonth,
  todayIso,
  usd,
  weekTone,
} from "@/lib/calc";
import { SHEET_FIELDS, type SheetKind } from "@/lib/sheets";
import type { Books, Charge, Renter, WeekNum } from "@/lib/types";
import { BooksProvider, useBooks } from "./books-context";

const NAV = [
  { href: "/", label: "Today" },
  { href: "/renters", label: "Renters" },
  { href: "/cars", label: "Cars" },
  { href: "/money", label: "Money" },
  { href: "/issues", label: "Issues" },
  { href: "/files", label: "Files" },
  { href: "/import", label: "Import" },
  { href: "/setup", label: "Setup" },
];

export function OfficeApp({ view, renterId }: { view: string; renterId?: string }) {
  return (
    <Gate>
      <BooksProvider>
        <Shell view={view} renterId={renterId} />
      </BooksProvider>
    </Gate>
  );
}

function Gate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<"loading" | "locked" | "open" | "missing" | "change">("loading");
  const [password, setPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [againPassword, setAgainPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void fetch("/api/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: { unlocked?: boolean; passwordMissing?: boolean; mustChangePassword?: boolean }) => {
        if (data.passwordMissing) setState("missing");
        else if (data.unlocked && data.mustChangePassword) setState("change");
        else setState(data.unlocked ? "open" : "locked");
      })
      .catch(() => setState("locked"));
  }, []);

  async function unlock(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const response = await fetch("/api/unlock", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!response.ok) {
      setError(data.error || "Could not sign in.");
      return;
    }
    const session = (await fetch("/api/session", { cache: "no-store" }).then((item) => item.json())) as {
      mustChangePassword?: boolean;
    };
    setState(session.mustChangePassword ? "change" : "open");
  }

  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    if (nextPassword !== againPassword) {
      setError("The new passwords do not match.");
      return;
    }
    setBusy(true);
    setError("");
    const response = await fetch("/api/action", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "changePassword", payload: { current: password, next: nextPassword } }),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!response.ok) {
      setError(data.error || "Could not change the password.");
      return;
    }
    window.location.reload();
  }

  if (state === "loading") {
    return <main className="grid min-h-screen place-items-center text-sm text-muted-foreground">Opening the books…</main>;
  }
  if (state === "missing") {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5">
        <p className="text-sm font-medium text-primary">Fleet Hub</p>
        <h1 className="mt-2 font-heading text-4xl leading-none">Office password needed</h1>
        <p className="mt-3 text-muted-foreground">
          Set ADMIN_PASSWORD for this app, then reload. Everyone in the office uses that same password.
        </p>
      </main>
    );
  }
  if (state === "change") {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5">
        <p className="text-sm font-medium text-primary">Fleet Hub</p>
        <h1 className="mt-2 font-heading text-4xl leading-none">Choose a longer password</h1>
        <p className="mt-3 text-muted-foreground">
          The office password has to be more than 10 characters. After you save it, sign in again with the new password.
        </p>
        <form className="mt-6 space-y-3" onSubmit={changePassword}>
          <Label htmlFor="next-password">New office password</Label>
          <Input
            id="next-password"
            type="password"
            minLength={11}
            autoComplete="new-password"
            value={nextPassword}
            onChange={(event) => setNextPassword(event.target.value)}
            className="h-11"
          />
          <Label htmlFor="again-password">New password again</Label>
          <Input
            id="again-password"
            type="password"
            minLength={11}
            autoComplete="new-password"
            value={againPassword}
            onChange={(event) => setAgainPassword(event.target.value)}
            className="h-11"
          />
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" className="h-11 w-full" disabled={busy}>
            {busy ? "Saving…" : "Save the new password"}
          </Button>
        </form>
      </main>
    );
  }
  if (state === "locked") {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5">
        <p className="text-sm font-medium text-primary">Fleet Hub</p>
              <h1 className="mt-2 font-heading text-4xl leading-none">One office password</h1>
        <p className="mt-3 text-muted-foreground">
          Everyone signs in with the same password. The books are shared, so a payment saved on one phone shows up for the rest of the office.
        </p>
        <form className="mt-6 space-y-3" onSubmit={unlock}>
          <Label htmlFor="password">Office password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="h-11"
          />
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" className="h-11 w-full" disabled={busy}>
            {busy ? "Checking…" : "Open the books"}
          </Button>
        </form>
      </main>
    );
  }
  return children;
}

function Shell({ view, renterId }: { view: string; renterId?: string }) {
  const { books, error, loading } = useBooks();
  const pathname = usePathname();
  const router = useRouter();
  const [companyId, setCompanyId] = useState("all");

  if (error === "signed-out") {
    router.refresh();
    return <main className="grid min-h-screen place-items-center text-sm">Session ended. Reload to sign in again.</main>;
  }
  if (loading || !books) {
    return <main className="grid min-h-screen place-items-center text-sm text-muted-foreground">Loading shared books…</main>;
  }
  if (error) {
    return <main className="grid min-h-screen place-items-center px-5 text-sm text-destructive">{error}</main>;
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="text-xs font-medium tracking-wide text-primary uppercase">Shared office books</p>
            <h1 className="font-heading text-2xl leading-none">Fleet Hub</h1>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Company"
              className="h-9 rounded-lg border bg-background px-2 text-sm"
              value={companyId}
              onChange={(event) => setCompanyId(event.target.value)}
            >
              <option value="all">All companies</option>
              {books.companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
            <Button
              variant="outline"
              onClick={() => {
                void fetch("/api/logout", { method: "POST" }).then(() => window.location.reload());
              }}
            >
              Lock
            </Button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl flex-wrap gap-1 px-3 pb-2">
          {NAV.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-full px-3 py-1.5 text-sm whitespace-nowrap ${active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-5 pb-16">
        {view === "home" ? <Home books={books} companyId={companyId} /> : null}
        {view === "renters" ? <Renters books={books} companyId={companyId} /> : null}
        {view === "renter" ? <RenterDetail books={books} renterId={renterId ?? ""} /> : null}
        {view === "cars" ? <Cars books={books} companyId={companyId} /> : null}
        {view === "money" ? <Money books={books} companyId={companyId} /> : null}
        {view === "issues" ? <Issues books={books} companyId={companyId} /> : null}
        {view === "files" ? <Files books={books} companyId={companyId} /> : null}
        {view === "import" ? <ImportSheet books={books} companyId={companyId} /> : null}
        {view === "setup" ? <Setup books={books} /> : null}
      </main>
    </div>
  );
}

function inCompany(companyId: string, id: string) {
  return companyId === "all" || companyId === id;
}

function Home({ books, companyId }: { books: Books; companyId: string }) {
  const { act } = useBooks();
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth() + 1;
  const renters = books.renters.filter((renter) => !renter.archived && inCompany(companyId, renter.companyId));
  const owed = renters.reduce((sum, renter) => sum + owedByRenter(books, renter, today), 0);
  const openRent = renters.reduce((sum, renter) => sum + openRentFor(renter, books.payments, year, month, today), 0);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-muted-foreground">
          {today.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
        </p>
        <h2 className="text-3xl font-semibold tracking-tight">What is still owed</h2>
      </div>
      {books.sample ? (
        <section className="rounded-xl border bg-card p-4">
          <p className="font-medium">Practice books</p>
          <p className="mt-1 text-sm text-muted-foreground">
            These renters are sample data so the office can try the screens. Everyone sees the same copy. Erase them before the real fleet goes in.
          </p>
          <Button
            className="mt-3"
            variant="outline"
            onClick={() => {
              if (!window.confirm("Erase the practice renters, cars, and sample money? This cannot be undone.")) return;
              void act("eraseSample").then(() => toast("Practice books erased."));
            }}
          >
            Erase practice books
          </Button>
        </section>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Owed right now" value={usd(owed)} hint="Open rent, tickets, and tolls" />
        <Stat label="Rent still open this month" value={usd(openRent)} hint={monthLabel(year, month)} />
        <Stat label="Active renters" value={String(renters.length)} hint="Across the selected companies" />
      </div>
      <section className="rounded-xl border bg-card">
        <div className="border-b px-4 py-3 font-medium">Needs attention</div>
        <ul className="divide-y">
          {renters
            .map((renter) => ({ renter, owed: owedByRenter(books, renter, today) }))
            .filter((row) => row.owed > 0.009)
            .sort((a, b) => b.owed - a.owed)
            .map(({ renter, owed: amount }) => (
              <li key={renter.id}>
                <Link href={`/renters/${renter.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-muted/60">
                  <span>
                    <span className="block font-medium">{renter.name}</span>
                    <span className="text-sm text-muted-foreground">{carLabel(books.vehicles.find((v) => v.id === renter.vehicleId))}</span>
                  </span>
                  <span className="font-medium">{usd(amount)}</span>
                </Link>
              </li>
            ))}
          {renters.length === 0 ? (
            <li className="px-4 py-6 text-sm text-muted-foreground">No renters yet. Add one on Renters, or bring in a spreadsheet.</li>
          ) : renters.every((renter) => owedByRenter(books, renter, today) <= 0.009) ? (
            <li className="px-4 py-6 text-sm text-muted-foreground">Nothing open for this view.</li>
          ) : null}
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function Renters({ books, companyId }: { books: Books; companyId: string }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const renters = books.renters.filter((renter) => {
    if (renter.archived || !inCompany(companyId, renter.companyId)) return false;
    const hay = `${renter.name} ${renter.phone} ${carLabel(books.vehicles.find((v) => v.id === renter.vehicleId))}`.toLowerCase();
    return hay.includes(query.toLowerCase());
  });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Renters</h2>
          <p className="text-sm text-muted-foreground">Name, car, weekly rent, and what they still owe.</p>
        </div>
        <Button className="h-10" onClick={() => setOpen(true)}>
          Add renter
        </Button>
      </div>
      <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, phone, or plate" className="h-11" />
      <ul className="divide-y rounded-xl border bg-card">
        {renters.map((renter) => (
          <li key={renter.id}>
            <Link href={`/renters/${renter.id}`} onClick={() => setQuery("")} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/60">
              <span>
                <span className="block font-medium">{renter.name}</span>
                <span className="text-sm text-muted-foreground">
                  {carLabel(books.vehicles.find((v) => v.id === renter.vehicleId))} · {usd(renter.weeklyRate)} / week
                </span>
              </span>
              <span className="text-sm font-medium">{usd(owedByRenter(books, renter))}</span>
            </Link>
          </li>
        ))}
        {renters.length === 0 ? <li className="px-4 py-8 text-sm text-muted-foreground">No renters in this view yet.</li> : null}
      </ul>
      {open ? <RenterForm books={books} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

function RenterDetail({ books, renterId }: { books: Books; renterId: string }) {
  const { act } = useBooks();
  const renter = books.renters.find((item) => item.id === renterId);
  const [editing, setEditing] = useState(false);
  if (!renter) return <p className="text-sm text-muted-foreground">That renter is not in the books.</p>;
  const vehicle = books.vehicles.find((item) => item.id === renter.vehicleId);
  const today = new Date();
  const charges = books.charges.filter((charge) => charge.renterId === renter.id);
  const docs = books.documents.filter((doc) => doc.renterId === renter.id);
  return (
    <div className="space-y-4">
      <Link href="/renters" className="text-sm text-primary">
        All renters
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-3xl font-semibold">{renter.name}</h2>
          <p className="text-muted-foreground">{carLabel(vehicle)}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setEditing(true)}>
            Edit
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              if (!window.confirm(`Archive ${renter.name}? They leave the active lists.`)) return;
              void act("archiveRenter", { id: renter.id }).then(() => toast("Renter archived."));
            }}
          >
            Archive
          </Button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="This week and open rent" value={usd(openRentFor(renter, books.payments, today.getFullYear(), today.getMonth() + 1))} hint={monthLabel(today.getFullYear(), today.getMonth() + 1)} />
        <Stat label="Collected since start" value={usd(rentCollected(books.payments, renter.id))} hint="All recorded rent" />
        <Stat label="Still owed" value={usd(owedByRenter(books, renter))} hint="Rent plus unpaid tickets and tolls" />
      </div>
      <section className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2">
        <Info label="Phone" value={renter.phone ? phonePretty(renter.phone) : "Not on file"} />
        <Info label="Prefers" value={renter.preferredContact} />
        <Info label="Email" value={renter.email || "Not on file"} />
        <Info label="Weekly rent" value={usd(renter.weeklyRate)} />
        <Info label="Lease" value={`${prettyDate(renter.leaseStart)} – ${prettyDate(renter.leaseEnd)}`} />
        <Info label="Insurance" value={renter.insuranceName ? `${renter.insuranceName} · ${usd(renter.insurancePrice)}` : "Not on file"} />
        <Info label="Plate / VIN" value={`${vehicle?.plate || "No plate"} · ${vehicle?.vin || "No VIN"}`} />
        <Info label="Company" value={books.companies.find((c) => c.id === renter.companyId)?.name ?? ""} />
      </section>
      {renter.notes ? <p className="rounded-xl border bg-card p-4 text-sm">{renter.notes}</p> : null}
      <section className="rounded-xl border bg-card p-4">
        <h3 className="font-medium">Tickets and tolls</h3>
        <ul className="mt-2 space-y-2 text-sm">
          {charges.map((charge) => (
            <li key={charge.id}>
              {charge.kind === "ticket" ? "Ticket" : "Toll"} · {charge.description || "No description"} · {usd(charge.amount)}
              {charge.renterOwes ? "" : " · renter does not owe this"}
            </li>
          ))}
          {charges.length === 0 ? <li className="text-muted-foreground">None recorded.</li> : null}
        </ul>
        {!renter.tollsNone ? (
          <Button className="mt-3" variant="outline" onClick={() => void act("noTolls", { id: renter.id })}>
            No tolls owed
          </Button>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">Marked as no tolls owed.</p>
        )}
      </section>
      <section className="rounded-xl border bg-card p-4">
        <h3 className="font-medium">Documents</h3>
        <ul className="mt-2 space-y-1 text-sm">
          {docs.map((doc) => (
            <li key={doc.id}>
              <a className="text-primary underline" href={`/api/documents/${doc.id}`}>
                {doc.name}
              </a>
            </li>
          ))}
          {docs.length === 0 ? <li className="text-muted-foreground">No files yet. Add them on the Files page.</li> : null}
        </ul>
      </section>
      {editing ? <RenterForm books={books} renter={renter} onClose={() => setEditing(false)} /> : null}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-medium">{value}</p>
    </div>
  );
}

function RenterForm({ books, renter, onClose }: { books: Books; renter?: Renter; onClose: () => void }) {
  const { act } = useBooks();
  const vehicle = books.vehicles.find((item) => item.id === renter?.vehicleId);
  const [form, setForm] = useState({
    companyId: renter?.companyId ?? books.companies[0]?.id ?? "",
    name: renter?.name ?? "",
    phone: renter?.phone ?? "",
    email: renter?.email ?? "",
    preferredContact: renter?.preferredContact ?? "text",
    weeklyRate: renter ? String(renter.weeklyRate) : "",
    leaseStart: renter?.leaseStart ?? "",
    leaseEnd: renter?.leaseEnd ?? "",
    notes: renter?.notes ?? "",
    insuranceName: renter?.insuranceName ?? "",
    insurancePrice: renter?.insurancePrice ? String(renter.insurancePrice) : "",
    year: vehicle?.year ? String(vehicle.year) : "",
    make: vehicle?.make ?? "",
    model: vehicle?.model ?? "",
    plate: vehicle?.plate ?? "",
    vin: vehicle?.vin ?? "",
    vehicleId: renter?.vehicleId ?? "",
  });
  const [busy, setBusy] = useState(false);
  const models = books.models.filter((model) => {
    const make = books.makes.find((item) => item.name.toLowerCase() === form.make.toLowerCase());
    return make ? model.makeId === make.id : true;
  });

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      let vehicleId = form.vehicleId;
      if (form.make.trim()) {
        vehicleId = (await act("vehicle", {
          id: vehicleId,
          companyId: form.companyId,
          year: form.year,
          make: form.make,
          model: form.model,
          plate: form.plate,
          vin: form.vin,
          weeklyRate: form.weeklyRate,
          status: "rented",
        })) ?? vehicleId;
      }
      await act("renter", { ...form, id: renter?.id, vehicleId });
      toast("Saved to the shared books.");
      onClose();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 grid place-items-end bg-black/40 p-0 sm:place-items-center sm:p-4">
      <form onSubmit={save} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-background p-4 sm:rounded-2xl">
        <h3 className="text-lg font-semibold">{renter ? "Edit renter" : "Add renter"}</h3>
        <p className="mt-1 text-sm text-muted-foreground">Type their car. Phone, plate, and VIN can stay blank.</p>
        <div className="mt-4 grid gap-3">
          <Field label="Name">
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Company">
            <select className="h-9 w-full rounded-lg border bg-card px-2 text-foreground" value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}>
              {books.companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Phone">
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Prefers">
              <select className="h-9 w-full rounded-lg border bg-card px-2 text-foreground" value={form.preferredContact} onChange={(e) => setForm({ ...form, preferredContact: e.target.value as Renter["preferredContact"] })}>
                <option value="text">Text</option>
                <option value="call">Call</option>
                <option value="email">Email</option>
              </select>
            </Field>
          </div>
          <Field label="Email">
            <Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <p className="text-sm font-medium">Type their car</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Year">
              <Input inputMode="numeric" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} />
            </Field>
            <Field label="Make">
              <Input list="makes" value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })} />
            </Field>
            <Field label="Model">
              <Input list="models" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
            </Field>
            <Field label="Plate">
              <Input value={form.plate} onChange={(e) => setForm({ ...form, plate: e.target.value })} />
            </Field>
          </div>
          <datalist id="makes">
            {books.makes.map((make) => (
              <option key={make.id} value={make.name} />
            ))}
          </datalist>
          <datalist id="models">
            {models.map((model) => (
              <option key={model.id} value={model.name} />
            ))}
          </datalist>
          <Field label="VIN">
            <Input value={form.vin} onChange={(e) => setForm({ ...form, vin: e.target.value })} />
          </Field>
          <Field label="Weekly rent">
            <Input inputMode="decimal" value={form.weeklyRate} onChange={(e) => setForm({ ...form, weeklyRate: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Lease start">
              <Input placeholder="Type 2026-03-01" value={form.leaseStart} onChange={(e) => setForm({ ...form, leaseStart: e.target.value })} />
            </Field>
            <Field label="Lease end">
              <Input placeholder="Type 2026-09-01" value={form.leaseEnd} onChange={(e) => setForm({ ...form, leaseEnd: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Insurance">
              <Input value={form.insuranceName} onChange={(e) => setForm({ ...form, insuranceName: e.target.value })} />
            </Field>
            <Field label="Insurance the company pays">
              <Input inputMode="decimal" value={form.insurancePrice} onChange={(e) => setForm({ ...form, insurancePrice: e.target.value })} />
            </Field>
          </div>
          <Field label="Notes">
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function Cars({ books, companyId }: { books: Books; companyId: string }) {
  const { act } = useBooks();
  const cars = books.vehicles.filter((vehicle) => inCompany(companyId, vehicle.companyId));
  const [form, setForm] = useState({ companyId: books.companies[0]?.id ?? "", year: "", make: "", model: "", plate: "", vin: "", weeklyRate: "", status: "available" });
  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-semibold">Cars</h2>
      <form
        className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-3"
        onSubmit={(event) => {
          event.preventDefault();
          void act("vehicle", form)
            .then(() => {
              toast("Car saved.");
              setForm({ ...form, year: "", make: "", model: "", plate: "", vin: "", weeklyRate: "" });
            })
            .catch((error: Error) => toast(error.message));
        }}
      >
        <Field label="Company">
          <select className="h-9 rounded-lg border bg-card px-2 text-foreground" value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}>
            {books.companies.map((company) => (
              <option key={company.id} value={company.id}>
                {company.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Year">
          <Input value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} />
        </Field>
        <Field label="Make">
          <Input list="car-makes" value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })} />
        </Field>
        <Field label="Model">
          <Input list="car-models" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
        </Field>
        <Field label="Plate">
          <Input value={form.plate} onChange={(e) => setForm({ ...form, plate: e.target.value })} />
        </Field>
        <Field label="VIN">
          <Input value={form.vin} onChange={(e) => setForm({ ...form, vin: e.target.value })} />
        </Field>
        <Field label="Weekly rent">
          <Input value={form.weeklyRate} onChange={(e) => setForm({ ...form, weeklyRate: e.target.value })} />
        </Field>
        <Field label="Status">
          <select className="h-9 rounded-lg border bg-card px-2 text-foreground" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="available">Available</option>
            <option value="rented">Rented</option>
            <option value="shop">In the shop</option>
            <option value="retired">Retired</option>
          </select>
        </Field>
        <div className="flex items-end">
          <Button type="submit" className="h-9">
            Save car
          </Button>
        </div>
        <datalist id="car-makes">
          {books.makes.map((make) => (
            <option key={make.id} value={make.name} />
          ))}
        </datalist>
        <datalist id="car-models">
          {books.models.map((model) => (
            <option key={model.id} value={model.name} />
          ))}
        </datalist>
      </form>
      <ul className="divide-y rounded-xl border bg-card">
        {cars.map((car) => (
          <li key={car.id} className="flex items-center justify-between px-4 py-3">
            <span>
              <span className="block font-medium">{carLabel(car)}</span>
              <span className="text-sm text-muted-foreground">
                {books.companies.find((c) => c.id === car.companyId)?.name} · {car.status} · {usd(car.weeklyRate)}
              </span>
            </span>
          </li>
        ))}
        {cars.length === 0 ? <li className="px-4 py-8 text-sm text-muted-foreground">No cars yet. Type one above.</li> : null}
      </ul>
    </div>
  );
}

function Money({ books, companyId }: { books: Books; companyId: string }) {
  const today = new Date();
  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() + 1 });
  const [paying, setPaying] = useState<{ renter: Renter; week: WeekNum } | null>(null);
  const renters = books.renters.filter((renter) => !renter.archived && inCompany(companyId, renter.companyId));
  const due = dueWeeks(cursor.year, cursor.month, today);
  const closed = isMonthClosed(cursor.year, cursor.month, today);
  const collected = books.payments
    .filter((payment) => payment.year === cursor.year && payment.month === cursor.month && inCompany(companyId, payment.companyId))
    .reduce((sum, payment) => sum + payment.amount, 0);
  const expenses = books.expenses.filter((expense) => {
    if (!inCompany(companyId, expense.companyId)) return false;
    const date = new Date(expense.date + "T12:00:00");
    return date.getFullYear() === cursor.year && date.getMonth() + 1 === cursor.month;
  });
  const spent = expenses.reduce((sum, expense) => sum + expense.amount, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold">Money</h2>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setCursor(shiftMonth(cursor.year, cursor.month, -1))}>
            Previous
          </Button>
          <span className="text-sm font-medium">{monthLabel(cursor.year, cursor.month)}</span>
          <Button variant="outline" onClick={() => setCursor(shiftMonth(cursor.year, cursor.month, 1))}>
            Next
          </Button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Rent collected" value={usd(collected)} hint="This month" />
        <Stat label="Expenses" value={usd(spent)} hint="This month" />
        <Stat label="Gross" value={usd(collected - spent)} hint="Rent minus expenses" />
      </div>
      <div className="space-y-3 md:hidden">
        {renters.map((renter) => (
          <div key={renter.id} className="rounded-xl border bg-card p-3">
            <p className="font-medium">{renter.name}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {([1, 2, 3, 4] as WeekNum[]).map((week) => {
                const payment = findPayment(books.payments, renter.id, cursor.year, cursor.month, week);
                const inLease = weekOverlapsLease(renter, cursor.year, cursor.month, week);
                const tone = weekTone(week, due, closed, payment?.amount ?? 0, renter.weeklyRate);
                return (
                  <button
                    key={week}
                    type="button"
                    className={`rounded-lg px-2 py-2 text-left text-sm ${inLease ? toneClass(tone) : "bg-transparent text-muted-foreground"}`}
                    onClick={() => setPaying({ renter, week })}
                  >
                    Week {week}: {!inLease ? "—" : payment ? usd(payment.amount) : tone === "future" ? "—" : "Open"}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="hidden overflow-x-auto rounded-xl border bg-card md:block">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b text-left text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Renter</th>
              {[1, 2, 3, 4].map((week) => (
                <th key={week} className="px-3 py-2 font-medium">
                  Week {week}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {renters.map((renter) => (
              <tr key={renter.id} className="border-b last:border-0">
                <td className="px-3 py-2">
                  <div className="font-medium">{renter.name}</div>
                  <div className="text-xs text-muted-foreground">{usd(renter.weeklyRate)}</div>
                </td>
                {([1, 2, 3, 4] as WeekNum[]).map((week) => {
                  const payment = findPayment(books.payments, renter.id, cursor.year, cursor.month, week);
                  const inLease = weekOverlapsLease(renter, cursor.year, cursor.month, week);
                  const tone = weekTone(week, due, closed, payment?.amount ?? 0, renter.weeklyRate);
                  return (
                    <td key={week} className="px-3 py-2">
                      <button
                        type="button"
                        className={`w-full rounded-lg px-2 py-2 text-left ${inLease ? toneClass(tone) : "text-muted-foreground"}`}
                        onClick={() => setPaying({ renter, week })}
                      >
                        {!inLease ? "—" : payment ? usd(payment.amount) : tone === "future" ? "—" : "Open"}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {renters.length === 0 ? <p className="px-4 py-6 text-sm text-muted-foreground">No renters to bill.</p> : null}
      </div>
      <ExpenseBox books={books} companyId={companyId} expenses={expenses} />
      {paying ? (
        <PayForm
          renter={paying.renter}
          week={paying.week}
          year={cursor.year}
          month={cursor.month}
          existing={findPayment(books.payments, paying.renter.id, cursor.year, cursor.month, paying.week)?.amount}
          onClose={() => setPaying(null)}
        />
      ) : null}
    </div>
  );
}

function toneClass(tone: string) {
  if (tone === "paid") return "bg-primary text-primary-foreground";
  if (tone === "late") return "bg-[#3a241c] text-[#f0b2a4]";
  if (tone === "partial") return "bg-[#3a2e18] text-primary";
  if (tone === "due") return "bg-secondary text-foreground";
  return "bg-transparent text-muted-foreground";
}

function PayForm({
  renter,
  week,
  year,
  month,
  existing,
  onClose,
}: {
  renter: Renter;
  week: WeekNum;
  year: number;
  month: number;
  existing?: number;
  onClose: () => void;
}) {
  const { act } = useBooks();
  const [amount, setAmount] = useState(String(existing ?? renter.weeklyRate));
  const [paidOn, setPaidOn] = useState(todayIso());
  const [note, setNote] = useState("");
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/40 p-4">
      <form
        className="w-full max-w-sm rounded-2xl bg-background p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void act("payment", { renterId: renter.id, year, month, week, amount, paidOn, note })
            .then(() => {
              toast("Payment saved for everyone.");
              onClose();
            })
            .catch((error: Error) => toast(error.message));
        }}
      >
        <h3 className="font-semibold">
          {renter.name} · week {week}
        </h3>
        <div className="mt-3 grid gap-3">
          <Field label="Amount">
            <Input value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Paid on">
            <Input placeholder="Type 2026-03-01" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
          </Field>
          <Field label="Note">
            <Input value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          {existing ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void act("clearPayment", { renterId: renter.id, year, month, week }).then(onClose);
              }}
            >
              Clear
            </Button>
          ) : null}
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Save payment</Button>
        </div>
      </form>
    </div>
  );
}

function ExpenseBox({ books, companyId, expenses }: { books: Books; companyId: string; expenses: Books["expenses"] }) {
  const { act } = useBooks();
  const [form, setForm] = useState({
    id: "",
    companyId: companyId === "all" ? books.companies[0]?.id ?? "" : companyId,
    date: todayIso(),
    category: books.categories[0]?.name ?? "Other",
    amount: "",
    note: "",
    vehicleId: "",
  });
  return (
    <section className="rounded-xl border bg-card p-4">
      <h3 className="font-medium">Expenses</h3>
      <form
        className="mt-3 grid gap-3 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void act("expense", form)
            .then(() => {
              toast("Expense saved.");
              setForm({ ...form, id: "", amount: "", note: "" });
            })
            .catch((error: Error) => toast(error.message));
        }}
      >
        <Field label="What it was for">
          <Input list="categories" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        </Field>
        <Field label="Category">
          <Input list="categories" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
        </Field>
        <Field label="Amount">
          <Input value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        </Field>
        <Field label="Date">
          <Input placeholder="Type 2026-03-01" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
        </Field>
        <Field label="Company">
          <select className="h-9 rounded-lg border bg-card px-2 text-foreground" value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}>
            {books.companies.map((company) => (
              <option key={company.id} value={company.id}>
                {company.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="flex items-end">
          <Button type="submit">{form.id ? "Update expense" : "Add expense"}</Button>
        </div>
        <datalist id="categories">
          {books.categories.map((category) => (
            <option key={category.id} value={category.name} />
          ))}
        </datalist>
      </form>
      <ul className="mt-4 divide-y">
        {expenses.map((expense) => (
          <li key={expense.id}>
            <button
              type="button"
              className="flex w-full items-center justify-between py-2 text-left text-sm"
              onClick={() =>
                setForm({
                  id: expense.id,
                  companyId: expense.companyId,
                  date: expense.date,
                  category: expense.category,
                  amount: String(expense.amount),
                  note: expense.note,
                  vehicleId: expense.vehicleId,
                })
              }
            >
              <span>
                {expense.note || expense.category} · {prettyDate(expense.date)}
              </span>
              <span>{usd(expense.amount)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Issues({ books, companyId }: { books: Books; companyId: string }) {
  const { act } = useBooks();
  const [kind, setKind] = useState<"ticket" | "toll">("ticket");
  const renters = books.renters.filter((renter) => !renter.archived && inCompany(companyId, renter.companyId));
  const charges = books.charges.filter((charge) => charge.kind === kind && inCompany(companyId, charge.companyId));
  const [form, setForm] = useState({ renterId: renters[0]?.id ?? "", amount: "", description: "", issuedOn: todayIso() });

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Button variant={kind === "ticket" ? "default" : "outline"} onClick={() => setKind("ticket")}>
          Tickets
        </Button>
        <Button variant={kind === "toll" ? "default" : "outline"} onClick={() => setKind("toll")}>
          Tolls
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        The company can pay the city or the toll road even when the renter has not paid the company back. Those two payments are tracked separately.
      </p>
      <form
        className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void act("charge", { ...form, kind })
            .then(() => {
              toast("Saved.");
              setForm({ ...form, amount: "", description: "" });
            })
            .catch((error: Error) => toast(error.message));
        }}
      >
        <Field label="Renter">
          <select className="h-9 rounded-lg border bg-card px-2 text-foreground" value={form.renterId} onChange={(e) => setForm({ ...form, renterId: e.target.value })}>
            {renters.map((renter) => (
              <option key={renter.id} value={renter.id}>
                {renter.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Amount">
          <Input value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        </Field>
        <Field label="What happened">
          <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
        <Field label="Date">
          <Input placeholder="Type 2026-03-01" value={form.issuedOn} onChange={(e) => setForm({ ...form, issuedOn: e.target.value })} />
        </Field>
        <Button type="submit">Add {kind}</Button>
      </form>
      <ul className="space-y-2">
        {charges.map((charge) => (
          <ChargeRow key={charge.id} charge={charge} renter={books.renters.find((renter) => renter.id === charge.renterId)} />
        ))}
        {charges.length === 0 ? <li className="text-sm text-muted-foreground">None in this view.</li> : null}
      </ul>
    </div>
  );
}

function ChargeRow({ charge, renter }: { charge: Charge; renter?: Renter }) {
  const { act } = useBooks();
  return (
    <li className="rounded-xl border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium">{renter?.name ?? "Renter"}</p>
          <p className="text-sm text-muted-foreground">
            {charge.description || "No description"} · {prettyDate(charge.issuedOn)} · {usd(charge.amount)}
          </p>
        </div>
        <Button variant="outline" onClick={() => void act("removeCharge", { id: charge.id })}>
          Remove
        </Button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant={charge.ownerPaidAmount >= charge.amount ? "default" : "outline"}
          onClick={() => void act("chargePaid", { id: charge.id, side: "owner", paid: charge.ownerPaidAmount < charge.amount })}
        >
          {charge.ownerPaidAmount >= charge.amount ? "Company paid" : "Mark company paid"}
        </Button>
        <Button
          variant={charge.renterPaidAmount >= charge.amount || !charge.renterOwes ? "default" : "outline"}
          onClick={() => void act("chargePaid", { id: charge.id, side: "renter", paid: charge.renterPaidAmount < charge.amount })}
        >
          {!charge.renterOwes ? "Renter does not owe" : charge.renterPaidAmount >= charge.amount ? "Renter paid us" : "Mark renter paid"}
        </Button>
      </div>
    </li>
  );
}

function Files({ books, companyId }: { books: Books; companyId: string }) {
  const { act, refresh } = useBooks();
  const renters = books.renters.filter((renter) => !renter.archived && inCompany(companyId, renter.companyId));
  const [renterId, setRenterId] = useState(renters[0]?.id ?? "");
  const [kind, setKind] = useState("license");
  const docs = books.documents.filter((doc) => inCompany(companyId, doc.companyId));

  async function upload(file: File) {
    const renter = books.renters.find((item) => item.id === renterId);
    if (!renter) {
      toast("Pick a renter first.");
      return;
    }
    const contentBase64 = await fileToBase64(file);
    await act("document", {
      companyId: renter.companyId,
      renterId: renter.id,
      kind,
      name: file.name,
      mime: file.type,
      contentBase64,
    });
    await refresh();
    toast("File saved to the shared books.");
  }

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-semibold">Files</h2>
      <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-3">
        <Field label="Renter">
          <select className="h-9 rounded-lg border bg-card px-2 text-foreground" value={renterId} onChange={(e) => setRenterId(e.target.value)}>
            {renters.map((renter) => (
              <option key={renter.id} value={renter.id}>
                {renter.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Kind">
          <select className="h-9 rounded-lg border bg-card px-2 text-foreground" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="license">License or ID</option>
            <option value="agreement">Signed agreement</option>
            <option value="lease">Lease contract</option>
            <option value="receipt">Receipt</option>
            <option value="other">Other</option>
          </select>
        </Field>
        <Field label="Upload from this computer or phone">
          <Input
            type="file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file).catch((error: Error) => toast(error.message));
            }}
          />
        </Field>
      </div>
      <ul className="divide-y rounded-xl border bg-card">
        {docs.map((doc) => (
          <li key={doc.id} className="flex items-center justify-between px-4 py-3 text-sm">
            <a className="text-primary underline" href={`/api/documents/${doc.id}`}>
              {doc.name}
            </a>
            <span className="text-muted-foreground">{books.renters.find((renter) => renter.id === doc.renterId)?.name}</span>
          </li>
        ))}
        {docs.length === 0 ? <li className="px-4 py-8 text-sm text-muted-foreground">No files yet.</li> : null}
      </ul>
    </div>
  );
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.split(",")[1] ?? "");
    };
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });
}

function ImportSheet({ books, companyId }: { books: Books; companyId: string }) {
  const { refresh } = useBooks();
  const [kind, setKind] = useState<SheetKind>("renters");
  const [link, setLink] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{ headers: string[]; rows: string[][]; map: Record<string, number>; rowCount: number } | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(previewOnly: boolean) {
    setBusy(true);
    const form = new FormData();
    form.set("kind", kind);
    form.set("companyId", companyId === "all" ? books.companies[0]?.id ?? "" : companyId);
    if (link) form.set("link", link);
    if (file) form.set("file", file);
    if (previewOnly) form.set("preview", "1");
    if (preview && !previewOnly) form.set("map", JSON.stringify(preview.map));
    const response = await fetch("/api/import", { method: "POST", body: form });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      toast(data.error || "Could not read that sheet.");
      return;
    }
    if (previewOnly) setPreview(data);
    else {
      toast(`Imported. Added ${data.added}, updated ${data.updated}, skipped ${data.skipped}.`);
      await refresh();
    }
  }

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-semibold">Bring in a spreadsheet</h2>
      <p className="text-sm text-muted-foreground">
        Upload a CSV or Excel file from a computer or phone. A Google Sheets link also works when the sheet is shared so anyone with the link can view.
      </p>
      <div className="grid gap-3 rounded-xl border bg-card p-4">
        <Field label="This sheet contains">
          <select className="h-9 rounded-lg border bg-card px-2 text-foreground" value={kind} onChange={(e) => setKind(e.target.value as SheetKind)}>
            <option value="renters">Renters</option>
            <option value="vehicles">Cars</option>
            <option value="payments">Rent payments</option>
            <option value="expenses">Expenses</option>
          </select>
        </Field>
        <Field label="File">
          <Input type="file" accept=".csv,.xlsx,.txt,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </Field>
        <Field label="Or a Google Sheets link">
          <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" />
        </Field>
        <Button disabled={busy} onClick={() => void send(true)}>
          {busy ? "Reading…" : "Preview columns"}
        </Button>
      </div>
      {preview ? (
        <div className="space-y-3 rounded-xl border bg-card p-4">
          <p className="text-sm">{preview.rowCount} rows. Match each field to a column.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {SHEET_FIELDS[kind].map((field) => (
              <Field key={field.key} label={field.label}>
                <select
                  className="h-9 rounded-lg border bg-card px-2 text-foreground"
                  value={preview.map[field.key] ?? -1}
                  onChange={(e) => setPreview({ ...preview, map: { ...preview.map, [field.key]: Number(e.target.value) } })}
                >
                  <option value={-1}>Skip</option>
                  {preview.headers.map((header, index) => (
                    <option key={header + index} value={index}>
                      {header}
                    </option>
                  ))}
                </select>
              </Field>
            ))}
          </div>
          <Button disabled={busy} onClick={() => void send(false)}>
            Import into the shared books
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function Setup({ books }: { books: Books }) {
  const { act } = useBooks();
  const [company, setCompany] = useState({ id: "", name: "", mark: "" });
  const [make, setMake] = useState("");
  const [model, setModel] = useState({ make: "", model: "" });
  const [category, setCategory] = useState("");
  const [passwords, setPasswords] = useState({ current: "", next: "", again: "" });
  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-semibold">Setup</h2>
      <p className="text-sm text-muted-foreground">Companies, makes, models, and expense categories stay available to everyone.</p>
      <section className="rounded-xl border bg-card p-4">
        <h3 className="font-medium">Office password</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Everyone uses this one password. Use more than 10 characters. Changing it locks every phone, including this one.
        </p>
        <form
          className="mt-3 grid gap-2 sm:grid-cols-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (passwords.next !== passwords.again) {
              toast("The new passwords do not match.");
              return;
            }
            void act("changePassword", { current: passwords.current, next: passwords.next })
              .then(() => {
                toast("Password changed. Sign in again.");
                window.location.reload();
              })
              .catch((error: Error) => toast(error.message));
          }}
        >
          <Input type="password" autoComplete="current-password" placeholder="Current password" value={passwords.current} onChange={(e) => setPasswords({ ...passwords, current: e.target.value })} />
          <Input type="password" minLength={11} autoComplete="new-password" placeholder="New password" value={passwords.next} onChange={(e) => setPasswords({ ...passwords, next: e.target.value })} />
          <Input type="password" minLength={11} autoComplete="new-password" placeholder="New password again" value={passwords.again} onChange={(e) => setPasswords({ ...passwords, again: e.target.value })} />
          <Button type="submit">Change password</Button>
        </form>
        <Button
          className="mt-3"
          variant="outline"
          onClick={() => {
            if (!window.confirm("Lock every phone that is signed in, including this one?")) return;
            void act("lockAll").then(() => {
              void fetch("/api/logout", { method: "POST" }).then(() => window.location.reload());
            });
          }}
        >
          Lock every phone
        </Button>
      </section>
      <section className="rounded-xl border bg-card p-4">
        <h3 className="font-medium">Companies</h3>
        <ul className="mt-2 space-y-1 text-sm">
          {books.companies.map((item) => (
            <li key={item.id}>
              <button type="button" className="underline" onClick={() => setCompany(item)}>
                {item.name} ({item.mark})
              </button>
            </li>
          ))}
        </ul>
        <form
          className="mt-3 grid gap-2 sm:grid-cols-3"
          onSubmit={(event) => {
            event.preventDefault();
            void act("company", company).then(() => {
              toast("Company saved.");
              setCompany({ id: "", name: "", mark: "" });
            });
          }}
        >
          <Input placeholder="Company name" value={company.name} onChange={(e) => setCompany({ ...company, name: e.target.value })} />
          <Input placeholder="Short mark" value={company.mark} onChange={(e) => setCompany({ ...company, mark: e.target.value })} />
          <Button type="submit">{company.id ? "Rename company" : "Add company"}</Button>
        </form>
      </section>
      <section className="grid gap-4 sm:grid-cols-2">
        <form
          className="rounded-xl border bg-card p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void act("make", { name: make }).then(() => {
              toast("Make saved.");
              setMake("");
            });
          }}
        >
          <h3 className="font-medium">Makes</h3>
          <p className="mt-2 text-sm text-muted-foreground">{books.makes.map((item) => item.name).join(", ") || "None yet"}</p>
          <div className="mt-3 flex gap-2">
            <Input value={make} onChange={(e) => setMake(e.target.value)} placeholder="Toyota" />
            <Button type="submit">Add</Button>
          </div>
        </form>
        <form
          className="rounded-xl border bg-card p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void act("model", model).then(() => {
              toast("Model saved.");
              setModel({ make: "", model: "" });
            });
          }}
        >
          <h3 className="font-medium">Models</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            {books.models
              .map((item) => {
                const make = books.makes.find((entry) => entry.id === item.makeId)?.name;
                return make ? `${make} ${item.name}` : item.name;
              })
              .join(", ") || "None yet"}
          </p>
          <div className="mt-3 grid gap-2">
            <Input value={model.make} onChange={(e) => setModel({ ...model, make: e.target.value })} placeholder="Make" />
            <Input value={model.model} onChange={(e) => setModel({ ...model, model: e.target.value })} placeholder="Model" />
            <Button type="submit">Add model</Button>
          </div>
        </form>
      </section>
      <form
        className="rounded-xl border bg-card p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void act("category", { name: category }).then(() => {
            toast("Category saved.");
            setCategory("");
          });
        }}
      >
        <h3 className="font-medium">Expense categories</h3>
        <p className="mt-2 text-sm text-muted-foreground">{books.categories.map((item) => item.name).join(", ")}</p>
        <div className="mt-3 flex gap-2">
          <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Tolls reimbursement" />
          <Button type="submit">Add</Button>
        </div>
      </form>
    </div>
  );
}
