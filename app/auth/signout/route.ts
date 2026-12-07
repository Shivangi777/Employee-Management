import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

async function handle(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const reason = request.nextUrl.searchParams.get('reason');
  // relative Location: never trusts the Host header
  const location = reason === 'unauthorized' ? '/login?error=unauthorized' : reason === 'idle' ? '/login?error=idle' : '/login';
  const res = new NextResponse(null, { status: 303, headers: { Location: location } });
  return res;
}

export async function POST(request: NextRequest) {
  // same-origin check (CSRF)
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (origin && (!host || new URL(origin).host !== host)) return new NextResponse('Forbidden', { status: 403 });
  return handle(request);
}
// GET is only used to bounce signed-in users who are not on the allow-list
export async function GET(request: NextRequest) {
  return handle(request);
}
