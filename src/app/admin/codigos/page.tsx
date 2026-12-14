import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { ConfigWarning } from "@/components/ConfigWarning";
import { applyFilters, cleanSearch, parseStatus, parseUuid, ROW_COLUMNS } from "@/lib/queries";
import { STATUSES, STATUS_LABEL, type QrCodeRow } from "@/lib/types";
import { CodesTable } from "./CodesTable";
import { fmtNum } from "@/lib/format";

export const metadata: Metadata = { title: "Códigos" };

const PAGE_SIZES = [25, 50, 100, 250];

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function CodesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = cleanSearch(one(sp.q));
  const status = parseStatus(one(sp.estado));
  const batchId = parseUuid(one(sp.lote));
  const perPage = PAGE_SIZES.includes(Number(one(sp.por))) ? Number(one(sp.por)) : 50;
  const page = Math.max(1, Math.floor(Number(one(sp.pagina)) || 1));

  const supabase = await createClient();
  let query = supabase.from("qr_codes_admin").select(ROW_COLUMNS, { count: "exact" });
  query = applyFilters(query, { q, status, batchId });
  const from = (page - 1) * perPage;
  const { data, count, error } = await query.order("seq", { ascending: false }).range(from, from + perPage - 1);

  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / perPage));

  const link = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status) params.set("estado", status);
    if (batchId) params.set("lote", batchId);
    if (perPage !== 50) params.set("por", String(perPage));
    if (p > 1) params.set("pagina", String(p));
    const s = params.toString();
    return `/admin/codigos${s ? `?${s}` : ""}`;
  };

  return (
    <div className="mx-auto max-w-7xl">
      <ConfigWarning />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">Códigos</h1>
          <p className="mt-1 text-navy-700">{fmtNum(total)} {total === 1 ? "resultado" : "resultados"}</p>
        </div>
        <Link href="/admin/generar" className="btn-accent">+ Generar</Link>
      </div>

      <form method="get" className="card mt-6 grid gap-3 p-4 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
        <div>
          <label htmlFor="q" className="label">Buscar</label>
          <input id="q" name="q" defaultValue={q} className="input" placeholder="Código (ej. 000123) o nombre de mascota" />
        </div>
        <div>
          <label htmlFor="estado" className="label">Estado</label>
          <select id="estado" name="estado" defaultValue={status ?? ""} className="input">
            <option value="">Todos</option>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="por" className="label">Por página</label>
          <select id="por" name="por" defaultValue={String(perPage)} className="input">
            {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        {batchId && <input type="hidden" name="lote" value={batchId} />}
        <div className="flex gap-2">
          <button type="submit" className="btn-primary flex-1">Buscar</button>
          {(q || status || batchId) && <Link href="/admin/codigos" className="btn-outline">Limpiar</Link>}
        </div>
      </form>
      {batchId && (
        <p className="mt-3 text-sm text-navy-700">
          Mostrando solo un lote. <Link href="/admin/codigos" className="font-medium text-mint-700 hover:underline">Ver todos</Link>
        </p>
      )}

      {error ? (
        <p role="alert" className="mt-6 rounded-lg bg-red-50 p-3 text-sm text-red-700">No se pudieron cargar los códigos: {error.message}</p>
      ) : (
        <CodesTable rows={(data ?? []) as QrCodeRow[]} total={total} filters={{ q, status, batchId }} />
      )}

      {pages > 1 && (
        <nav className="mt-6 flex items-center justify-between gap-2 text-sm" aria-label="Paginación">
          {page > 1 ? <Link className="btn-outline" href={link(page - 1)}>← Anterior</Link> : <span />}
          <span className="text-navy-700">Página {page} de {fmtNum(pages)}</span>
          {page < pages ? <Link className="btn-outline" href={link(page + 1)}>Siguiente →</Link> : <span />}
        </nav>
      )}
    </div>
  );
}
