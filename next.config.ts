import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {
  output: "standalone",
  // Cache Components strictness is not needed for the scaffold; re-enable
  // once data pages are wrapped in explicit Suspense boundaries.
  cacheComponents: false,
  typedRoutes: false,
  serverExternalPackages: ["@prisma/client", "nodemailer"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
