"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { SPECIES_LABEL, type Owner, type Pet, type PetSpecies, type QrStatus } from "@/lib/types";

interface Props {
  qrId: string;
  status: QrStatus;
  pet: Pet | null;
  owner: Owner | null;
}

const MAX_PHOTO_MB = 5;

export function PetForm({ qrId, status, pet, owner }: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(!pet);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setSaving(true);
    setError(null);
    const supabase = createClient();

    let photoPath: string | undefined;
    const photo = fd.get("photo");
    if (photo instanceof File && photo.size > 0) {
      if (!photo.type.startsWith("image/")) {
        setError("La foto debe ser una imagen.");
        setSaving(false);
        return;
      }
      if (photo.size > MAX_PHOTO_MB * 1024 * 1024) {
        setError(`La foto no debe pasar de ${MAX_PHOTO_MB} MB.`);
        setSaving(false);
        return;
      }
      const ext = (photo.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "jpg";
      // Nombre aleatorio: no contiene datos del propietario
      photoPath = `${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("pet-photos").upload(photoPath, photo, {
        contentType: photo.type,
        upsert: false,
      });
      if (upErr) {
        setError(`No se pudo subir la foto: ${upErr.message}`);
        setSaving(false);
        return;
      }
    }

    const str = (k: string) => String(fd.get(k) ?? "").trim();
    const { error } = await supabase.rpc("assign_pet_to_qr", {
      p_qr_id: qrId,
      p_pet: {
        name: str("pet_name"),
        species: str("species"),
        breed: str("breed"),
        color: str("color"),
        sex: str("sex"),
        description: str("description"),
        photo_path: photoPath ?? "",
        show_call_button: fd.get("show_call_button") === "on",
        show_whatsapp: fd.get("show_whatsapp") === "on",
      },
      p_owner: {
        full_name: str("full_name"),
        phone: str("phone"),
        whatsapp: str("whatsapp"),
        email: str("email"),
      },
      p_activate: fd.get("activate") === "on",
    });
    setSaving(false);
    if (error) {
      setError(friendly(error.message));
      return;
    }
    setEditing(false);
    router.refresh();
  }

  async function unassign() {
    if (!confirm("¿Quitar la mascota de este código? El código quedará Disponible.")) return;
    setSaving(true);
    const { error } = await createClient().rpc("unassign_pet_from_qr", { p_qr_id: qrId });
    setSaving(false);
    if (error) setError(error.message);
    else router.refresh();
  }

  if (pet && !editing) {
    return (
      <div className="mt-4">
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-navy-600">Especie</dt><dd>{SPECIES_LABEL[pet.species]}</dd>
          <dt className="text-navy-600">Raza / color</dt><dd>{[pet.breed, pet.color].filter(Boolean).join(" · ") || "—"}</dd>
          <dt className="text-navy-600">Propietario</dt><dd>{owner?.full_name ?? "—"}</dd>
          <dt className="text-navy-600">Teléfono</dt><dd>{owner?.phone ?? "—"} {pet.show_call_button ? "" : "(oculto)"}</dd>
          <dt className="text-navy-600">WhatsApp</dt><dd>{owner?.whatsapp ?? owner?.phone ?? "—"} {pet.show_whatsapp ? "" : "(oculto)"}</dd>
          <dt className="text-navy-600">Correo</dt><dd>{owner?.email ?? "—"} (siempre privado)</dd>
        </dl>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn-outline" onClick={() => setEditing(true)}>Editar datos</button>
          <button type="button" className="btn-danger" onClick={unassign} disabled={saving}>Quitar mascota</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-5">
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-navy-800">Mascota</legend>
        <div>
          <label className="label" htmlFor="pet_name">Nombre *</label>
          <input id="pet_name" name="pet_name" required maxLength={60} className="input" defaultValue={pet?.name ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor="species">Especie</label>
          <select id="species" name="species" className="input" defaultValue={pet?.species ?? "dog"}>
            {(Object.keys(SPECIES_LABEL) as PetSpecies[]).map((s) => <option key={s} value={s}>{SPECIES_LABEL[s]}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="breed">Raza</label>
          <input id="breed" name="breed" className="input" defaultValue={pet?.breed ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor="color">Color</label>
          <input id="color" name="color" className="input" defaultValue={pet?.color ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor="sex">Sexo</label>
          <select id="sex" name="sex" className="input" defaultValue={pet?.sex ?? ""}>
            <option value="">Sin especificar</option>
            <option value="male">Macho</option>
            <option value="female">Hembra</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="photo">Foto (opcional)</label>
          <input id="photo" name="photo" type="file" accept="image/*" className="input file:mr-3 file:rounded-md file:border-0 file:bg-navy-100 file:px-3 file:py-1 file:text-sm" />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="description">Descripción o señas particulares</label>
          <textarea id="description" name="description" rows={2} maxLength={600} className="input" defaultValue={pet?.description ?? ""} />
        </div>
      </fieldset>

      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-navy-800">Propietario (privado)</legend>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="full_name">Nombre completo *</label>
          <input id="full_name" name="full_name" required maxLength={120} className="input" defaultValue={owner?.full_name ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor="phone">Teléfono</label>
          <input id="phone" name="phone" type="tel" inputMode="tel" className="input" placeholder="+52 81 1234 5678" defaultValue={owner?.phone ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor="whatsapp">WhatsApp (si es distinto)</label>
          <input id="whatsapp" name="whatsapp" type="tel" inputMode="tel" className="input" defaultValue={owner?.whatsapp ?? ""} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="email">Correo</label>
          <input id="email" name="email" type="email" className="input" defaultValue={owner?.email ?? ""} />
        </div>
      </fieldset>

      <fieldset className="space-y-2 text-sm">
        <legend className="mb-2 font-semibold text-navy-800">Qué verá quien encuentre a la mascota</legend>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="show_call_button" defaultChecked={pet?.show_call_button ?? true} className="h-4 w-4 accent-mint-600" />
          Mostrar botón de llamada
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="show_whatsapp" defaultChecked={pet?.show_whatsapp ?? true} className="h-4 w-4 accent-mint-600" />
          Mostrar botón de WhatsApp
        </label>
        {status !== "active" && (
          <label className="flex items-center gap-2 font-medium">
            <input type="checkbox" name="activate" defaultChecked className="h-4 w-4 accent-mint-600" />
            Activar el código al guardar (el perfil se verá al escanear)
          </label>
        )}
        {status === "active" && <input type="hidden" name="activate" value="on" />}
      </fieldset>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary" disabled={saving}>{saving ? "Guardando…" : "Guardar"}</button>
        {pet && <button type="button" className="btn-outline" onClick={() => setEditing(false)} disabled={saving}>Cancelar</button>}
      </div>
    </form>
  );
}

function friendly(msg: string) {
  if (/owners_phone_check|owners_whatsapp_check/.test(msg)) return "Revisa el teléfono: usa solo números, espacios, guiones o +.";
  if (/owners_email_check/.test(msg)) return "Revisa el correo electrónico.";
  return msg;
}
