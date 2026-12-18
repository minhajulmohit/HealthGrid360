import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  async rewrites() {
    return [
      {
        source: "/dashboard/patient/payments",
        destination: "/patient/history",
      },
      {
        source: "/dashboard/patient/ai-triage",
        destination: "/patient/ai-triage",
      },
      {
        source: "/dashboard/operator/queue",
        destination: "/operator/patients",
      },
      { source: "/dashboard/patient", destination: "/patient" },
      {
        source: "/dashboard/patient/:path*",
        destination: "/patient/:path*",
      },
      { source: "/dashboard/operator", destination: "/operator" },
      {
        source: "/dashboard/operator/:path*",
        destination: "/operator/:path*",
      },
      { source: "/dashboard/admin", destination: "/admin" },
      {
        source: "/dashboard/admin/:path*",
        destination: "/admin/:path*",
      },
    ];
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
