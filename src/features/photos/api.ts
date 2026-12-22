import { useQuery } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { queryClient } from '@/lib/query-client';
import { supabase } from '@/lib/supabase';
import type { ModerationStatus, ProfilePhoto } from '@/types/db';

export const PROFILE_BUCKET = 'profile-photos';
export const SELFIE_BUCKET = 'verification-selfies';
export const MAX_PHOTOS = 6;

export type PhotoWithUrl = ProfilePhoto & { url: string | null };

export type ModerationResult = {
  status: ModerationStatus;
  reason?: string;
  test_mode?: boolean;
  /** 사진 변경 요청에서 AI 가 바로 거절해 지운 사진 수 */
  rejected_photos?: number;
};

export const photosKey = (userId: string | undefined) => ['profile-photos', userId] as const;

/** 거절 사유 코드를 사용자에게 보여줄 문장으로 바꿉니다. */
export function moderationMessage(reason: string | null | undefined): string {
  switch (reason) {
    case 'nudity':
      return '노출이 포함된 사진은 등록할 수 없어요.';
    case 'ai_generated':
      return 'AI로 생성된 이미지는 등록할 수 없어요.';
    case 'weapon':
    case 'drug':
    case 'gore':
    case 'offensive':
      return '부적절한 내용이 포함된 사진이에요.';
    case 'no_face':
      return '얼굴이 보이지 않아요. 정면을 보고 다시 촬영해 주세요.';
    case 'multiple_faces':
      return '혼자 나온 사진으로 다시 촬영해 주세요.';
    case 'admin_rejected':
      return '사진이 검토를 통과하지 못했어요.';
    case 'no_new_photos':
      return '새로 올린 사진이 없어요.';
    case 'signup_review_in_progress':
      return '가입 심사가 끝난 뒤에 사진을 바꿀 수 있어요.';
    case 'not_allowed':
      return '지금은 사진을 바꿀 수 없어요.';
    case 'file_missing':
      return '사진 업로드가 완료되지 않았어요. 다시 시도해 주세요.';
    default:
      return '사진이 검수를 통과하지 못했어요.';
  }
}

/**
 * expo-image 에 넘길 사진 소스.
 * Signed URL 은 받을 때마다 뒤의 토큰이 바뀌어서, 그대로 쓰면 같은 사진을 매번 새로 내려받습니다.
 * 토큰을 뺀 주소를 캐시 키로 지정해 한 번 받은 사진은 기기에 저장된 것을 바로 보여줍니다.
 */
export function photoSource(url: string) {
  return { uri: url, cacheKey: url.split('?')[0] };
}

const SIGNED_URL_SECONDS = 60 * 60;
/** 남은 시간이 이보다 짧으면 새 주소를 받습니다 (화면에 오래 떠 있어도 만료되지 않도록). */
const SIGNED_URL_MIN_LEFT_MS = 20 * 60 * 1000;
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

/** 로그아웃·계정 전환 때 비웁니다. 다른 계정이 볼 권한 없는 사진 주소를 재사용하지 않도록. */
export function clearSignedUrlCache() {
  signedUrlCache.clear();
}

/**
 * 비공개 버킷의 사진 경로들을 1시간짜리 Signed URL 로 바꿉니다.
 * 파일이 없거나 볼 권한이 없는 경로는 결과에서 빠집니다.
 *
 * 한 번 받은 주소는 만료가 가까워질 때까지 다시 씁니다.
 * 웹은 주소 전체로 사진을 저장해 두기 때문에, 목록을 새로 받을 때마다 주소가 바뀌면 같은 사진을 또 내려받습니다.
 */
export async function signPhotoPaths(paths: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  const result = new Map<string, string>();
  if (unique.length === 0) return result;

  const now = Date.now();
  const missing: string[] = [];
  for (const path of unique) {
    const cached = signedUrlCache.get(path);
    if (cached && cached.expiresAt - now > SIGNED_URL_MIN_LEFT_MS) result.set(path, cached.url);
    else missing.push(path);
  }
  if (missing.length === 0) return result;

  const { data } = await supabase.storage.from(PROFILE_BUCKET).createSignedUrls(missing, SIGNED_URL_SECONDS);
  const expiresAt = now + SIGNED_URL_SECONDS * 1000;
  for (const item of data ?? []) {
    if (item.path && item.signedUrl && !item.error) {
      result.set(item.path, item.signedUrl);
      signedUrlCache.set(item.path, { url: item.signedUrl, expiresAt });
    }
  }
  return result;
}

/** 사진 보관함에서 1장 선택. 취소하면 null. */
export async function pickPhoto(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    // 자르지 않고 원본 그대로 올립니다. 화면에 보여줄 때만 칸 모양에 맞춰 잘라서 보여줍니다.
    allowsEditing: false,
    quality: 1,
  });
  return result.canceled ? null : result.assets[0].uri;
}

/**
 * 사진 보관함에서 여러 장 선택. 취소하면 빈 배열.
 * 여러 장을 고를 때는 자르기 화면이 뜨지 않고 원본 그대로 올라갑니다 (보여줄 때 알아서 4:5로 맞춰집니다).
 */
export async function pickPhotos(limit: number): Promise<string[]> {
  if (limit <= 0) return [];
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: limit,
    quality: 1,
  });
  return result.canceled ? [] : result.assets.slice(0, limit).map((asset) => asset.uri);
}

/**
 * 업로드 전 처리: 긴 변 기준으로 줄이고 JPEG 로 다시 저장합니다.
 * 다시 인코딩하면서 촬영 위치(GPS) 같은 EXIF 정보도 함께 제거됩니다.
 */
async function prepareImage(uri: string, width: number): Promise<ArrayBuffer> {
  const rendered = await ImageManipulator.manipulate(uri).resize({ width }).renderAsync();
  const saved = await rendered.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  const response = await fetch(saved.uri);
  return response.arrayBuffer();
}

async function invokeModeration(body: Record<string, string>): Promise<ModerationResult> {
  const { data, error } = await supabase.functions.invoke<ModerationResult>('moderate-photo', { body });
  if (error || !data) throw new Error('moderation_unavailable');
  return data;
}

/**
 * 프로필 사진 업로드 → DB 등록 → AI 검수 요청.
 * moderate=false (프로필 수정): 검수를 바로 요청하지 않습니다. 가입을 마친 회원의 새 사진은 서버가
 * '변경 요청 전(draft)' 상태로 받아 두고, "사진 변경 요청"을 할 때 셀카와 함께 검수합니다.
 */
export async function uploadProfilePhoto(
  userId: string,
  uri: string,
  position: number,
  moderate = true,
): Promise<ModerationResult> {
  const bytes = await prepareImage(uri, 1080);
  const path = `${userId}/${Crypto.randomUUID()}.jpg`;

  const upload = await supabase.storage
    .from(PROFILE_BUCKET)
    .upload(path, bytes, { contentType: 'image/jpeg' });
  if (upload.error) throw upload.error;

  const { data: row, error } = await supabase
    .from('profile_photos')
    .insert({ user_id: userId, storage_path: path, position })
    .select('id')
    .single();
  if (error) {
    await supabase.storage.from(PROFILE_BUCKET).remove([path]);
    throw error;
  }

  if (!moderate) {
    await queryClient.invalidateQueries({ queryKey: photosKey(userId) });
    return { status: 'pending' };
  }

  try {
    return await invokeModeration({ kind: 'profile', photo_id: row.id });
  } catch {
    // 검수 함수에 닿지 못해도 사진은 '검수 대기'로 남습니다. 승인 전에는 남에게 보이지 않습니다.
    return { status: 'pending', reason: 'moderation_unavailable' };
  } finally {
    await queryClient.invalidateQueries({ queryKey: photosKey(userId) });
  }
}

export async function deleteProfilePhoto(photo: ProfilePhoto) {
  await supabase.storage.from(PROFILE_BUCKET).remove([photo.storage_path]);
  const { error } = await supabase.from('profile_photos').delete().eq('id', photo.id);
  if (error) throw error;
  await queryClient.invalidateQueries({ queryKey: photosKey(photo.user_id) });
}

/** 승인된 내 사진 하나를 대표사진(맨 앞)으로 지정합니다. 검토 없이 바로 반영됩니다. */
export async function setMainPhoto(photo: ProfilePhoto) {
  const { error } = await supabase.rpc('set_main_photo', { p_photo_id: photo.id });
  if (error) throw error;
  await queryClient.invalidateQueries({ queryKey: photosKey(photo.user_id) });
}

/**
 * 사진 변경 요청. 방금 찍은 셀카를 올리고, 새로 올려 둔 사진들과 함께 검토를 요청합니다.
 * 결과: approved = 바로 반영됨, pending = 관리자 검토 대기, rejected = 셀카 또는 사진이 통과하지 못함.
 * 셀카는 검토가 끝나는 즉시 서버가 삭제합니다.
 */
export async function requestPhotoChange(userId: string, selfieUri: string): Promise<ModerationResult> {
  const bytes = await prepareImage(selfieUri, 720);
  const path = `${userId}/${Crypto.randomUUID()}.jpg`;
  const upload = await supabase.storage
    .from(SELFIE_BUCKET)
    .upload(path, bytes, { contentType: 'image/jpeg' });
  if (upload.error) throw upload.error;

  try {
    return await invokeModeration({ kind: 'photo_change', path });
  } finally {
    await queryClient.invalidateQueries({ queryKey: photosKey(userId) });
  }
}

/** 반려 안내를 확인했음을 알립니다 (반려된 사진 기록도 함께 정리됩니다). */
export async function dismissPhotoReview(userId: string) {
  const { error } = await supabase.rpc('dismiss_photo_review');
  if (error) throw error;
  await queryClient.invalidateQueries({ queryKey: photosKey(userId) });
}

export async function fetchMyPhotos(userId: string): Promise<PhotoWithUrl[]> {
  const { data, error } = await supabase
    .from('profile_photos')
    .select('id, user_id, storage_path, position, moderation_status, moderation_reason')
    .eq('user_id', userId)
    .order('position')
    .order('created_at');
  if (error) throw error;

  const photos = (data ?? []) as ProfilePhoto[];
  // 거절된 사진은 서버가 파일을 지우므로 URL 을 만들지 않습니다.
  const visible = photos.filter((photo) => photo.moderation_status !== 'rejected');
  if (visible.length === 0) return photos.map((photo) => ({ ...photo, url: null }));

  const urlByPath = await signPhotoPaths(visible.map((photo) => photo.storage_path));
  return photos.map((photo) => ({ ...photo, url: urlByPath.get(photo.storage_path) ?? null }));
}

export function useMyPhotos(userId: string | undefined) {
  return useQuery({
    queryKey: photosKey(userId),
    queryFn: () => fetchMyPhotos(userId!),
    enabled: !!userId,
  });
}

/**
 * 인증 셀카 제출. 올린 셀카는 본인도 다시 내려받을 수 없고,
 * 서버가 검증을 마치는 즉시 삭제합니다 (수동 심사 대기 중일 때만 잠시 보관).
 */
export async function submitSelfie(userId: string, uri: string): Promise<ModerationResult> {
  const bytes = await prepareImage(uri, 720);
  const path = `${userId}/${Crypto.randomUUID()}.jpg`;

  const upload = await supabase.storage
    .from(SELFIE_BUCKET)
    .upload(path, bytes, { contentType: 'image/jpeg' });
  if (upload.error) throw upload.error;

  return invokeModeration({ kind: 'selfie', path });
}
