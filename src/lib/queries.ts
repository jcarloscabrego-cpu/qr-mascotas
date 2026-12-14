import type { SupabaseClient } from "@supabase/supabase-js";
import type { QrCodeRow, QrStatus } from "./types";
import { STATUSES } from "./types";

export const ROW_COLUMNS =
  "id, seq, public_code, status, pet_id, pet_name, batch_id, created_at, assigned_at, activated_at, deactivated_at, updated_at";

/** Limpia la búsqueda para usarla con seguridad en un filtro de PostgREST. */
export function cleanSearch(q: string | undefined | null): string {
  return (q ?? "").normalize("NFC").replace(/[^\p{L}\p{N} \-]/gu, "").trim().slice(0, 60);
}

export function parseStatus(s: string | undefined | null): QrStatus | null {
  return s && (STATUSES as string[]).includes(s) ? (s as QrStatus) : null;
}

export interface CodeFilters {
  q?: string;
  status?: QrStatus | null;
  batchId?: string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function parseUuid(s: string | undefined | null): string | null {
  return s && UUID_RE.test(s) ? s : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyFilters<T extends { or: any; eq: any }>(query: T, f: CodeFilters): T {
  const q = cleanSearch(f.q);
  if (q) {
    const digits = q.replace(/\D/g, "");
    if (/^\d+$/.test(q)) query = query.or(`public_code.like.*${digits}*`);
    else query = query.or(`pet_name.ilike.*${q}*,public_code.like.*${q}*`);
  }
  if (f.status) query = query.eq("status", f.status);
  if (f.batchId && UUID_RE.test(f.batchId)) query = query.eq("batch_id", f.batchId);
  return query;
}

/** Trae todas las filas que cumplen el filtro (en bloques de 1000), hasta `max`. */
export async function fetchAllCodes(supabase: SupabaseClient, f: CodeFilters, max = 5000): Promise<QrCodeRow[]> {
  const out: QrCodeRow[] = [];
  for (let from = 0; from < max; from += 1000) {
    let query = supabase.from("qr_codes_admin").select(ROW_COLUMNS);
    query = applyFilters(query, f);
    const { data, error } = await query.order("seq", { ascending: true }).range(from, Math.min(from + 999, max - 1));
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as QrCodeRow[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function fetchBatchCodes(supabase: SupabaseClient, batchId: string): Promise<QrCodeRow[]> {
  const { data, error } = await supabase
    .from("qr_codes_admin")
    .select(ROW_COLUMNS)
    .eq("batch_id", batchId)
    .order("seq", { ascending: true })
    .limit(1000);
  if (error) throw new Error(error.message);
  return (data ?? []) as QrCodeRow[];
}
