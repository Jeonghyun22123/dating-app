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
  type IntroductionBasis,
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

/** 한 회원의 소개 화면에 나오는 글 그대로. 순서와 제목도 app/(app)/introduction.tsx 와 맞춥니다. */
function MemberView({
  draft,
  me,
  other,
}: {
  draft: IntroductionDraft;
  me: IntroductionPerson;
  other: IntroductionPerson;
}) {
  const points = draft.points?.[me.id] ?? [];
  const parts = [
    { title: '잘 맞는 이유', lines: draft.reasons },
    ...(points.length
      ? [{ title: `내가 쓴 글 중 ${other.nickname}님이 찾던 점`, lines: [points.join(', ')] }]
      : []),
    { title: '다른 점', lines: [draft.difference] },
    { title: '첫 대화는 이렇게 시작해 보세요', lines: [draft.question] },
  ];
  return (
    <View testID="introduction-member-view" className="gap-2 rounded-xl bg-field p-3">
      <Text className="text-sm font-semibold text-brand-600">{me.nickname}님에게 보이는 화면</Text>
      <Text className="text-base font-semibold text-fg">{other.nickname}님을 소개할게요</Text>
      {parts.map((part) => (
        <View key={part.title} className="gap-0.5">
          <Text className="text-xs text-muted">{part.title}</Text>
          {part.lines.map((line) => (
            <Text key={line} className="text-sm leading-5 text-fg">
              {line}
            </Text>
          ))}
        </View>
      ))}
      <Text className="text-xs text-muted">이 아래에 {other.nickname}님의 프로필이 나와요.</Text>
    </View>
  );
}

function howText({ how, total = 0, rank }: IntroductionBasis) {
  if (how === 'only') return '소개할 수 있는 사람이 이 한 명뿐이었어요.';
  if (how === 'ai') return `후보 ${total}명 중에서 AI가 골랐어요. 조건 순서로는 ${rank}번째였어요.`;
  if (how === 'order') return `후보 ${total}명 중에서 AI 없이 조건 순서 ${rank}번째를 골랐어요.`;
  return null;
}

/** 왜 이 두 사람인지. 매칭을 개선할 때 보는 관리자 전용 칸입니다. */
function BasisBox({ basis, people }: { basis: IntroductionBasis; people: IntroductionPerson[] }) {
  const lines = [
    howText(basis),
    basis.distance_km ? `거리: 약 ${basis.distance_km}km` : null,
    `겹치는 취미: ${basis.shared?.length ? basis.shared.join(', ') : '없음'}`,
    basis.similarity !== undefined ? `성향이 비슷한 정도: ${basis.similarity} (1에 가까울수록 비슷)` : null,
    ...people.flatMap((person, i) => {
      const other = people[1 - i];
      const got = basis.got?.[other?.id ?? ''];
      const wishes = basis.wishes?.[person.id];
      return [
        got && other
          ? `${person.nickname}님이 찾던 조건과 ${other.nickname}님: ${
              got.length
                ? `${got.map((g) => `${g.label} ${g.points > 0 ? '+' : ''}${g.points}`).join(', ')} (합계 ${got.reduce((sum, g) => sum + g.points, 0)}점)`
                : '맞춰 볼 조건이 없었어요'
            }`
          : null,
        wishes?.length ? `${person.nickname}님이 바라는 점: ${wishes.join(', ')}` : null,
      ];
    }),
    basis.why ? `AI가 고른 까닭: ${basis.why}` : null,
    basis.others?.length
      ? `고르지 않은 후보: ${basis.others.map((o) => `${o.nickname}(${o.fit}점)`).join(', ')}`
      : null,
    basis.got
      ? null
      : '비공개 글은 고를 때 썼더라도 여기에는 기록이 없어요. AI 사용 안내 5판을 적용하기 전에 만들었거나, 나중에 회원이 글을 지우거나 AI 사용을 껐어요.',
  ].filter((line): line is string => !!line);
  return (
    <View testID="introduction-basis" className="gap-2 rounded-xl border border-line p-3">
      <Text className="text-sm font-semibold text-fg">관리자에게만 보이는 매칭 이유</Text>
      {lines.map((line) => (
        <Text key={line} className="text-sm leading-5 text-fg">
          {line}
        </Text>
      ))}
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
          label={draft.source === 'ai' ? 'AI가 쓴 글' : '기본 문구'}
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
      {draft.people.map((person, i) => {
        const other = draft.people[1 - i];
        return other ? <MemberView key={person.id} draft={draft} me={person} other={other} /> : null;
      })}
      {draft.basis ? (
        <BasisBox basis={draft.basis} people={draft.people} />
      ) : (
        <Text className="text-sm leading-5 text-muted">매칭 이유 기록이 없는 소개예요.</Text>
      )}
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

/** 관리자 > 소개: 자동 소개를 켜고 끄고, 최근에 나간 소개와 그 이유를 봅니다. 직접 만들어 검토할 수도 있습니다. */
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
  const { review, auto, last_run, drafts, sent_recent = [], sent, opened, matched } = query.data;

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

      {sent_recent.length > 0 ? (
        <>
          <Text className="pt-3 text-base font-semibold text-fg">최근 7일 동안 보낸 소개</Text>
          {sent_recent.map((draft) => (
            <DraftCard key={draft.id} draft={draft} sent />
          ))}
        </>
      ) : null}
    </View>
  );
}
