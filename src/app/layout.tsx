import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Identificadores QR para mascotas", template: "%s · QR Mascotas" },
  description: "Administración de llaveros identificadores QR para perros y gatos.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0b2545", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
