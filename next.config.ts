import type { NextConfig } from "next";
const config: NextConfig = {
  devIndicators: false,
  distDir: process.env.DNOVO_NEXT_DIST || ".next",
  allowedDevOrigins: ["127.0.0.1", ...(process.env.DNOVO_PREVIEW_HOST ? [process.env.DNOVO_PREVIEW_HOST] : [])],
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  experimental: { serverActions: { bodySizeLimit: "12mb", allowedOrigins: process.env.DNOVO_PREVIEW_HOST ? [process.env.DNOVO_PREVIEW_HOST] : undefined } },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ] }];
  },
};
export default config;
