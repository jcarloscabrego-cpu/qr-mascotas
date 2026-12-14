import { test } from "node:test";
import assert from "node:assert/strict";
import jsQR from "jsqr";
import sharp from "sharp";
import {
  formatCode, buildQrUrl, qrToSvg, buildCsv, encodeRanges, decodeRanges, buildLayout, isValidCode,
} from "../src/lib/qr.ts";
import { validateBaseUrl } from "../src/lib/config.ts";

const BASE = "https://midominio.com";

test("formato de 6 dígitos", () => {
  assert.equal(formatCode(1), "000001");
  assert.equal(formatCode(999999), "999999");
  assert.throws(() => formatCode(0));
  assert.throws(() => formatCode(1000000));
  assert.equal(isValidCode("000000"), false);
  assert.equal(isValidCode("12345"), false);
});

test("URL permanente", () => {
  assert.equal(buildQrUrl(BASE, "000001"), "https://midominio.com/p/000001");
  assert.equal(buildQrUrl(BASE + "/", "000123"), "https://midominio.com/p/000123");
  assert.throws(() => buildQrUrl(BASE, "../x"));
});

test("validación del dominio", () => {
  assert.equal(validateBaseUrl("https://midominio.com"), null);
  assert.match(validateBaseUrl("")!, /Falta/);
  assert.match(validateBaseUrl("https://MI-DOMINIO.com")!, /ejemplo/);
  assert.match(validateBaseUrl("http://midominio.com")!, /https/);
  assert.match(validateBaseUrl("https://midominio.com/qr")!, /sin rutas/);
});

test("zona de silencio de 4 módulos y área del número aparte", () => {
  const l = buildLayout(buildQrUrl(BASE, "000001"));
  assert.equal(l.quiet, 4);
  assert.equal(l.width, l.size + 8);
  assert.ok(l.labelHeight > 0);
});

test("el SVG se puede escanear y contiene la URL correcta", async () => {
  for (const code of ["000001", "000500", "999999"]) {
    const url = buildQrUrl(BASE, code);
    const svg = qrToSvg(code, url, { pixelWidth: 600 });
    assert.ok(svg.includes(`>${code}</text>`), "lleva el número debajo");
    const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const decoded = jsQR(new Uint8ClampedArray(data), info.width, info.height);
    assert.ok(decoded, `se leyó el QR ${code}`);
    assert.equal(decoded!.data, url);
  }
});

test("CSV con BOM, encabezados y URLs", () => {
  const csv = buildCsv(
    [
      { public_code: "000001", status: "available" },
      { public_code: "000002", status: "active", pet_name: 'Max, "el bravo"' },
    ],
    BASE,
  );
  assert.ok(csv.startsWith("﻿codigo,url,estado"));
  assert.ok(csv.includes("000001,https://midominio.com/p/000001,Disponible"));
  assert.ok(csv.includes('"Max, ""el bravo"""'));
});

test("rangos de selección", () => {
  assert.equal(encodeRanges([5, 1, 2, 3, 10, 11, 7]), "1-3,5,7,10-11");
  assert.deepEqual(decodeRanges("1-3,5,7,10-11"), [1, 2, 3, 5, 7, 10, 11]);
  assert.deepEqual(decodeRanges("x,0,3-1"), [1, 2, 3]);
  assert.equal(decodeRanges("1-999999").length, 5000);
});
