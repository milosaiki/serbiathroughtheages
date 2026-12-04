import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: { unoptimized: true },
  // app/global-not-found.tsx: the root layout sits under the dynamic [locale] segment, so a URL that matches
  // no route has no layout to render a 404 inside.
  experimental: { globalNotFound: true },
};

export default nextConfig;
