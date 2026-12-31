import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Baileys (peer opsional better-sqlite3/jimp) dijalankan sebagai modul
  // eksternal server — tidak dibundle Turbopack.
  serverExternalPackages: ["@whiskeysockets/baileys"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
