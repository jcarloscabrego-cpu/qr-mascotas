import { QR_BASE_URL_ERROR } from "@/lib/config";

export function ConfigWarning() {
  if (!QR_BASE_URL_ERROR) return null;
  return (
    <div role="alert" className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="font-semibold">Falta configurar el dominio de los QR</p>
      <p className="mt-1">{QR_BASE_URL_ERROR}</p>
      <p className="mt-1">
        Mientras tanto puedes generar códigos, pero las descargas e impresiones quedan bloqueadas para que no
        imprimas llaveros con una dirección equivocada.
      </p>
    </div>
  );
}
