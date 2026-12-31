import { Image } from 'expo-image';
import { useState } from 'react';
import { Switch, Text, View } from 'react-native';

import { photoSource } from '@/features/photos/api';
import { PURPOSES } from '@/features/profile/constants';
import { useThemeColors } from '@/theme/theme-view';

import {
  formatDateTime,
  GENDER_LABEL,
  type AdminIntroductions,
  type IntroductionDraft,
  type IntroductionPerson,
  type IntroductionRun,
  makeIntroductions,
  reviewIntroduction,
  setIntroductionAuto,
  setIntroductionReview,
  useAdminIntroductions,
} from './api';
import { ActionButton, Badge, Card, ListState, useActionError } from './parts';

function PersonColumn({ person }: { person: IntroductionPerson }) {
  return (
    <View className="flex-1 gap-1.5">
      <View className="aspect-square w-full overflow-hidden rounded-xl bg-field">
        {person.photoUrl ? (
          <Image source={photoSource(person.photoUrl)} style={{ flex: 1 }} contentFit="cover" />
        ) : null}
      </View>
      <Text className="text-base font-semibold text-fg">
        {person.nickname} ({person.age}, {GENDER_LABEL[person.gender]})
      </Text>
      <Text className="text-sm text-muted">{person.neighborhood_name ?? '동네 없음'}</Text>
      <View className="flex-row flex-wrap gap-1">
        {person.verification_status !== 'approved' ? <Badge label="셀카 미승인" tone="amber" /> : null}
        {person.report_count > 0 ? <Badge label={`신고 ${person.report_count}건`} tone="red" /> : null}
      </View>
      {person.hobbies.length ? (
        <Text className="text-sm leading-5 text-fg">{person.hobbies.join(', ')}</Text>
      ) : null}
      {person.bio ? <Text className="text-sm leading-5 text-muted">{person.bio}</Text> : null}
    </View>
  );
}

/** 소개 한 장. sent 면 이미 보낸 소개라 버튼이 없습니다. */
function DraftCard({ draft, sent }: { draft: IntroductionDraft; sent?: boolean }) {
  const { error, run } = useActionError();
  const purpose = PURPOSES.find((item) => item.value === draft.people[0]?.purpose)?.label;
  return (
    <Card>
      <View className="flex-row flex-wrap items-center gap-2">
        <Badge
          label={draft.source === 'ai' ? 'AI가 고름' : '조건으로 고름'}
          tone={draft.source === 'ai' ? 'green' : 'neutral'}
        />
        {purpose ? <Badge label={purpose} tone="neutral" /> : null}
        <Text className="text-xs text-subtle">{formatDateTime(draft.created_at)}</Text>
      </View>
      <View className="flex-row gap-3">
        {draft.people.map((person) => (
          <PersonColumn key={person.id} person={person} />
        ))}
      </View>
      <View className="gap-2 rounded-xl bg-field p-3">
        {draft.reasons.map((reason, i) => (
          <Text key={reason} className="text-sm leading-5 text-fg">
            이유 {i + 1}: {reason}
          </Text>
        ))}
        <Text className="text-sm leading-5 text-fg">다른 점: {draft.difference}</Text>
        <Text className="text-sm leading-5 text-fg">첫 질문: {draft.question}</Text>
      </View>
      {error ? <Text className="text-sm text-danger">{error}</Text> : null}
      {sent ? null : (
        <View className="flex-row justify-end gap-2">
          <ActionButton
            title="보내지 않기"
            tone="danger"
            confirm
            onPress={() => run(() => reviewIntroduction(draft.id, false), '처리하지 못했어요.')}
          />
          <ActionButton
            title="두 사람에게 보내기"
            tone="primary"
            onPress={() => run(() => reviewIntroduction(draft.id, true), '보내지 못했어요.')}
          />
        </View>
      )}
    </Card>
  );
}

/** 저녁 8시 자동 소개가 마지막으로 어떻게 끝났는지 */
function lastRunText(last: AdminIntroductions['last_run']) {
  if (!last) return '아직 자동으로 소개한 적이 없어요.';
  const when = `최근 자동 소개: ${formatDateTime(last.started_at)}`;
  if (!last.answered) {
    return last.running
      ? `${when}, 지금 만드는 중이에요.`
      : `${when}, 실패했어요. matchmaker-introduce 함수를 다시 배포해 주세요.`;
  }
  return [
    `${when}, ${last.made}건을 만들었어요.`,
    last.none > 0 ? `${last.none}명은 조건에 맞는 사람이 없었어요.` : null,
    last.done ? null : '아직 남은 회원이 있어요.',
  ]
    .filter(Boolean)
    .join(' ');
}

function SettingSwitch({
  label,
  text,
  value,
  onChange,
}: {
  label: string;
  text: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const colors = useThemeColors();
  return (
    <View className="flex-row items-center justify-between gap-3">
      <View className="flex-1 gap-1">
        <Text className="text-base font-semibold text-fg">{label}</Text>
        <Text className="text-sm leading-5 text-muted">{text}</Text>
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.line, true: colors.brand }}
        thumbColor="#ffffff"
        // 웹 전용 색 지정 (react-native-web)
        {...({ activeThumbColor: '#ffffff', activeTrackColor: colors.brand } as object)}
      />
    </View>
  );
}

function runText(result: IntroductionRun) {
  if (result.made === 0 && result.none === 0 && !result.waiting) {
    return '오늘 소개를 찾을 회원이 없어요. 모두 오늘 소개를 받았거나 답을 정하는 중이에요.';
  }
  return [
    `소개 ${result.made}건을 만들었어요.`,
    result.none > 0 ? `${result.none}명은 조건에 맞는 사람이 없었어요.` : null,
    result.waiting ? '아직 남은 회원이 있으니 한 번 더 눌러 주세요.' : null,
  ]
    .filter(Boolean)
    .join(' ');
}

/** 관리자 > 소개: 자동 소개를 켜고 끄고, 오늘 나간 소개를 봅니다. 직접 만들어 검토할 수도 있습니다. */
export function Introductions() {
  const query = useAdminIntroductions();
  const { error, run } = useActionError();
  const [result, setResult] = useState<IntroductionRun | null>(null);

  if (!query.data) {
    return (
      <ListState
        loading={query.isPending}
        error={query.isError}
        empty={query.data === null}
        emptyText="supabase_matchmaker_3.sql 을 먼저 실행해 주세요."
        onRetry={() => query.refetch()}
      />
    );
  }
  const { review, auto, last_run, drafts, sent_today = [], sent, opened, matched } = query.data;

  return (
    <View className="gap-3">
      <Card>
        {auto !== undefined ? (
          <SettingSwitch
            label="매일 저녁 8시에 자동으로 소개하기"
            text={
              auto
                ? '한 사람에게 하루 한 명씩, 승인 없이 바로 보내요. 끄면 바로 멈춰요.'
                : '꺼져 있어요. 켜면 매일 저녁 8시에 짝을 지어 승인 없이 바로 보내요.'
            }
            value={auto}
            onChange={(value) =>
              run(() => setIntroductionAuto(value), '바꾸지 못했어요. 잠시 후 다시 시도해 주세요.')
            }
          />
        ) : null}
        {auto || last_run ? <Text className="text-sm leading-5 text-fg">{lastRunText(last_run)}</Text> : null}
        <SettingSwitch
          label="내가 승인한 소개만 보내기"
          text={
            review
              ? auto
                ? '저녁 8시에 만든 소개도 아래에 쌓이고, 보내기를 눌러야 두 사람에게 보여요.'
                : '만든 소개가 아래에 쌓이고, 보내기를 눌러야 두 사람에게 보여요.'
              : '꺼져 있어요. 소개를 만들면 검토 없이 바로 두 사람에게 보여요.'
          }
          value={review}
          onChange={(value) =>
            run(() => setIntroductionReview(value), '바꾸지 못했어요. 잠시 후 다시 시도해 주세요.')
          }
        />
        <Text className="text-sm leading-5 text-muted">
          최근 30일: 보낸 소개 {sent}건, 열어 본 횟수 {opened}번, 서로 수락 {matched}건
        </Text>
        {error ? <Text className="text-sm text-danger">{error}</Text> : null}
        {result ? <Text className="text-sm text-success">{runText(result)}</Text> : null}
        <View className="flex-row justify-end">
          <ActionButton
            title="오늘의 소개 만들기"
            tone="primary"
            onPress={() =>
              run(async () => {
                setResult(null);
                setResult(await makeIntroductions());
              }, '만들지 못했어요. matchmaker-introduce 함수가 배포되어 있는지 확인해 주세요.')
            }
          />
        </View>
      </Card>

      {drafts.length === 0 ? (
        <Text className="py-10 text-center text-base text-muted">검토를 기다리는 소개가 없어요.</Text>
      ) : (
        drafts.map((draft) => <DraftCard key={draft.id} draft={draft} />)
      )}

      {sent_today.length > 0 ? (
        <>
          <Text className="pt-3 text-base font-semibold text-fg">오늘 보낸 소개</Text>
          {sent_today.map((draft) => (
            <DraftCard key={draft.id} draft={draft} sent />
          ))}
        </>
      ) : null}
    </View>
  );
}
