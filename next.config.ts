import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: [new URL("https://media.valorant-api.com/**")],
  },
  turbopack: {
    // Prototype worktrees junction node_modules from the main checkout; set TURBOPACK_ROOT to their common parent (e.g. D:/Personal/Apps).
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
