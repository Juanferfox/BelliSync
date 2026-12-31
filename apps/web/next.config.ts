import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "standalone",
  // Transpila los packages internos del monorepo (archivos .ts directos, sin compilar)
  transpilePackages: ["@vitalsync/db"],
  experimental: {
    // Red de seguridad para Server Actions con archivos (ej. logo de branding).
    // La validación real (150KB) está en el cliente y en el action; esto evita
    // que un body grande tumbe el proceso con un error sin capturar.
    serverActions: { bodySizeLimit: "2mb" },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
