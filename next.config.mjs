/** @type {import('next').NextConfig} */
const nextConfig = {
  // Rep counter files: the version is in the name, so phones keep them for good.
  async headers() {
    return [{ source: "/pose/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }];
  },
  experimental: {
    // The link-preview poster reads its bundled fonts from disk.
    outputFileTracingIncludes: {
      "/opengraph-image": ["./app/og-fonts/**"],
    },
  },
};

export default nextConfig;
