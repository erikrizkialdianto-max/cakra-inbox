import type { Metadata } from "next";
import "./globals.css";
import { initWhatsAppFromLayout } from "@/lib/whatsapp";

export const metadata: Metadata = {
  title: "CakraInbox — Omnichannel Prospek PT Cakra Guna Karya Nusa",
  description:
    "Inbox omnichannel ringan ala respond.io untuk prospek agen/grosir: WhatsApp pre-filled dari Meta/TikTok, pelabelan Ref otomatis, bantuan AI OnPrem, routing sales area, dan follow-up.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  initWhatsAppFromLayout();
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
