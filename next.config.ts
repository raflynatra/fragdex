import type { NextConfig } from "next";

// HSTS is not here: it belongs to HTTPS only, so the Caddyfile sends it.
// ponytail: no script-src; a nonce would make every prerendered page dynamic. Add one if user-written HTML is ever shown.
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" }, // for browsers without frame-ancestors
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" }, // an Invite Link's address holds its token
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers: () => [{ source: "/:path*", headers: securityHeaders }],
  cacheComponents: true,
  partialPrefetching: true,
  // An Invite Link URL carries its token: `next dev` must not print it.
  logging: { incomingRequests: { ignore: [/invite(\/|%2F)/i] } },
  images: {
    remotePatterns: [new URL("https://media.valorant-api.com/**")],
  },
  turbopack: {
    // Worktrees junction node_modules from the main checkout; set TURBOPACK_ROOT to their common parent (e.g. D:/Personal/Apps).
    ...(process.env.TURBOPACK_ROOT && { root: process.env.TURBOPACK_ROOT }),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
