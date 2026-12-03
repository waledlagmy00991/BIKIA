/* @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  transpilePackages: ['three', '@bikia/ui', '@bikia/catalog', '@bikia/i18n', '@bikia/authorization'],
};
export default nextConfig;
