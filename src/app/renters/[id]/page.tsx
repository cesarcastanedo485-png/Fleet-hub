import { Suspense } from "react";
import { OfficeApp } from "@/components/office/office-app";

export default function RenterPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center text-sm">Loading renter…</main>}>
      <Renter params={params} />
    </Suspense>
  );
}

async function Renter({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OfficeApp view="renter" renterId={id} />;
}
