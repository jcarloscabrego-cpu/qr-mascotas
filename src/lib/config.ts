/**
 * Dominio base que va dentro de cada QR: {QR_BASE_URL}/p/000001
 * Se define en la variable de entorno NEXT_PUBLIC_QR_BASE_URL.
 * IMPORTANTE: una vez impresos los llaveros, este dominio no debe cambiar.
 */
export const QR_BASE_URL = normalizeBaseUrl(process.env.NEXT_PUBLIC_QR_BASE_URL ?? "");

export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

/** Devuelve un mensaje de error si el dominio no sirve para imprimir QR, o null si está bien. */
export function validateBaseUrl(base: string): string | null {
  if (!base) return "Falta configurar NEXT_PUBLIC_QR_BASE_URL (el dominio que irá dentro de los QR).";
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    return `NEXT_PUBLIC_QR_BASE_URL no es una dirección válida: "${base}".`;
  }
  if (url.protocol !== "https:") return "El dominio de los QR debe empezar con https://";
  if (/mi-dominio/i.test(url.hostname)) return "NEXT_PUBLIC_QR_BASE_URL todavía tiene el dominio de ejemplo (MI-DOMINIO).";
  if (url.pathname !== "/" && url.pathname !== "") return "NEXT_PUBLIC_QR_BASE_URL debe ser solo el dominio, sin rutas (ejemplo: https://midominio.com).";
  if (url.search || url.hash) return "NEXT_PUBLIC_QR_BASE_URL no debe llevar ? ni #.";
  return null;
}

export const QR_BASE_URL_ERROR = validateBaseUrl(QR_BASE_URL);

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const BATCH_SIZES = [1, 10, 50, 100, 500, 1000] as const;
