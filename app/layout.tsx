import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'TripPin — 여행 일정 · SNS 지도 · 가계부 플래너',
  description: 'SNS 링크 분석 지도 마킹, 일자별 여행 일정, 환율·N빵 정산 가계부',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
