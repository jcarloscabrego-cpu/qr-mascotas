import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/supabase/server";
import { Logo } from "@/components/Logo";
import { AdminNav } from "@/components/AdminNav";

export const dynamic = "force-dynamic";

function SignOutButton({ className = "" }: { className?: string }) {
  return (
    <form action="/auth/salir" method="post">
      <button type="submit" className={className}>Salir</button>
    </form>
  );
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, isAdmin } = await getAdmin();
  if (!user) redirect("/login");

  if (!isAdmin) {
    return (
      <main className="flex min-h-dvh items-center justify-center p-6">
        <div className="card max-w-md p-8 text-center">
          <h1 className="text-lg font-bold">Tu cuenta no tiene permisos de administrador</h1>
          <p className="mt-2 text-sm text-navy-700">
            Entraste como <strong>{user.email}</strong>. Pide que agreguen tu usuario a la tabla de administradores.
          </p>
          <SignOutButton className="btn-outline mt-6" />
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-dvh lg:flex print:block">
      <aside className="sticky top-0 z-20 bg-navy-900 text-white lg:h-dvh lg:w-64 lg:shrink-0 print:hidden">
        <div className="flex items-center justify-between gap-4 px-4 py-3 lg:flex-col lg:items-stretch lg:px-5 lg:py-6">
          <Logo className="text-lg" />
          <div className="lg:hidden">
            <SignOutButton className="text-sm text-navy-100 underline-offset-4 hover:underline" />
          </div>
        </div>
        <div className="px-3 pb-3 lg:mt-2">
          <AdminNav />
        </div>
        <div className="absolute bottom-0 hidden w-full border-t border-navy-800 p-5 lg:block">
          <p className="truncate text-xs text-navy-200" title={user.email ?? ""}>{user.email}</p>
          <SignOutButton className="mt-2 text-sm font-medium text-mint-300 hover:text-white" />
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-10 print:p-0">{children}</main>
    </div>
  );
}
