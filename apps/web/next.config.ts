import type { NextConfig } from "next";

const BACKEND_ORIGIN = (
  process.env.BACKEND_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8000" : "https://signalsdr-api.onrender.com")
).replace(/\/$/, "");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${BACKEND_ORIGIN}/api/v1/:path*`,
      },
      {
        source: "/api/backend-health",
        destination: `${BACKEND_ORIGIN}/health`,
      },
    ];
  },
};

export default nextConfig;
