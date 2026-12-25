# TripPin (Next.js App Router + Supabase)

SNS 링크/캡처 분석 → 지도 핀 저장, 일자별 여행 일정, 환율·N빵 정산 가계부, 구글·카카오·네이버 소셜 로그인을 지원하는 여행 플래너 스타터 프로젝트입니다.

## 빠른 시작
1. `cp .env.example .env.local` 후 키 입력
2. Supabase SQL Editor에서 `supabase/schema.sql` 실행
3. Supabase Dashboard → Database → Replication에서 `saved_places`, `itinerary_items`, `expenses`, `expense_splits` Realtime 활성화
4. `npm install && npm run dev`
5. GitHub 저장소에 푸시 후 Vercel에서 Import하여 배포
