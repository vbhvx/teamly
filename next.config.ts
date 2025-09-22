import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() {
    return {
      // Signed-out visitors see the landing page at "/" without the URL changing.
      beforeFiles: [
        { source: "/", missing: [{ type: "cookie", key: "teamly_session" }], destination: "/landing/index.html" },
        // The standard public pages are static siblings of the landing, served at clean URLs.
        // The guide lives at /guide because /docs is the app's API reference.
        ...["explore", "pricing", "guide", "about", "contact"].map((page) => ({
          source: `/${page}`,
          destination: `/landing/${page}.html`,
        })),
      ],
    };
  },
};

export default nextConfig;

