import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { ConfigWarning } from "@/components/ConfigWarning";
import { BatchExport } from "@/components/BatchExport";
import { fmtDate, fmtNum } from "@/lib/format";
import { formatCode } from "@/lib/qr";
import type { QrBatch, QrStats } from "@/lib/types";

export const metadata: Metadata = { title: "Tablero" };

const CARDS: { key: keyof QrStats; label: string; href: string; tone: string }[] = [
  { key: "total", label: "Códigos generados", href: "/admin/codigos", tone: "bg-navy-900 text-white" },
  { key: "available", label: "Disponibles", href: "/admin/codigos?estado=available", tone: "bg-white" },
  { key: "assigned", label: "Asignados", href: "/admin/codigos?estado=assigned", tone: "bg-white" },
  { key: "active", label: "Activados", href: "/admin/codigos?estado=active", tone: "bg-mint-100" },
  { key: "inactive", label: "Desactivados", href: "/admin/codigos?estado=inactive", tone: "bg-white" },
];

export default async function DashboardPage() {
  const supabase = await createClient();
  const [{ data: statsData, error: statsError }, { data: batches }] = await Promise.all([
    supabase.rpc("qr_stats"),
    supabase.from("qr_batches").select("id, quantity, first_seq, last_seq, created_at").order("created_at", { ascending: false }).limit(10),
  ]);
  const s = (Array.isArray(statsData) ? statsData[0] : statsData) as QrStats | undefined;
  const stats: QrStats = {
    total: Number(s?.total ?? 0),
    available: Number(s?.available ?? 0),
    assigned: Number(s?.assigned ?? 0),
    active: Number(s?.active ?? 0),
    inactive: Number(s?.inactive ?? 0),
  };

  return (
    <div className="mx-auto max-w-6xl">
      <ConfigWarning />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">Tablero</h1>
          <p className="mt-1 text-navy-700">Resumen de los identificadores QR.</p>
        </div>
        <Link href="/admin/generar" className="btn-accent">+ Generar códigos</Link>
      </div>

      {statsError && (
        <p role="alert" className="mt-6 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          No se pudieron leer los totales: {statsError.message}
        </p>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        {CARDS.map((c) => (
          <Link key={c.key} href={c.href}
            className={`card group p-4 transition-shadow hover:shadow-md sm:p-5 ${c.tone} ${c.key === "total" ? "col-span-2 lg:col-span-1" : ""}`}>
            <p className={`text-sm font-medium ${c.key === "total" ? "text-navy-200" : "text-navy-700"}`}>{c.label}</p>
            <p className="mt-2 text-3xl font-bold tabular-nums">{fmtNum(stats[c.key])}</p>
            {c.key !== "total" && stats.total > 0 && (
              <p className="mt-1 text-xs text-navy-600">{Math.round((stats[c.key] / stats.total) * 100)}% del total</p>
            )}
          </Link>
        ))}
      </div>

      <section className="card mt-8 overflow-hidden">
        <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4">
          <h2 className="font-semibold">Lotes recientes</h2>
          <Link href="/admin/codigos" className="text-sm font-medium text-mint-700 hover:underline">Ver todos los códigos</Link>
        </div>
        {!batches || batches.length === 0 ? (
          <div className="p-8 text-center text-navy-700">
            <p>Todavía no hay códigos.</p>
            <Link href="/admin/generar" className="btn-primary mt-4">Generar el primer lote</Link>
          </div>
        ) : (
          <ul className="divide-y divide-navy-100">
            {(batches as QrBatch[]).map((b) => {
              const first = formatCode(b.first_seq);
              const last = formatCode(b.last_seq);
              return (
                <li key={b.id} className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="font-mono font-semibold">
                      {first === last ? first : `${first} – ${last}`}
                    </p>
                    <p className="text-sm text-navy-700">
                      {fmtNum(b.quantity)} {b.quantity === 1 ? "código" : "códigos"} · {fmtDate(b.created_at)}
                    </p>
                  </div>
                  <BatchExport batchId={b.id} label={first === last ? first : `${first}-${last}`} size="sm" />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
