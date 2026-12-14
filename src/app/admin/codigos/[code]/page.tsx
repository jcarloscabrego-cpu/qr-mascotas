import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ROW_COLUMNS } from "@/lib/queries";
import { buildQrUrl, isValidCode, qrToSvg } from "@/lib/qr";
import { QR_BASE_URL, QR_BASE_URL_ERROR, SUPABASE_URL } from "@/lib/config";
import { fmtDate } from "@/lib/format";
import { ACTION_LABEL, STATUS_LABEL, type HistoryRow, type Owner, type Pet, type QrCodeRow } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";
import { ConfigWarning } from "@/components/ConfigWarning";
import { DownloadButtons, StatusToggle } from "@/components/RowActions";
import { PetForm } from "./PetForm";

type Params = Promise<{ code: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { code } = await params;
  return { title: `Código ${code}` };
}

export default async function CodeDetailPage({ params }: { params: Params }) {
  const { code } = await params;
  if (!isValidCode(code)) notFound();

  const supabase = await createClient();
  const { data: row } = await supabase.from("qr_codes_admin").select(ROW_COLUMNS).eq("public_code", code).maybeSingle<QrCodeRow>();
  if (!row) notFound();

  const [{ data: history }, petRes] = await Promise.all([
    supabase.from("qr_activation_history").select("id, action, from_status, to_status, created_at, note")
      .eq("qr_code_id", row.id).order("created_at", { ascending: false }).limit(50),
    row.pet_id
      ? supabase.from("pets").select("*, owner:owners(id, full_name, phone, whatsapp, email)").eq("id", row.pet_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const pet = (petRes.data ?? null) as (Pet & { owner: Owner | null }) | null;

  const url = QR_BASE_URL_ERROR ? null : buildQrUrl(QR_BASE_URL, code);
  const svg = url ? qrToSvg(code, url, { fixedSize: false }) : null;
  const photoUrl = pet?.photo_path ? `${SUPABASE_URL}/storage/v1/object/public/pet-photos/${pet.photo_path}` : null;

  return (
    <div className="mx-auto max-w-5xl">
      <ConfigWarning />
      <Link href="/admin/codigos" className="text-sm font-medium text-mint-700 hover:underline">← Códigos</Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-3xl font-bold">{code}</h1>
        <StatusBadge status={row.status} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[18rem_1fr]">
        <section className="card p-5">
          <div className="mx-auto aspect-[1/1.2] w-full max-w-[16rem] rounded-xl border border-navy-100 bg-white p-2">
            {svg ? (
              <div className="h-full w-full [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
            ) : (
              <div className="flex h-full items-center justify-center p-4 text-center text-sm text-navy-700">
                Configura el dominio para ver el QR.
              </div>
            )}
          </div>
          <div className="mt-4 flex justify-center"><DownloadButtons code={code} size="md" /></div>
          <div className="mt-3 flex justify-center"><StatusToggle id={row.id} status={row.status} size="md" /></div>
          {row.status === "available" && (
            <p className="mt-3 text-center text-xs text-navy-700">Para activarlo, primero asigna una mascota.</p>
          )}
        </section>

        <div className="space-y-6">
          <section className="card p-5">
            <h2 className="font-semibold">Datos del identificador</h2>
            <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
              <dt className="text-navy-600">Código público</dt><dd className="font-mono">{code}</dd>
              <dt className="text-navy-600">URL asignada</dt>
              <dd className="break-all font-mono">
                {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="text-mint-700 hover:underline">{url}</a> : `/p/${code}`}
              </dd>
              <dt className="text-navy-600">UUID interno</dt><dd className="break-all font-mono text-xs leading-5 text-navy-700">{row.id}</dd>
              <dt className="text-navy-600">Estado</dt><dd>{STATUS_LABEL[row.status]}</dd>
              <dt className="text-navy-600">Creación</dt><dd>{fmtDate(row.created_at)}</dd>
              <dt className="text-navy-600">Asignación</dt><dd>{fmtDate(row.assigned_at)}</dd>
              <dt className="text-navy-600">Activación</dt><dd>{fmtDate(row.activated_at)}</dd>
              <dt className="text-navy-600">Desactivación</dt><dd>{fmtDate(row.deactivated_at)}</dd>
            </dl>
          </section>

          <section className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">{pet ? `Mascota: ${pet.name}` : "Asignar mascota"}</h2>
              {pet && photoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoUrl} alt={pet.name} className="h-14 w-14 rounded-full object-cover ring-2 ring-mint-300" />
              )}
            </div>
            <p className="mt-1 text-sm text-navy-700">
              {pet
                ? "Los datos del propietario son privados: nunca aparecen en el QR ni en la URL."
                : "En esta versión el administrador registra la mascota. Más adelante lo hará el cliente desde su cuenta."}
            </p>
            <PetForm qrId={row.id} status={row.status} pet={pet} owner={pet?.owner ?? null} />
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">Historial</h2>
            <ol className="mt-3 space-y-3">
              {((history ?? []) as HistoryRow[]).map((h) => (
                <li key={h.id} className="flex gap-3 text-sm">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-mint-500" aria-hidden="true" />
                  <div>
                    <p className="font-medium">{ACTION_LABEL[h.action]}</p>
                    <p className="text-navy-700">
                      {fmtDate(h.created_at)}
                      {h.from_status && <> · {STATUS_LABEL[h.from_status]} → {STATUS_LABEL[h.to_status]}</>}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
