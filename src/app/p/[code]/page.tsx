import type { Metadata } from "next";
import { createPublicClient } from "@/lib/supabase/server";
import { isValidCode } from "@/lib/qr";
import { SUPABASE_URL } from "@/lib/config";
import { SPECIES_LABEL, type PublicQr } from "@/lib/types";
import { Logo } from "@/components/Logo";

// Siempre consulta la base de datos: si el código se activa o desactiva,
// el cambio se ve en el siguiente escaneo.
export const dynamic = "force-dynamic";
export const revalidate = 0;

type Params = Promise<{ code: string }>;

async function resolve(code: string): Promise<PublicQr> {
  if (!isValidCode(code)) return { status: "not_found" };
  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("resolve_qr", { p_code: code });
  if (error || !data) throw new Error(error?.message ?? "Sin respuesta");
  return data as PublicQr;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { code } = await params;
  return { title: `Identificador ${isValidCode(code) ? code : ""}`, robots: { index: false, follow: false } };
}

function Shell({ children, code }: { children: React.ReactNode; code?: string }) {
  return (
    <div className="flex min-h-dvh flex-col bg-navy-50">
      <header className="bg-navy-900 px-5 py-4 text-white">
        <div className="mx-auto flex max-w-md items-center justify-between">
          <Logo />
          {code && <span className="font-mono text-sm text-navy-200">#{code}</span>}
        </div>
      </header>
      <main className="mx-auto w-full max-w-md flex-1 p-5">{children}</main>
    </div>
  );
}

function Message({ icon, title, text, code }: { icon: "clock" | "off" | "search"; title: string; text: string; code?: string }) {
  const paths = {
    clock: "M12 7v5l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
    off: "M18.36 6.64A9 9 0 015.64 18.36M5.64 5.64a9 9 0 0112.72 12.72M4 4l16 16",
    search: "M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z",
  };
  return (
    <Shell code={code}>
      <div className="card mt-8 p-8 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-mint-100 text-mint-700">
          <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={paths[icon]} />
          </svg>
        </div>
        <h1 className="mt-5 text-xl font-bold">{title}</h1>
        <p className="mt-2 text-navy-700">{text}</p>
      </div>
    </Shell>
  );
}

function whatsappLink(number: string, petName: string) {
  let digits = number.replace(/\D/g, "");
  if (digits.length === 10) digits = `52${digits}`; // número mexicano sin lada de país
  const text = encodeURIComponent(`Hola, encontré a ${petName}. Escaneé su placa de identificación.`);
  return `https://wa.me/${digits}?text=${text}`;
}

export default async function PublicPetPage({ params }: { params: Params }) {
  const { code } = await params;

  let result: PublicQr;
  try {
    result = await resolve(code);
  } catch {
    return <Message icon="clock" title="No pudimos cargar la información" text="Intenta de nuevo en unos momentos." />;
  }

  if (result.status === "not_found") {
    return <Message icon="search" title="Identificador no encontrado" text="Este código no existe. Revisa que la dirección esté completa." />;
  }
  if (result.status === "not_activated") {
    return (
      <Message
        icon="clock"
        code={result.code}
        title="Este identificador aún no está activado"
        text="Todavía no se ha registrado ninguna mascota con esta placa. Si es tuya, regístrala para activarla."
      />
    );
  }
  if (result.status === "inactive") {
    return (
      <Message
        icon="off"
        code={result.code}
        title="Identificador inactivo"
        text="Esta placa fue desactivada y ya no muestra información."
      />
    );
  }

  const { pet, contact } = result;
  const photo = pet.photo_path ? `${SUPABASE_URL}/storage/v1/object/public/pet-photos/${pet.photo_path}` : null;
  const details = [SPECIES_LABEL[pet.species], pet.breed, pet.color, pet.sex === "male" ? "Macho" : pet.sex === "female" ? "Hembra" : null].filter(Boolean);

  return (
    <Shell code={result.code}>
      {pet.is_lost && (
        <div role="alert" className="mb-4 rounded-2xl bg-red-600 p-4 text-white">
          <p className="text-lg font-bold">¡Me perdí!</p>
          <p className="mt-1 text-sm">{pet.lost_message || "Mi familia me está buscando. Por favor contáctalos."}</p>
        </div>
      )}
      <article className="card overflow-hidden">
        <div className="flex aspect-square w-full items-center justify-center bg-mint-100">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt={pet.name} className="h-full w-full object-cover" />
          ) : (
            <span className="text-7xl" aria-hidden="true">{pet.species === "cat" ? "🐱" : pet.species === "dog" ? "🐶" : "🐾"}</span>
          )}
        </div>
        <div className="p-6">
          <p className="text-sm font-semibold uppercase tracking-wide text-mint-700">Hola, me llamo</p>
          <h1 className="text-3xl font-bold">{pet.name}</h1>
          {details.length > 0 && <p className="mt-1 text-navy-700">{details.join(" · ")}</p>}
          {pet.description && <p className="mt-4 whitespace-pre-line">{pet.description}</p>}
          {pet.medical_notes && (
            <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              <strong>Importante:</strong> {pet.medical_notes}
            </p>
          )}

          <div className="mt-6 space-y-3">
            {contact.phone && (
              <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className="btn-primary w-full py-3.5 text-base">
                Llamar a mi familia
              </a>
            )}
            {contact.whatsapp && (
              <a href={whatsappLink(contact.whatsapp, pet.name)} target="_blank" rel="noopener noreferrer" className="btn-accent w-full py-3.5 text-base">
                Enviar WhatsApp
              </a>
            )}
            {!contact.phone && !contact.whatsapp && (
              <p className="text-center text-sm text-navy-700">Mi familia no dejó datos de contacto públicos.</p>
            )}
          </div>
        </div>
      </article>
      <p className="mt-4 text-center text-xs text-navy-600">Gracias por ayudarme a volver a casa.</p>
    </Shell>
  );
}
