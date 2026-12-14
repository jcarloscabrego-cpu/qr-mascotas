"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { BATCH_SIZES } from "@/lib/config";
import { formatCode } from "@/lib/qr";
import { fmtNum } from "@/lib/format";
import { BatchExport } from "@/components/BatchExport";

interface Result {
  batch_id: string;
  first_code: string;
  last_code: string;
  quantity: number;
}

export function GeneratorForm({ lastSeq }: { lastSeq: number }) {
  const router = useRouter();
  const [quantity, setQuantity] = useState<number>(10);
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [nextSeq, setNextSeq] = useState(lastSeq + 1);

  const remaining = 999999 - (nextSeq - 1);
  const tooMany = quantity > remaining;

  async function generate() {
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { data, error } = await supabase.rpc("generate_qr_codes", { p_quantity: quantity });
    setLoading(false);
    setConfirming(false);
    if (error) {
      setError(error.message);
      return;
    }
    const r = (Array.isArray(data) ? data[0] : data) as Result;
    setResult(r);
    setNextSeq(Number(r.last_code) + 1);
    router.refresh();
  }

  return (
    <div className="mt-6 space-y-6">
      <section className="card p-5 sm:p-6">
        <h2 className="font-semibold">¿Cuántos códigos quieres generar?</h2>
        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6" role="radiogroup" aria-label="Cantidad">
          {BATCH_SIZES.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={quantity === n}
              onClick={() => { setQuantity(n); setConfirming(false); }}
              className={`rounded-xl border-2 px-3 py-3 text-center transition-colors ${
                quantity === n ? "border-mint-500 bg-mint-50 text-navy-950" : "border-navy-100 bg-white hover:border-navy-200"
              }`}>
              <span className="block text-lg font-bold tabular-nums">{fmtNum(n)}</span>
              <span className="block text-xs text-navy-700">{n === 1 ? "individual" : "lote"}</span>
            </button>
          ))}
        </div>

        <div className="mt-5 rounded-xl bg-navy-50 p-4 text-sm">
          {remaining <= 0 ? (
            <p>Se alcanzó el límite de 999,999 códigos.</p>
          ) : (
            <p>
              Se crearán los códigos{" "}
              <strong className="font-mono">{formatCode(Math.min(nextSeq, 999999))}</strong>
              {quantity > 1 && !tooMany && (
                <> al <strong className="font-mono">{formatCode(nextSeq + quantity - 1)}</strong></>
              )}
              .{" "}
              <span className="text-navy-700">El número final lo asigna la base de datos al momento de generar.</span>
            </p>
          )}
          {tooMany && remaining > 0 && <p className="mt-1 text-red-700">Solo quedan {fmtNum(remaining)} números disponibles.</p>}
        </div>

        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">No se pudo generar: {error}</p>}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          {!confirming ? (
            <button type="button" className="btn-primary" disabled={tooMany || remaining <= 0}
              onClick={() => setConfirming(true)}>
              Generar {fmtNum(quantity)} {quantity === 1 ? "código" : "códigos"}
            </button>
          ) : (
            <>
              <button type="button" className="btn-accent" onClick={generate} disabled={loading}>
                {loading ? "Generando…" : `Sí, generar ${fmtNum(quantity)}`}
              </button>
              <button type="button" className="btn-outline" onClick={() => setConfirming(false)} disabled={loading}>
                Cancelar
              </button>
              <p className="w-full text-xs text-navy-700">Los códigos generados no se borran; si no se usan, se pueden desactivar.</p>
            </>
          )}
        </div>
      </section>

      {result && (
        <section className="card border-mint-300 bg-mint-50 p-5 sm:p-6" aria-live="polite">
          <p className="text-sm font-semibold text-mint-700">Listo</p>
          <h2 className="mt-1 text-xl font-bold">
            {result.quantity === 1 ? (
              <>Se generó el código <span className="font-mono">{result.first_code}</span></>
            ) : (
              <>Se generaron {fmtNum(result.quantity)} códigos: <span className="font-mono">{result.first_code} – {result.last_code}</span></>
            )}
          </h2>
          <p className="mt-2 text-sm text-navy-700">Descárgalos o prepara la hoja de impresión:</p>
          <div className="mt-4">
            <BatchExport batchId={result.batch_id} label={result.quantity === 1 ? result.first_code : `${result.first_code}-${result.last_code}`} />
          </div>
          <Link href={`/admin/codigos?q=&lote=${result.batch_id}`} className="mt-4 inline-block text-sm font-medium text-mint-700 hover:underline">
            Ver estos códigos en la tabla
          </Link>
        </section>
      )}
    </div>
  );
}
