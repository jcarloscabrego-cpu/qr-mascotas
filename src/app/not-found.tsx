import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center p-6 text-center">
      <p className="text-5xl font-bold text-navy-900">404</p>
      <p className="mt-2 text-navy-700">No encontramos esta página.</p>
      <Link href="/" className="btn-outline mt-6">Volver al inicio</Link>
    </main>
  );
}
