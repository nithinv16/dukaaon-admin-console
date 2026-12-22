import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE, verifyAdminSession } from '@/lib/admin-session';

/** Who is signed in, from the session cookie. 401 (from middleware) when nobody is. */
export async function GET(request: NextRequest) {
  const session = await verifyAdminSession(request.cookies.get(ADMIN_COOKIE)?.value);
  if (!session) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  return NextResponse.json({ admin: { id: session.id, email: session.email, role: session.role }, expires_at: session.exp });
}
