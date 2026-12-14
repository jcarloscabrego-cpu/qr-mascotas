import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { ConfigWarning } from "@/components/ConfigWarning";
import { GeneratorForm } from "./GeneratorForm";
import { QR_BASE_URL, QR_BASE_URL_ERROR } from "@/lib/config";

export const metadata: Metadata = { title: "Generar QR" };

export default async function GeneratePage() {
  const supabase = await createClient();
  const { data } = await supabase.from("qr_codes").select("seq").order("seq", { ascending: false }).limit(1);
  const lastSeq = data?.[0]?.seq ?? 0;

  return (
    <div className="mx-auto max-w-3xl">
      <ConfigWarning />
      <h1 className="text-2xl font-bold sm:text-3xl">Generar códigos QR</h1>
      <p className="mt-1 text-navy-700">
        Cada código recibe un número consecutivo de 6 dígitos que nunca se repite, y una URL permanente
        {QR_BASE_URL_ERROR ? "." : <> del tipo <span className="font-mono text-navy-900">{QR_BASE_URL}/p/000001</span>.</>}
      </p>
      <GeneratorForm lastSeq={lastSeq} />
    </div>
  );
}
