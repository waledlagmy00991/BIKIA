/** @type {import('next').NextConfig} */
// StrictMode is disabled: in dev it replays mount/unmount, and drei <Html> destroys its nested
// React root synchronously inside a layout-effect cleanup. React 19 then aborts with
// "Attempted to synchronously unmount a root while React was already rendering".
// The 3D scene is behind the login only and the portal target is already stable (see LoginExperience), so scene work is unaffected.
const nextConfig = { reactStrictMode: false, transpilePackages: ['three'] };
export default nextConfig;
