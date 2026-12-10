import type { NextConfig } from "next";

// This app is an authenticated dashboard where almost every route is
// request-dependent (cookies, current user), so the experimental Cache
// Components/PPR mode (which optimizes mostly-static content) is turned off
// in favor of conventional, easy-to-reason-about dynamic rendering.
const backendUrl = process.env.API_BASE_URL ?? "http://localhost:8000";

const nextConfig: NextConfig = {
  // Lets the Docker image ship only the files `node_modules` tracing says
  // are actually needed, instead of the whole node_modules tree.
  output: "standalone",
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${backendUrl}/:path*`,
      },
    ];
  },
};

export default nextConfig;
