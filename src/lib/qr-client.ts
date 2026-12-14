"use client";

import JSZip from "jszip";
import { buildLayout, qrToSvg, buildCsv, buildQrUrl, type CsvRow } from "./qr";

/** Dibuja el QR en un canvas con pixeles enteros por módulo (nítido para imprimir). */
export async function qrToPngBlob(code: string, url: string, targetWidth = 1200): Promise<Blob> {
  const layout = buildLayout(url);
  const scale = Math.max(4, Math.floor(targetWidth / layout.width));
  const w = layout.width * scale;
  const h = layout.height * scale;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("El navegador no permite dibujar imágenes");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#000000";
  for (let r = 0; r < layout.size; r++) {
    for (let c = 0; c < layout.size; c++) {
      if (layout.modules[r][c]) {
        ctx.fillRect((c + layout.quiet) * scale, (r + layout.quiet) * scale, scale, scale);
      }
    }
  }
  if (layout.labelHeight > 0) {
    const fontPx = Math.round(layout.labelHeight * scale * 0.62);
    ctx.font = `700 ${fontPx}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(code, w / 2, (layout.qrHeight + layout.labelHeight * 0.45) * scale);
  }
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No se pudo crear el PNG"))), "image/png"),
  );
}

export function downloadBlob(blob: Blob, filename: string) {
  const a = document.createElement("a");
  const href = URL.createObjectURL(blob);
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
}

export async function downloadPng(code: string, baseUrl: string) {
  const blob = await qrToPngBlob(code, buildQrUrl(baseUrl, code));
  downloadBlob(blob, `QR-${code}.png`);
}

export function downloadSvg(code: string, baseUrl: string) {
  const svg = qrToSvg(code, buildQrUrl(baseUrl, code));
  downloadBlob(new Blob([svg], { type: "image/svg+xml" }), `QR-${code}.svg`);
}

export function downloadCsv(rows: CsvRow[], baseUrl: string, filename: string) {
  downloadBlob(new Blob([buildCsv(rows, baseUrl)], { type: "text/csv;charset=utf-8" }), filename);
}

/** ZIP con carpeta png/, carpeta svg/ y codigos.csv */
export async function downloadZip(
  rows: CsvRow[],
  baseUrl: string,
  filename: string,
  onProgress?: (done: number, total: number) => void,
) {
  const zip = new JSZip();
  const png = zip.folder("png")!;
  const svg = zip.folder("svg")!;
  let done = 0;
  for (const r of rows) {
    const url = buildQrUrl(baseUrl, r.public_code);
    png.file(`QR-${r.public_code}.png`, await qrToPngBlob(r.public_code, url));
    svg.file(`QR-${r.public_code}.svg`, qrToSvg(r.public_code, url));
    done++;
    if (done % 10 === 0 || done === rows.length) {
      onProgress?.(done, rows.length);
      await new Promise((res) => setTimeout(res, 0)); // deja respirar a la página
    }
  }
  zip.file("codigos.csv", buildCsv(rows, baseUrl));
  const blob = await zip.generateAsync({ type: "blob", compression: "STORE" });
  downloadBlob(blob, filename);
}
