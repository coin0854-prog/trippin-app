'use client';

import { useMemo, useRef, useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import type { PlaceCategory, SavedPlace } from '@/types/trippin';

interface AnalyzedPreview {
  place_name: string;
  external_place_id: string | null;
  category: PlaceCategory;
  address: string | null;
  rating: number | null;
  lat: number;
  lng: number;
  source_platform: string;
  source_url: string | null;
  memo: string;
}

interface SnsPlaceAnalyzerProps {
  tripId: string;
  onSaved?: (place: SavedPlace) => void;
}

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

function readFileAsBase64(file: File): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) return reject(new Error('이미지를 읽을 수 없습니다.'));
      resolve({ base64: result.slice(commaIdx + 1), mimeType: file.type || 'image/jpeg', previewUrl: result });
    };
    reader.onerror = () => reject(new Error('이미지 변환 중 오류가 발생했습니다.'));
    reader.readAsDataURL(file);
  });
}

export default function SnsPlaceAnalyzer({ tripId, onSaved }: SnsPlaceAnalyzerProps) {
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [url, setUrl] = useState('');
  const [rawText, setRawText] = useState('');
  const [autoSave, setAutoSave] = useState(false);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [preview, setPreview] = useState<AnalyzedPreview | null>(null);

  const handleSelectImage = async (file: File | null) => {
    setErrorMsg(null);
    if (!file) return;
    if (!file.type.startsWith('image/')) return setErrorMsg('이미지 파일만 업로드할 수 있습니다.');
    if (file.size > MAX_IMAGE_BYTES) return setErrorMsg('4MB 이하 이미지만 업로드할 수 있습니다.');
    try {
      const parsed = await readFileAsBase64(file);
      setImageBase64(parsed.base64);
      setImageMimeType(parsed.mimeType);
      setImagePreviewUrl(parsed.previewUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '이미지 처리 실패');
    }
  };

  const clearImage = () => {
    setImageBase64(null);
    setImageMimeType(null);
    setImagePreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setPreview(null);
    if (!url.trim() && !rawText.trim() && !imageBase64) {
      return setErrorMsg('SNS 링크, 본문, 또는 캡처 이미지 중 하나를 입력해 주세요.');
    }
    setAnalyzing(true);
    try {
      const res = await fetch('/api/analyze-sns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: url.trim() || undefined,
          rawText: rawText.trim() || undefined,
          imageBase64: imageBase64 ?? undefined,
          imageMimeType: imageMimeType ?? undefined,
          tripId,
          autoSave,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || '장소 분석 실패');
      if (data.saved && data.place) {
        onSaved?.(data.place as SavedPlace);
        setUrl('');
        setRawText('');
        clearImage();
        return;
      }
      setPreview(data.place as AnalyzedPreview);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '오류가 발생했습니다.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirmSave = async () => {
    if (!preview) return;
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('로그인이 필요합니다.');
      const { data, error } = await supabase
        .from('saved_places')
        .insert({ ...preview, trip_id: tripId, created_by: user.id })
        .select()
        .single();
      if (error) throw error;
      onSaved?.(data as SavedPlace);
      setPreview(null);
      setUrl('');
      setRawText('');
      clearImage();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '핀 저장 실패');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-sm font-bold text-slate-900">SNS 링크 · 캡처 자동 장소 추출</h2>
      <form onSubmit={handleAnalyze} className="space-y-2.5">
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.instagram.com/p/..."
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
        />
        <textarea
          rows={2}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="게시물 본문 붙여넣기 (선택)"
          className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
        />
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-center">
          <input ref={fileInputRef} type="file" accept="image/*" onChange={(e) => handleSelectImage(e.target.files?.[0] ?? null)} className="hidden" />
          {imagePreviewUrl ? (
            <div className="space-y-2">
              <img src={imagePreviewUrl} alt="SNS 캡처" className="mx-auto max-h-36 rounded-lg object-contain" />
              <button type="button" onClick={clearImage} className="text-xs font-semibold text-rose-600">이미지 삭제</button>
            </div>
          ) : (
            <button type="button" onClick={() => fileInputRef.current?.click()} className="text-xs font-medium text-slate-600 hover:text-blue-600">
              SNS 캡처 이미지 업로드 (최대 4MB)
            </button>
          )}
        </div>
        <div className="flex items-center justify-between">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <input type="checkbox" checked={autoSave} onChange={(e) => setAutoSave(e.target.checked)} />
            바로 저장
          </label>
          <button type="submit" disabled={analyzing} className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
            {analyzing ? 'AI 분석 중...' : '장소 분석'}
          </button>
        </div>
      </form>
      {errorMsg && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600">{errorMsg}</p>}
      {preview && (
        <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
          <p className="text-xs font-bold text-emerald-900">{preview.place_name}</p>
          <p className="text-[11px] text-slate-600">{preview.address}</p>
          <input
            type="text"
            value={preview.memo}
            onChange={(e) => setPreview({ ...preview, memo: e.target.value })}
            className="w-full rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-xs"
          />
          <button type="button" disabled={saving} onClick={handleConfirmSave} className="w-full rounded-lg bg-emerald-600 py-1.5 text-xs font-semibold text-white">
            {saving ? '저장 중...' : '내 지도에 핀 저장'}
          </button>
        </div>
      )}
    </div>
  );
}
