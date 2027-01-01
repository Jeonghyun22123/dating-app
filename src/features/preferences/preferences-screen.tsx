import { usePreventRemove } from 'expo-router';
import { useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ErrorText, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { WantNoteField } from '@/features/matchmaker/notes-section';
import type { Profile } from '@/types/db';

import { preferencesFromProfile, savePreferences } from './api';
import { PreferencesForm } from './preferences-form';

type Props = {
  profile: Profile;
  title: string;
  subtitle: string;
  saveLabel: string;
  onSaved?: () => void;
  /** 있으면 왼쪽 위에 뒤로 가기 버튼을 보여줍니다 */
  onBack?: () => void;
};

/** 만남 조건을 고쳐 저장하는 화면 (설정에서 열거나, 조건이 없는 기존 가입자에게 먼저 보여줍니다). */
export function PreferencesScreen({ profile, title, subtitle, saveLabel, onSaved, onBack }: Props) {
  const [prefs, setPrefs] = useState(() => preferencesFromProfile(profile));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 저장하지 않은 변경이 있으면 나가기 전에 한 번 묻습니다 (뒤로 버튼, 화면 밀기, 안드로이드 뒤로, 웹 새로고침 모두).
  // 기존 가입자가 처음 입력하는 화면(뒤로 가기 없음)에서는 묻지 않습니다.
  const saved = preferencesFromProfile(profile);
  const changed =
    prefs.gender !== saved.gender ||
    prefs.ageMin !== saved.ageMin ||
    prefs.ageMax !== saved.ageMax ||
    prefs.distanceKm !== saved.distanceKm;
  const [leaving, setLeaving] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const continueLeaving = useRef<(() => void) | null>(null);
  const allowLeaving = usePreventRemove(!!onBack && changed && !leaving, ({ repeat }) => {
    // 저장하는 중에는 저장이 끝난 뒤 자동으로 나가므로 묻지 않습니다.
    if (saving) return;
    continueLeaving.current = repeat;
    setConfirmLeave(true);
  });

  async function handleSave() {
    const gender = prefs.gender;
    if (!gender) return setError('만나고 싶은 성별을 선택해 주세요.');
    setError(null);
    setSaving(true);
    try {
      await savePreferences(profile.id, { ...prefs, gender });
      if (onSaved) {
        setLeaving(true);
        allowLeaving();
        onSaved();
      }
    } catch {
      setError('저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen
      title={title}
      subtitle={subtitle}
      onBack={onBack}
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          <Button title={saveLabel} onPress={handleSave} loading={saving} />
        </>
      }>
      <PreferencesForm value={prefs} onChange={setPrefs} />
      {/* 기존 가입자가 처음 입력할 때(뒤로 가기 없음)는 다른 화면으로 나갈 수 없어 보여주지 않습니다 */}
      {onBack ? <WantNoteField userId={profile.id} /> : null}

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
