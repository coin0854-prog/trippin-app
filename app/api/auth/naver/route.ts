import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';

export async function GET(req: NextRequest) {
  const origin = new URL(req.url).origin;
  const state = crypto.randomBytes(16).toString('hex');
  const naverAuthUrl = new URL('https://nid.naver.com/oauth2.0/authorize');
  naverAuthUrl.searchParams.set('response_type', 'code');
  naverAuthUrl.searchParams.set('client_id', process.env.NAVER_CLIENT_ID!);
  naverAuthUrl.searchParams.set('redirect_uri', `${origin}/api/auth/naver/callback`);
  naverAuthUrl.searchParams.set('state', state);

  const res = NextResponse.redirect(naverAuthUrl.toString());
  res.cookies.set('naver_oauth_state', state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 300,
  });
  return res;
}
