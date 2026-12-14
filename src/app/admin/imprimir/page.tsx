import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { decodeRanges } from "@/lib/qr";
import { fetchBatchCodes, parseUuid } from "@/lib/queries";
import { QR_BASE_URL_ERROR } from "@/lib/config";
import { ConfigWarning } from "@/components/ConfigWarning";
import { PrintSheet } from "./PrintSheet";

export const metadata: Metadata = { title: "Hoja de impresión" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function PrintPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const batchId = parseUuid(one(sp.lote));
  const ranges = one(sp.codigos) ?? "";
  const supabase = await createClient();

  let codes: string[] = [];
  let error: string | null = null;
  try {
    if (batchId) {
      codes = (await fetchBatchCodes(supabase, batchId)).map((r) => r.public_code);
    } else if (ranges) {
      const seqs = decodeRanges(ranges);
      const { data, error: e } = await supabase.rpc("qr_codes_by_seq", { p_seqs: seqs });
      if (e) throw new Error(e.message);
      codes = ((data ?? []) as { public_code: string }[]).map((r) => r.public_code);
    }
  } catch (e) {
    error = e instanceof Error ? e.message : "Error al cargar los códigos";
  }

  if (QR_BASE_URL_ERROR) {
    return (
      <div className="mx-auto max-w-3xl">
        <ConfigWarning />
        <Link href="/admin/codigos" className="btn-outline">Volver</Link>
      </div>
    );
  }

  if (error || codes.length === 0) {
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-bold">Hoja de impresión</h1>
        <p className="mt-2 text-navy-700">
          {error ?? "No hay códigos para imprimir. Selecciónalos en la tabla de códigos o desde un lote."}
        </p>
        <Link href="/admin/codigos" className="btn-outline mt-4">Ir a códigos</Link>
      </div>
    );
  }

  return <PrintSheet codes={codes} />;
}
