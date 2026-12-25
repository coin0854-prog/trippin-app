import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

const ALLOWED_SNS_HOSTS = [
  'instagram.com',
  'www.instagram.com',
  'youtube.com',
  'www.youtube.com',
  'youtu.be',
  'blog.naver.com',
  'm.blog.naver.com',
  'naver.me',
  'tiktok.com',
  'www.tiktok.com',
  'vt.tiktok.com',
];

function isAllowedUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_SNS_HOSTS.some((h) => parsed.hostname === h || parsed.hostname.endsWith('.' + h));
  } catch {
    return false;
  }
}

function detectPlatform(url?: string): string {
  if (!url) return 'SNS 캡처';
  const lower = url.toLowerCase();
  if (lower.includes('instagram.com')) return '인스타그램';
  if (lower.includes('youtu')) return '유튜브';
  if (lower.includes('naver')) return '네이버 블로그';
  if (lower.includes('tiktok.com')) return '틱톡';
  return '웹 링크';
}

async function fetchUrlMetadata(url: string): Promise<string> {
  if (!isAllowedUrl(url)) return '';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TripPinBot/1.0)', 'Accept-Language': 'ko-KR,ko;q=0.9' },
    });
    if (!res.ok) return '';
    const html = await res.text();
    const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ?? '';
    const ogDesc = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)?.[1] ?? '';
    const title = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] ?? '';
    return [title, ogTitle, ogDesc].filter(Boolean).join('\n').slice(0, 1500);
  } catch {
    return '';
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(req: NextRequest) {
  try {
    const cookieStore = await cookies();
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

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });

    const { url, rawText, imageBase64, imageMimeType, tripId, autoSave = false } = await req.json();
    if (!url && !rawText && !imageBase64) {
      return NextResponse.json({ error: 'SNS URL, 본문, 또는 캡처 이미지 중 하나는 필수입니다.' }, { status: 400 });
    }

    const metadataText = url ? await fetchUrlMetadata(url) : '';
    const parts: Array<Record<string, unknown>> = [
      {
        text: [
          '다음 SNS 정보에서 여행자가 방문하려는 핵심 장소 1곳을 추출하세요.',
          url ? `URL: ${url}` : '',
          metadataText ? `메타데이터:\n${metadataText}` : '',
          rawText ? `본문:\n${rawText}` : '',
        ].filter(Boolean).join('\n\n'),
      },
    ];
    if (imageBase64 && imageMimeType) {
      parts.push({ inlineData: { mimeType: imageMimeType, data: imageBase64 } });
    }

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'OBJECT',
              properties: {
                placeName: { type: 'STRING' },
                cityOrRegion: { type: 'STRING' },
                category: { type: 'STRING', enum: ['관광지', '맛집', '카페/쇼핑', '숙소', '기타'] },
                summaryMemo: { type: 'STRING' },
              },
              required: ['placeName', 'cityOrRegion', 'category', 'summaryMemo'],
            },
          },
        }),
      }
    );
    if (!geminiRes.ok) throw new Error(`Gemini API 오류: ${geminiRes.status}`);
    const geminiData = await geminiRes.json();
    const extracted = JSON.parse(geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');

    const placesRes = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': process.env.GOOGLE_PLACES_API_KEY!,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location,places.rating',
      },
      body: JSON.stringify({
        textQuery: `${extracted.placeName || ''} ${extracted.cityOrRegion || ''}`.trim(),
        languageCode: 'ko',
        maxResultCount: 1,
      }),
    });
    if (!placesRes.ok) throw new Error(`Google Places API 오류: ${placesRes.status}`);
    const placesData = await placesRes.json();
    const top = placesData?.places?.[0];
    if (!top?.location) return NextResponse.json({ error: '지도 좌표를 찾지 못했습니다.', extracted }, { status: 404 });

    const payload = {
      trip_id: tripId,
      created_by: user.id,
      place_name: top.displayName?.text || extracted.placeName,
      external_place_id: top.id,
      category: extracted.category || '관광지',
      address: top.formattedAddress || '',
      rating: typeof top.rating === 'number' ? Number(top.rating.toFixed(1)) : null,
      lat: top.location.latitude,
      lng: top.location.longitude,
      source_platform: detectPlatform(url),
      source_url: url ?? null,
      memo: extracted.summaryMemo || '',
    };

    if (autoSave && tripId) {
      const { data: savedRow, error: insertError } = await supabase
        .from('saved_places')
        .insert(payload)
        .select()
        .single();
      if (insertError) return NextResponse.json({ error: insertError.message }, { status: 400 });
      return NextResponse.json({ place: savedRow, saved: true }, { status: 201 });
    }

    return NextResponse.json({ place: payload, saved: false }, { status: 200 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : '서버 오류' }, { status: 500 });
  }
}
