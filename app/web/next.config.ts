import type { NextConfig } from "next";
import path from "path";

process.env.BROWSERSLIST_IGNORE_OLD_DATA = "true";

const isProd = process.env.NODE_ENV === "production";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion"],
  },
  // Define a raiz do Turbopack para evitar que lockfiles fora do repositório
  // (como em /home/zaidoh) façam o Next.js buscar páginas no diretório incorreto.
  turbopack: {
    root: path.resolve(__dirname),
  },
  // outputFileTracingRoot é necessário apenas no build Docker (standalone).
  // Em dev (Turbopack), aponta para o root do monorepo onde existe outro
  // next.config.js, o que confunde o servidor e causa 404 em todas as rotas.
  // ...(isProd && { outputFileTracingRoot: path.join(__dirname, "../../") }),
  ...(isProd && { output: "standalone" }),
  eslint: {
    ignoreDuringBuilds: false,
  },
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [60, 75, 85, 90],
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
        port: "3001",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "assecce.com.br",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "picsum.photos",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "img.youtube.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "api.qrserver.com",
        pathname: "/**",
      },
    ],
  },

  async rewrites() {
    const internalUrl =
      process.env.INTERNAL_API_URL ||
      (isProd ? "http://backend:3001" : "http://127.0.0.1:3001");
    const backendBase = internalUrl.replace(/\/$/, "");
    return [
      {
        source: "/uploads/:category/:filename",
        destination: `${backendBase}/uploads/:category/:filename`,
      },
    ];
  },

  async headers() {
    // Content-Security-Policy directives (including official VLibras widget domains)
    const cspDirectives = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https://vlibras.gov.br https://cdn.jsdelivr.net",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://vlibras.gov.br",
      "font-src 'self' https://fonts.gstatic.com https://vlibras.gov.br",
      "img-src 'self' data: blob: https://assecce.com.br https://img.youtube.com https://picsum.photos https://api.qrserver.com https://vlibras.gov.br https://cdn.jsdelivr.net http://localhost:3001",
      "connect-src 'self' https://assecce.com.br https://vlibras.gov.br https://dicionario2.vlibras.gov.br https://traducao2.vlibras.gov.br https://cdn.jsdelivr.net blob: data: http://localhost:3001",
      "frame-src 'self' https://www.youtube.com https://youtube.com https://vlibras.gov.br",
      "worker-src 'self' blob:",
      "media-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; ");

    return [
      {
        // Security headers for all routes
        source: "/(.*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: cspDirectives,
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "X-DNS-Prefetch-Control",
            value: "on",
          },
        ],
      },
      ...(isProd
        ? [
            {
              // Long cache for static assets in production only (immutable, 1 year)
              source: "/_next/static/(.*)",
              headers: [
                {
                  key: "Cache-Control",
                  value: "public, max-age=31536000, immutable",
                },
              ],
            },
          ]
        : []),
      {
        // Medium cache for optimized images (1 day + stale-while-revalidate 1 week)
        source: "/_next/image(.*)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
