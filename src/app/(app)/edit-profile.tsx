import { useFocusEffect, usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Dialog } from '@/components/ui/dialog';
import { ErrorText, LoadingScreen, Screen } from '@/components/ui/screen';
import { SelectCard } from '@/components/ui/select-card';
import { TextField } from '@/components/ui/text-field';
import { refreshMyProfile, updateProfile, useMyProfile } from '@/features/profile/api';
import { HOBBY_TAGS, LIMITS, PURPOSES } from '@/features/profile/constants';
import type { Profile, Purpose } from '@/types/db';
import { MbtiPicker, mbtiFromDraft, toMbtiDraft, type MbtiDraft } from '@/features/profile/mbti-picker';

function EditForm({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [nickname, setNickname] = useState(profile.nickname);
  const [purpose, setPurpose] = useState<Purpose>(profile.purpose);
  const [hobbies, setHobbies] = useState<string[]>(profile.hobbies);
  const [bio, setBio] = useState(profile.bio ?? '');
  const [mbti, setMbti] = useState<MbtiDraft>(() => toMbtiDraft(profile.mbti));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 저장하지 않은 변경이 있으면 나가기 전에 한 번 묻습니다 (뒤로 버튼, 화면 밀기, 안드로이드 뒤로, 웹 새로고침 모두).
  // 사진 관리·동네 설정으로 들어가는 것은 이 화면이 그대로 남아 있어 묻지 않습니다.
  const changed =
    nickname.trim() !== profile.nickname ||
    purpose !== profile.purpose ||
    [...hobbies].sort().join() !== [...profile.hobbies].sort().join() ||
    bio.trim() !== (profile.bio ?? '').trim() ||
    mbti.join() !== toMbtiDraft(profile.mbti).join();
  const [leaving, setLeaving] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const continueLeaving = useRef<(() => void) | null>(null);
  const allowLeaving = usePreventRemove(changed && !leaving, ({ repeat }) => {
    // 저장하는 중에는 저장이 끝난 뒤 자동으로 나가므로 묻지 않습니다.
    if (saving) return;
    continueLeaving.current = repeat;
    setConfirmLeave(true);
  });
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  const photoReviewing = profile.photo_review_status === 'reviewing';
  // 사진 검토 결과(승인·반려)는 서버에서 바뀌므로 이 화면에 올 때마다 새로 확인합니다.
  const userId = profile.id;
  useFocusEffect(
    useCallback(() => {
      refreshMyProfile(userId);
    }, [userId]),
  );

  function toggleHobby(tag: string) {
    setHobbies((current) =>
      current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag],
    );
  }

  async function handleSave() {
    const name = nickname.trim();
    if (name.length < LIMITS.nicknameMin || name.length > LIMITS.nicknameMax) {
      return setError(`닉네임은 ${LIMITS.nicknameMin}~${LIMITS.nicknameMax}자로 입력해 주세요.`);
    }
    if (hobbies.length === 0) return setError('취미를 1개 이상 선택해 주세요.');
    const mbtiValue = mbtiFromDraft(mbti);
    if (mbtiValue === undefined) return setError('MBTI 4가지를 모두 고르거나 "선택 안 함"을 눌러 주세요.');
    setError(null);
    setSaving(true);
    try {
      await updateProfile(profile.id, { nickname: name, purpose, hobbies, bio, mbti: mbtiValue });
      await refreshMyProfile(profile.id);
      setLeaving(true);
      allowLeaving();
      back();
    } catch {
      setError('저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
      setSaving(false);
    }
  }

  return (
    <Screen
      title="프로필 수정"
      onBack={back}
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          <Button title="저장" onPress={handleSave} loading={saving} />
        </>
      }>
      <View className="flex-row gap-2">
        <View className="relative flex-1">
          {/* 사진 변경을 검토하는 동안에는 사진 관리를 잠급니다 (기존 사진이 그대로 보입니다). */}
          <Button
            title="사진 관리"
            variant="secondary"
            disabled={photoReviewing}
            onPress={() => router.push('/edit-photos')}
          />
          {photoReviewing ? (
            <View
              pointerEvents="none"
              className="absolute -top-2 right-2 rounded-full bg-brand-500 px-2.5 py-0.5">
              <Text className="text-xs font-bold text-white">사진 검토 중</Text>
            </View>
          ) : null}
        </View>
        <View className="flex-1">
          <Button title="동네 다시 설정" variant="secondary" onPress={() => router.push('/edit-location')} />
        </View>
      </View>

      <TextField label="닉네임" value={nickname} onChangeText={setNickname} maxLength={LIMITS.nicknameMax} />

      <View className="gap-2">
        <Text className="text-sm font-medium text-muted">만남 목적</Text>
        {PURPOSES.map((item) => (
          <SelectCard
            key={item.value}
            label={item.label}
            description={item.description}
            selected={purpose === item.value}
            onPress={() => setPurpose(item.value)}
          />
        ))}
      </View>

      <MbtiPicker value={mbti} onChange={setMbti} />

      <View className="gap-2">
        <Text className="text-sm font-medium text-muted">
          취미 ({hobbies.length}/{LIMITS.hobbiesMax})
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {HOBBY_TAGS.map((tag) => {
            const selected = hobbies.includes(tag);
            return (
              <Chip
                key={tag}
                label={tag}
                selected={selected}
                disabled={!selected && hobbies.length >= LIMITS.hobbiesMax}
                onPress={() => toggleHobby(tag)}
              />
            );
          })}
        </View>
      </View>

      <TextField
        label="자기소개"
        value={bio}
        onChangeText={setBio}
        placeholder="주말엔 주로 뭘 하는지, 어떤 사람을 만나고 싶은지 적어보세요."
        multiline
        maxLength={LIMITS.bioMax}
        hint={`${bio.length}/${LIMITS.bioMax} · 50자 이상 적으면 신뢰 점수가 올라가요`}
      />

      <Text className="text-sm leading-5 text-subtle">성별과 생년월일은 바꿀 수 없어요.</Text>

      <Dialog visible={confirmLeave} onClose={() => setConfirmLeave(false)} title="저장하지 않고 나갈까요?">
        <Text className="text-base leading-6 text-muted">
          지금 나가면 바꾼 내용이 사라져요. 남기려면 돌아가서 저장을 눌러 주세요.
        </Text>
        <Button
          title="저장하지 않고 나가기"
          variant="danger"
          onPress={() => {
            setConfirmLeave(false);
            setLeaving(true);
            continueLeaving.current?.();
          }}
        />
        <Button title="계속 수정하기" variant="ghost" onPress={() => setConfirmLeave(false)} />
      </Dialog>
    </Screen>
  );
}

/** 내 프로필 > 프로필 수정 */
export default function EditProfileScreen() {
  const { data: profile } = useMyProfile();
  if (!profile) return <LoadingScreen />;
  return <EditForm profile={profile} />;
}
