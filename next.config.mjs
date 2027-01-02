/** @type {import('next').NextConfig} */
const nextConfig = {
  // Rep counter and 3D body files: the version is in the name, so phones keep them for good.
  async headers() {
    const keep = [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }];
    return [
      { source: "/pose/:path*", headers: keep },
      { source: "/body/:path*", headers: keep },
    ];
  },
  experimental: {
    // The link-preview poster reads its bundled fonts from disk.
    outputFileTracingIncludes: {
      "/opengraph-image": ["./app/og-fonts/**"],
    },
  },
};

export default nextConfig;
