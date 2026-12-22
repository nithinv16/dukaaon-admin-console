/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  // ONLY browser-safe values here. Next.js inlines every `env` entry into any bundle that
  // references it, so SUPABASE_SERVICE_ROLE_KEY (and AUTHKEY_API_KEY) used to be shipped
  // to every visitor in the public JavaScript. Server secrets now reach the API routes
  // through .env.production, which amplify.yml writes at build time.
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV || 'production',
  },
  // Note: Removed 'output: standalone' as it may conflict with AWS Amplify's deployment model
  // AWS Amplify handles Next.js deployment differently
  // The old `Access-Control-Allow-Origin: *` header on /api/* was removed: the admin API is
  // only called by this site itself (same origin), and now relies on a session cookie.
  experimental: {
    serverComponentsExternalPackages: ['@supabase/supabase-js'],
  },
};

module.exports = nextConfig;
