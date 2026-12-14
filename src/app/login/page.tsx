import type { Metadata } from "next";
import { Logo } from "@/components/Logo";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-navy-900 p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center text-white">
          <Logo className="text-xl" />
        </div>
        <div className="card p-6 sm:p-8">
          <h1 className="text-xl font-bold">Panel de administración</h1>
          <p className="mt-1 text-sm text-navy-700">Entra con tu cuenta de administrador.</p>
          <LoginForm />
        </div>
      </div>
    </main>
  );
}
