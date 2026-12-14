import QRCode from "qrcode";
import { STATUS_LABEL, type QrStatus } from "./types";

/** 1 -> "000001" */
export function formatCode(seq: number): string {
  if (!Number.isInteger(seq) || seq < 1 || seq > 999999) throw new Error(`Consecutivo fuera de rango: ${seq}`);
  return String(seq).padStart(6, "0");
}

export function isValidCode(code: string): boolean {
  return /^[0-9]{6}$/.test(code) && code !== "000000";
}

/** URL permanente que va dentro del QR. Solo lleva el código público, nunca datos del propietario. */
export function buildQrUrl(baseUrl: string, code: string): string {
  if (!isValidCode(code)) throw new Error(`Código inválido: ${code}`);
  return `${baseUrl.replace(/\/+$/, "")}/p/${code}`;
}

// ---------------------------------------------------------------------
// Dibujo del QR
// ---------------------------------------------------------------------

/** Nivel Q: tolera ~25% de daño, adecuado para llaveros que se rayan. */
export const QR_ERROR_LEVEL = "Q" as const;
/** Margen blanco (zona de silencio) en módulos. El estándar pide 4. */
export const QR_QUIET_ZONE = 4;

export interface QrLayout {
  size: number; // módulos por lado del QR
  modules: boolean[][]; // [fila][columna]
  quiet: number;
  width: number; // en módulos, con margen
  qrHeight: number; // alto del área del QR con margen
  labelHeight: number; // alto del área del número
  height: number; // alto total
}

export function buildLayout(text: string, opts: { label?: boolean } = {}): QrLayout {
  const qr = QRCode.create(text, { errorCorrectionLevel: QR_ERROR_LEVEL });
  const size = qr.modules.size;
  const data = qr.modules.data;
  const modules: boolean[][] = [];
  for (let r = 0; r < size; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c++) row.push(Boolean(data[r * size + c]));
    modules.push(row);
  }
  const quiet = QR_QUIET_ZONE;
  const width = size + quiet * 2;
  const qrHeight = width;
  const labelHeight = opts.label === false ? 0 : Math.round(width * 0.2);
  return { size, modules, quiet, width, qrHeight, labelHeight, height: qrHeight + labelHeight };
}

/** Un solo <path> con todos los módulos negros (archivo pequeño y nítido). */
function modulesPath(layout: QrLayout): string {
  const parts: string[] = [];
  const { modules, quiet, size } = layout;
  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (!modules[r][c]) {
        c++;
        continue;
      }
      let run = 1;
      while (c + run < size && modules[r][c + run]) run++;
      parts.push(`M${c + quiet} ${r + quiet}h${run}v1h-${run}z`);
      c += run;
    }
  }
  return parts.join("");
}

export interface SvgOptions {
  /** Mostrar el número debajo del QR (por defecto sí). */
  label?: boolean;
  /** Ancho en pixeles del atributo width (el SVG es vectorial; solo afecta la vista previa). */
  pixelWidth?: number;
  /** Si es false, el SVG no lleva width/height y se adapta al contenedor. */
  fixedSize?: boolean;
}

export function qrToSvg(code: string, url: string, opts: SvgOptions = {}): string {
  const layout = buildLayout(url, { label: opts.label });
  const { width, height, qrHeight, labelHeight } = layout;
  const px = opts.pixelWidth ?? 1024;
  const sizeAttrs =
    opts.fixedSize === false ? "" : ` width="${px}" height="${Math.round((px * height) / width)}"`;
  const fontSize = (labelHeight * 0.62).toFixed(2);
  // El número va debajo de la zona de silencio para no afectar el escaneo.
  const textY = (qrHeight + labelHeight * 0.45).toFixed(2);
  const label =
    labelHeight > 0
      ? `<text x="${width / 2}" y="${textY}" text-anchor="middle" dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${fontSize}" letter-spacing="${(labelHeight * 0.06).toFixed(2)}" fill="#000">${code}</text>`
      : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"${sizeAttrs} shape-rendering="crispEdges">` +
    `<title>QR ${code}</title>` +
    `<rect width="${width}" height="${height}" fill="#fff"/>` +
    `<path d="${modulesPath(layout)}" fill="#000"/>` +
    label +
    `</svg>`
  );
}

// ---------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------

export interface CsvRow {
  public_code: string;
  status?: QrStatus;
  pet_name?: string | null;
  created_at?: string;
  activated_at?: string | null;
}

function csvCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** CSV con BOM UTF-8 para que Excel muestre bien los acentos. */
export function buildCsv(rows: CsvRow[], baseUrl: string): string {
  const header = ["codigo", "url", "estado", "mascota", "fecha_creacion", "fecha_activacion"];
  const lines = [header.join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.public_code,
        buildQrUrl(baseUrl, r.public_code),
        r.status ? STATUS_LABEL[r.status] : "",
        r.pet_name ?? "",
        r.created_at ?? "",
        r.activated_at ?? "",
      ]
        .map((v) => csvCell(String(v)))
        .join(","),
    );
  }
  return "﻿" + lines.join("\r\n") + "\r\n";
}

// ---------------------------------------------------------------------
// Selecciones compactas para la URL de impresión: "1-50,73,80-90"
// ---------------------------------------------------------------------

export function encodeRanges(seqs: number[]): string {
  const sorted = Array.from(new Set(seqs)).sort((a, b) => a - b);
  const out: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    out.push(i === j ? String(sorted[i]) : `${sorted[i]}-${sorted[j]}`);
    i = j + 1;
  }
  return out.join(",");
}

export function decodeRanges(value: string, max = 5000): number[] {
  const result = new Set<number>();
  for (const part of value.split(",")) {
    const m = part.trim().match(/^(\d{1,6})(?:-(\d{1,6}))?$/);
    if (!m) continue;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    const [lo, hi] = a <= b ? [a, b] : [b, a];
    for (let s = Math.max(1, lo); s <= Math.min(999999, hi); s++) {
      result.add(s);
      if (result.size >= max) return Array.from(result).sort((x, y) => x - y);
    }
  }
  return Array.from(result).sort((x, y) => x - y);
}
