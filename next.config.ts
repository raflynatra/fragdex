import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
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
