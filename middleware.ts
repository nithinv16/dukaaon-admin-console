import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE, adminSessionConfigured, verifyAdminSession } from '@/lib/admin-session';

/**
 * Every admin API route requires a signed admin session cookie (see lib/admin-session.ts).
 * Only the login endpoint is open. Fails closed: if ADMIN_SESSION_SECRET is missing, the
 * protected routes return 503 instead of running unauthenticated.
 */
const PUBLIC_API = new Set(['/api/admin/validate-credentials', '/api/admin/logout']);

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (request.method === 'OPTIONS' || PUBLIC_API.has(pathname)) return NextResponse.next();

  if (!adminSessionConfigured()) {
    return NextResponse.json({ error: 'Admin sessions are not configured on the server' }, { status: 503 });
  }
  const session = await verifyAdminSession(request.cookies.get(ADMIN_COOKIE)?.value);
  if (!session) {
    return NextResponse.json({ error: 'Not signed in', code: 'ADMIN_SESSION_REQUIRED' }, { status: 401 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/api/admin/:path*', '/api/upload-product-image/:path*', '/api/upload-category-image/:path*'],
};
