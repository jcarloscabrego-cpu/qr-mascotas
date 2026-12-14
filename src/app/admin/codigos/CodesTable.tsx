"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { QR_BASE_URL, QR_BASE_URL_ERROR } from "@/lib/config";
import { buildQrUrl, encodeRanges } from "@/lib/qr";
import { fetchAllCodes, type CodeFilters } from "@/lib/queries";
import { fmtDate, fmtNum } from "@/lib/format";
import type { QrCodeRow } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";
import { ExportButtons } from "@/components/ExportButtons";
import { DownloadButtons, StatusToggle } from "@/components/RowActions";

const MAX_SELECTION = 5000;

export function CodesTable({ rows, total, filters }: { rows: QrCodeRow[]; total: number; filters: CodeFilters }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Map<string, QrCodeRow>>(new Map());
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const selectedRows = useMemo(
    () => Array.from(selected.values()).sort((a, b) => a.seq - b.seq),
    [selected],
  );

  function toggle(row: QrCodeRow) {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(row.id)) next.delete(row.id);
      else next.set(row.id, row);
      return next;
    });
  }

  function togglePage() {
    setSelected((prev) => {
      const next = new Map(prev);
      if (allOnPage) rows.forEach((r) => next.delete(r.id));
      else rows.forEach((r) => next.set(r.id, r));
      return next;
    });
  }

  async function selectAllResults() {
    setBusy("Seleccionando…");
    try {
      const all = await fetchAllCodes(createClient(), filters, MAX_SELECTION);
      setSelected(new Map(all.map((r) => [r.id, r])));
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : "Error al seleccionar" });
    } finally {
      setBusy(null);
    }
  }

  async function bulkStatus(action: "activate" | "deactivate") {
    const ids = selectedRows.map((r) => r.id);
    if (action === "deactivate" && !confirm(`¿Desactivar ${fmtNum(ids.length)} códigos?`)) return;
    setBusy(action === "activate" ? "Activando…" : "Desactivando…");
    setMessage(null);
    const supabase = createClient();
    let changed = 0;
    for (let i = 0; i < ids.length; i += 1000) {
      const { data, error } = await supabase.rpc("set_qr_status", { p_ids: ids.slice(i, i + 1000), p_action: action });
      if (error) {
        setMessage({ ok: false, text: error.message });
        setBusy(null);
        return;
      }
      changed += Number(data ?? 0);
    }
    const skipped = ids.length - changed;
    setMessage({
      ok: true,
      text:
        `${fmtNum(changed)} ${action === "activate" ? "activados" : "desactivados"}.` +
        (skipped > 0
          ? action === "activate"
            ? ` ${fmtNum(skipped)} sin cambio (los disponibles necesitan una mascota asignada y los activados ya lo estaban).`
            : ` ${fmtNum(skipped)} ya estaban desactivados.`
          : ""),
    });
    setSelected(new Map());
    setBusy(null);
    router.refresh();
  }

  if (rows.length === 0) {
    return (
      <div className="card mt-6 p-10 text-center text-navy-700">
        <p>No hay códigos con estos filtros.</p>
      </div>
    );
  }

  const label = selectedRows.length
    ? selectedRows.length === 1
      ? selectedRows[0].public_code
      : `${selectedRows[0].public_code}-${selectedRows[selectedRows.length - 1].public_code}_${selectedRows.length}`
    : "seleccion";

  return (
    <div className="mt-6">
      {selected.size > 0 && (
        <div className="sticky top-14 z-10 mb-4 rounded-2xl border border-navy-800 bg-navy-900 p-4 text-white shadow-lg lg:top-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">
              <strong>{fmtNum(selected.size)}</strong> {selected.size === 1 ? "seleccionado" : "seleccionados"}
              <button type="button" className="ml-3 text-mint-300 underline-offset-4 hover:underline" onClick={() => setSelected(new Map())}>
                Quitar selección
              </button>
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-accent btn-sm" disabled={!!busy} onClick={() => bulkStatus("activate")}>Activar</button>
              <button type="button" className="btn-sm btn rounded-lg border border-red-300 bg-transparent text-red-200 hover:bg-red-900/40" disabled={!!busy} onClick={() => bulkStatus("deactivate")}>Desactivar</button>
            </div>
          </div>
          <div className="mt-3 [&_.btn-outline]:border-navy-700 [&_.btn-outline]:bg-navy-800 [&_.btn-outline]:text-white">
            <ExportButtons
              size="sm"
              filenameBase={`QR-${label}`}
              printHref={`/admin/imprimir?codigos=${encodeRanges(selectedRows.map((r) => r.seq))}`}
              getRows={async () => selectedRows}
            />
          </div>
          {busy && <p className="mt-2 text-xs text-mint-300">{busy}</p>}
        </div>
      )}

      {message && (
        <p role="status" className={`mb-4 rounded-lg p-3 text-sm ${message.ok ? "bg-mint-100 text-mint-700" : "bg-red-50 text-red-700"}`}>
          {message.text}
        </p>
      )}

      {allOnPage && total > rows.length && selected.size < Math.min(total, MAX_SELECTION) && (
        <p className="mb-3 text-sm text-navy-700">
          Seleccionaste los {fmtNum(rows.length)} de esta página.{" "}
          <button type="button" className="font-semibold text-mint-700 hover:underline" onClick={selectAllResults} disabled={!!busy}>
            Seleccionar los {fmtNum(Math.min(total, MAX_SELECTION))} resultados
          </button>
          {total > MAX_SELECTION && <> (máximo {fmtNum(MAX_SELECTION)} a la vez)</>}
        </p>
      )}

      {/* Tabla para pantallas medianas y grandes */}
      <div className="card hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-navy-100 bg-navy-50 text-xs uppercase tracking-wide text-navy-700">
            <tr>
              <th className="w-10 px-4 py-3">
                <input type="checkbox" aria-label="Seleccionar página" checked={allOnPage} onChange={togglePage} className="h-4 w-4 accent-mint-600" />
              </th>
              <th className="px-3 py-3">ID</th>
              <th className="px-3 py-3">URL asignada</th>
              <th className="px-3 py-3">Creación</th>
              <th className="px-3 py-3">Estado</th>
              <th className="px-3 py-3">Mascota</th>
              <th className="px-3 py-3">Activación</th>
              <th className="px-3 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-navy-100">
            {rows.map((r) => (
              <tr key={r.id} className={selected.has(r.id) ? "bg-mint-50" : "hover:bg-navy-50/60"}>
                <td className="px-4 py-3">
                  <input type="checkbox" aria-label={`Seleccionar ${r.public_code}`} checked={selected.has(r.id)} onChange={() => toggle(r)} className="h-4 w-4 accent-mint-600" />
                </td>
                <td className="px-3 py-3">
                  <Link href={`/admin/codigos/${r.public_code}`} className="font-mono font-semibold text-navy-900 hover:text-mint-700 hover:underline">
                    {r.public_code}
                  </Link>
                </td>
                <td className="max-w-[16rem] truncate px-3 py-3 font-mono text-xs text-navy-700">
                  {QR_BASE_URL_ERROR ? `/p/${r.public_code}` : buildQrUrl(QR_BASE_URL, r.public_code)}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-navy-700">{fmtDate(r.created_at)}</td>
                <td className="px-3 py-3"><StatusBadge status={r.status} /></td>
                <td className="px-3 py-3">{r.pet_name ?? <span className="text-navy-600/60">—</span>}</td>
                <td className="whitespace-nowrap px-3 py-3 text-navy-700">{fmtDate(r.activated_at)}</td>
                <td className="px-3 py-3">
                  <div className="flex items-center justify-end gap-1.5">
                    <DownloadButtons code={r.public_code} />
                    <Link href={`/admin/codigos/${r.public_code}`} className="btn-outline btn-sm">Ver</Link>
                    <StatusToggle id={r.id} status={r.status} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Tarjetas para celular */}
      <div className="space-y-3 md:hidden">
        <label className="flex items-center gap-2 px-1 text-sm text-navy-700">
          <input type="checkbox" checked={allOnPage} onChange={togglePage} className="h-4 w-4 accent-mint-600" />
          Seleccionar esta página
        </label>
        {rows.map((r) => (
          <div key={r.id} className={`card p-4 ${selected.has(r.id) ? "ring-2 ring-mint-500" : ""}`}>
            <div className="flex items-start justify-between gap-3">
              <label className="flex items-center gap-3">
                <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggle(r)} className="h-5 w-5 accent-mint-600" aria-label={`Seleccionar ${r.public_code}`} />
                <span className="font-mono text-lg font-bold">{r.public_code}</span>
              </label>
              <StatusBadge status={r.status} />
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
              <dt className="text-navy-600">Mascota</dt><dd>{r.pet_name ?? "—"}</dd>
              <dt className="text-navy-600">Creación</dt><dd>{fmtDate(r.created_at)}</dd>
              <dt className="text-navy-600">Activación</dt><dd>{fmtDate(r.activated_at)}</dd>
            </dl>
            <div className="mt-3 flex flex-wrap gap-2">
              <DownloadButtons code={r.public_code} />
              <Link href={`/admin/codigos/${r.public_code}`} className="btn-outline btn-sm">Ver detalle</Link>
              <StatusToggle id={r.id} status={r.status} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
