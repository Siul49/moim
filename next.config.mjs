/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingIncludes: {
    "/api/og/**": ["./src/app/fonts/og/*.woff"],
  },
};

export default nextConfig;
