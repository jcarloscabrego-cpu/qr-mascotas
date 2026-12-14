"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { QR_BASE_URL } from "@/lib/config";
import { buildLayout, buildQrUrl, qrToSvg } from "@/lib/qr";
import { fmtNum } from "@/lib/format";

const PAPERS = {
  letter: { label: "Carta (21.6 × 27.9 cm)", w: 215.9, h: 279.4, css: "letter" },
  a4: { label: "A4 (21 × 29.7 cm)", w: 210, h: 297, css: "A4" },
} as const;
type Paper = keyof typeof PAPERS;

const SIZES_MM = [20, 25, 30, 35, 40, 50];
const MARGIN_MM = 10;
const GAP_MM = 2;
const PAD_MM = 1.5; // espacio entre el QR y la línea de corte

export function PrintSheet({ codes }: { codes: string[] }) {
  const [paper, setPaper] = useState<Paper>("letter");
  const [sizeMm, setSizeMm] = useState(30);
  const [guides, setGuides] = useState(true);

  const ratio = useMemo(() => {
    const l = buildLayout(buildQrUrl(QR_BASE_URL, codes[0]));
    return l.height / l.width;
  }, [codes]);

  const svgs = useMemo(
    () => codes.map((c) => ({ code: c, svg: qrToSvg(c, buildQrUrl(QR_BASE_URL, c), { fixedSize: false }) })),
    [codes],
  );

  const p = PAPERS[paper];
  const cellW = sizeMm + PAD_MM * 2;
  const cellH = sizeMm * ratio + PAD_MM * 2;
  const cols = Math.max(1, Math.floor((p.w - 2 * MARGIN_MM + GAP_MM) / (cellW + GAP_MM)));
  const rows = Math.max(1, Math.floor((p.h - 2 * MARGIN_MM + GAP_MM) / (cellH + GAP_MM)));
  const perPage = cols * rows;
  const pages: (typeof svgs)[] = [];
  for (let i = 0; i < svgs.length; i += perPage) pages.push(svgs.slice(i, i + perPage));

  return (
    <div>
      <style>{`@media print { @page { size: ${p.css}; margin: 0; } }`}</style>

      <div className="mx-auto mb-6 max-w-5xl print:hidden">
        <Link href="/admin/codigos" className="text-sm font-medium text-mint-700 hover:underline">← Códigos</Link>
        <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Hoja de impresión</h1>
        <p className="mt-1 text-navy-700">
          {fmtNum(codes.length)} códigos · {cols} × {rows} = {perPage} por hoja · {fmtNum(pages.length)} {pages.length === 1 ? "hoja" : "hojas"}
        </p>
        <div className="card mt-4 grid gap-4 p-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
          <div>
            <label className="label" htmlFor="paper">Papel</label>
            <select id="paper" className="input" value={paper} onChange={(e) => setPaper(e.target.value as Paper)}>
              {(Object.keys(PAPERS) as Paper[]).map((k) => <option key={k} value={k}>{PAPERS[k].label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="size">Ancho de cada QR</label>
            <select id="size" className="input" value={sizeMm} onChange={(e) => setSizeMm(Number(e.target.value))}>
              {SIZES_MM.map((s) => <option key={s} value={s}>{(s / 10).toFixed(1)} cm</option>)}
            </select>
          </div>
          <label className="flex items-center gap-2 pb-2.5 text-sm">
            <input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} className="h-4 w-4 accent-mint-600" />
            Líneas de corte
          </label>
          <button type="button" className="btn-primary" onClick={() => window.print()}>Imprimir</button>
        </div>
        <p className="mt-3 text-xs text-navy-700">
          En el cuadro de impresión elige <strong>escala 100%</strong> (o &quot;tamaño real&quot;) y desactiva encabezados y pies de página
          para que las medidas sean exactas. Recomendado: 2.5 cm o más para un escaneo cómodo.
        </p>
      </div>

      <div className="space-y-6 print:space-y-0">
        {pages.map((page, i) => (
          <div
            key={i}
            className="mx-auto overflow-hidden bg-white shadow-md print:shadow-none"
            style={{
              width: `${p.w}mm`,
              height: `${p.h - 0.6}mm`,
              padding: `${MARGIN_MM}mm`,
              breakAfter: i < pages.length - 1 ? "page" : "auto",
            }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: `repeat(${cols}, ${cellW}mm)`,
                gridAutoRows: `${cellH}mm`,
                gap: `${GAP_MM}mm`,
                justifyContent: "center",
              }}
            >
              {page.map(({ code, svg }) => (
                <div
                  key={code}
                  style={{
                    padding: `${PAD_MM}mm`,
                    outline: guides ? "0.2mm dashed #9aa8b8" : "none",
                    breakInside: "avoid",
                  }}
                >
                  <div style={{ width: `${sizeMm}mm` }} className="[&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
                    dangerouslySetInnerHTML={{ __html: svg }} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
