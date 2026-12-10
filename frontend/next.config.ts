import type { NextConfig } from "next";

/** Where the NestJS backend runs. The browser never calls it directly. */
const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";

const nextConfig: NextConfig = {
  // Classic rendering model (project description §9): pages are static/ISR unless they
  // read request data such as the session cookie, which makes them dynamic SSR.
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Serve the API and uploaded images from the same origin as the pages, so the
  // httpOnly session cookies set by the backend are first-party (ACC-19).
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` },
      { source: "/uploads/:path*", destination: `${BACKEND_URL}/uploads/:path*` },
    ];
  },
};

export default nextConfig;
