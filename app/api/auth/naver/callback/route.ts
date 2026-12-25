import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function GET(req: NextRequest) {
  const { searchParams, origin } = new URL(req.url);
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const cookieStore = await cookies();
  const savedState = cookieStore.get('naver_oauth_state')?.value;

  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(`${origin}/login?error=naver_invalid_state`);
  }

  const tokenUrl = new URL('https://nid.naver.com/oauth2.0/token');
  tokenUrl.searchParams.set('grant_type', 'authorization_code');
  tokenUrl.searchParams.set('client_id', process.env.NAVER_CLIENT_ID!);
  tokenUrl.searchParams.set('client_secret', process.env.NAVER_CLIENT_SECRET!);
  tokenUrl.searchParams.set('code', code);
  tokenUrl.searchParams.set('state', state);

  const tokenJson = await (await fetch(tokenUrl.toString(), { method: 'POST' })).json();
  if (!tokenJson?.access_token) return NextResponse.redirect(`${origin}/login?error=naver_token_failed`);

  const profileJson = await (
    await fetch('https://openapi.naver.com/v1/nid/me', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    })
  ).json();
  const naverUser = profileJson?.response;
  if (!naverUser?.id) return NextResponse.redirect(`${origin}/login?error=naver_profile_failed`);

  const email: string = naverUser.email || `naver_${naverUser.id}@trippin.local`;
  const nickname: string = naverUser.nickname || naverUser.name || '네이버 여행러';
  const avatarUrl: string | null = naverUser.profile_image || null;

  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );

  await supabaseAdmin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { name: nickname, avatar_url: avatarUrl },
    app_metadata: { provider: 'naver', naver_id: naverUser.id },
  });

  const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
    type: 'magiclink',
    email,
  });
  if (linkError || !linkData?.properties?.hashed_token) {
    return NextResponse.redirect(`${origin}/login?error=supabase_link_failed`);
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list: Array<{ name: string; value: string; options?: Parameters<typeof cookieStore.set>[2] }>) =>
  list.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
      },
    }
  );

  const { error: verifyError } = await supabase.auth.verifyOtp({
    token_hash: linkData.properties.hashed_token,
    type: 'magiclink',
  });

  const response = NextResponse.redirect(verifyError ? `${origin}/login?error=naver_session_failed` : `${origin}/`);
  response.cookies.delete('naver_oauth_state');
  return response;
}
