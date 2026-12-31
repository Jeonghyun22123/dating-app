import { View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';

/**
 * AI 사용 안내. 보내는 정보나 업체가 바뀌면 이 글과 app_settings 의 matchmaker.notice_version 을 함께 올려
 * 다시 동의를 받으세요.
 */
const ITEMS = [
  {
    title: '무엇을 보내나요?',
    body: '만남 목적과 취미, 질문에 쓴 답변, 저장한 자기소개를 보내요. 비공개로 둔 답변은 보내지 않아요.',
  },
  {
    title: '보내지 않는 것',
    body: '닉네임, 생년월일, 동네, 이메일, 사진, 채팅은 보내지 않아요.',
  },
  {
    title: '어디에, 왜 보내나요?',
    body: '소개 글을 쓰려고 Anthropic(미국)에, 성향이 비슷한 사람을 먼저 보여주려고 OpenAI(미국)에 보내요.',
  },
  {
    title: '언제든 그만둘 수 있어요',
    body: '설정의 AI 사용에서 끄면 돼요. 끄면 저장하지 않은 AI 초안과 성향 분석값을 바로 지워요. 두 업체는 안전 점검 등을 위해 받은 내용을 일정 기간 보관할 수 있어요.',
  },
];

export function AiNotice() {
  return (
    <Card className="gap-5 p-5">
      {ITEMS.map((item) => (
        <View key={item.title} className="gap-1">
          <Text className="text-base font-semibold text-fg">{item.title}</Text>
          <Text className="text-base leading-6 text-muted">{item.body}</Text>
        </View>
      ))}
    </Card>
  );
}
