import { NextRequest, NextResponse } from 'next/server';
import { getAdminSupabaseClient } from '@/lib/supabase-admin';
import {
  ADMIN_COOKIE,
  adminCookieOptions,
  adminSessionConfigured,
  signAdminSession,
} from '@/lib/admin-session';

const ADMIN_ROLE = (role: unknown) => {
  const r = String(role || '');
  return r.toLowerCase().includes('admin') || r === 'Super Admin' || r === 'Employee';
};

/**
 * Admin login. Checks the credentials with validate_admin_credentials and, on success,
 * sets the signed HttpOnly session cookie that middleware.ts requires on /api/admin/*.
 * The response body is unchanged ({success, admin, message}) so the login page keeps working.
 */
export async function POST(request: NextRequest) {
  try {
    const { email, password } = await request.json();

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }
    if (!adminSessionConfigured()) {
      console.error('ADMIN_SESSION_SECRET is not configured; refusing admin login');
      return NextResponse.json(
        { success: false, message: 'Server configuration error. Please contact support.' },
        { status: 503 }
      );
    }

    const supabase = getAdminSupabaseClient();
    const { data, error } = await supabase.rpc('validate_admin_credentials', {
      input_email: email,
      input_password: password,
    });

    if (error || !data) {
      if (error) console.error('Admin credentials validation RPC error:', error.code);
      return NextResponse.json({ success: false, message: 'Invalid credentials' }, { status: 401 });
    }

    const admin = (data as any).admin;
    if (!(data as any).success || !admin?.id || !admin?.email || !ADMIN_ROLE(admin.role)) {
      return NextResponse.json(data, { status: 200 });
    }

    const response = NextResponse.json(data, { status: 200 });
    response.cookies.set(ADMIN_COOKIE, await signAdminSession(admin), adminCookieOptions);
    return response;
  } catch (error: any) {
    console.error('Admin credentials validation error:', error?.message);
    const errorMessage = error?.message?.includes('not configured')
      ? 'Server configuration error. Please check environment variables in AWS Amplify.'
      : 'Internal server error';
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
