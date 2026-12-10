/** @type {import('next').NextConfig} */
const nextConfig = {
  // Needed later for the Cloud Run Docker image.
  output: "standalone",
};

export default nextConfig;
