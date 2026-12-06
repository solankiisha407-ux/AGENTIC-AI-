import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Keep the dev-only Next.js indicator clear of the sidebar.
  devIndicators: { position: "bottom-right" },
  // The sample CSV files are read from disk at run time, so make sure they are
  // bundled with the API route when the app is deployed.
  outputFileTracingIncludes: {
    "/api/run": ["./src/data/**/*"],
  },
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
