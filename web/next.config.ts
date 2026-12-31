import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets the app work at 127.0.0.1 as well as localhost in development.
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
