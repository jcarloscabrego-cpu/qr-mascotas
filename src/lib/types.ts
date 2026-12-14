export type QrStatus = "available" | "assigned" | "active" | "inactive";

export const STATUS_LABEL: Record<QrStatus, string> = {
  available: "Disponible",
  assigned: "Asignado",
  active: "Activado",
  inactive: "Desactivado",
};

export const STATUSES: QrStatus[] = ["available", "assigned", "active", "inactive"];

export interface QrCodeRow {
  id: string;
  seq: number;
  public_code: string;
  status: QrStatus;
  pet_id: string | null;
  pet_name: string | null;
  batch_id: string | null;
  created_at: string;
  assigned_at: string | null;
  activated_at: string | null;
  deactivated_at: string | null;
  updated_at: string;
}

export interface QrStats {
  total: number;
  available: number;
  assigned: number;
  active: number;
  inactive: number;
}

export interface QrBatch {
  id: string;
  quantity: number;
  first_seq: number;
  last_seq: number;
  created_at: string;
}

export type PetSpecies = "dog" | "cat" | "other";

export const SPECIES_LABEL: Record<PetSpecies, string> = { dog: "Perro", cat: "Gato", other: "Otro" };

export interface Pet {
  id: string;
  owner_id: string | null;
  name: string;
  species: PetSpecies;
  breed: string | null;
  color: string | null;
  sex: "male" | "female" | null;
  description: string | null;
  photo_path: string | null;
  show_call_button: boolean;
  show_whatsapp: boolean;
  is_lost: boolean;
}

export interface Owner {
  id: string;
  full_name: string;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
}

export interface HistoryRow {
  id: number;
  action: "created" | "assigned" | "unassigned" | "activated" | "deactivated" | "reactivated";
  from_status: QrStatus | null;
  to_status: QrStatus;
  created_at: string;
  note: string | null;
}

export const ACTION_LABEL: Record<HistoryRow["action"], string> = {
  created: "Creado",
  assigned: "Mascota asignada",
  unassigned: "Mascota retirada",
  activated: "Activado",
  deactivated: "Desactivado",
  reactivated: "Reactivado",
};

/** Respuesta de la función pública resolve_qr */
export type PublicQr =
  | { status: "not_found" }
  | { status: "not_activated"; code: string }
  | { status: "inactive"; code: string }
  | {
      status: "active";
      code: string;
      pet: {
        name: string;
        species: PetSpecies;
        breed: string | null;
        color: string | null;
        sex: "male" | "female" | null;
        description: string | null;
        medical_notes: string | null;
        photo_path: string | null;
        is_lost: boolean;
        lost_since: string | null;
        lost_message: string | null;
      };
      contact: { phone: string | null; whatsapp: string | null };
    };
