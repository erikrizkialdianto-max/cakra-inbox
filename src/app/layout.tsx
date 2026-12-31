import type { Metadata } from "next";
import "./globals.css";
import { initWhatsAppFromLayout } from "@/lib/whatsapp";
import { currentUser } from "@/lib/auth/guard";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "CakraInbox — Omnichannel Prospek PT Cakra Guna Karya Nusa",
  description:
    "Inbox omnichannel ringan ala respond.io untuk prospek agen/grosir: WhatsApp pre-filled dari Meta/TikTok, pelabelan Ref otomatis, bantuan AI OnPrem, routing sales area, dan follow-up.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  initWhatsAppFromLayout();
  const user = await currentUser().catch(() => null);
  if (!user) redirect("/login");
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
