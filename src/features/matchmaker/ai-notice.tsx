import { View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';

/**
 * AI 사용 안내. 보내는 정보나 업체가 바뀌면 이 글과 app_settings 의 matchmaker.notice_version 을 함께 올려
 * 다시 동의를 받으세요. 글자는 13 보다 작게 줄이지 마세요 (동의 내용은 읽을 수 있어야 합니다).
 */
const ITEMS = [
  {
    title: '1. 이용 목적',
    lines: [
      '소개 글 작성: 질문에 쓴 답변으로 소개 글 초안이나 소개에 더할 문장을 만들어요.',
      '성향 분석: 프로필 내용을 숫자로 바꿔, 성향이 비슷한 회원을 먼저 보여주는 데 써요.',
    ],
  },
  {
    title: '2. 보내는 정보',
    lines: [
      '소개 글 작성: 만남 목적, 취미, 질문에 고르거나 직접 쓴 답변 중 공개를 켠 답변',
      '성향 분석: 만남 목적, 취미, 저장한 자기소개',
      '비공개 답변은 보내지 않아요. "안 맞는 것" 질문의 답변은 처음부터 비공개예요.',
    ],
  },
  {
    title: '3. 보내지 않는 정보',
    lines: [
      '닉네임, 생년월일, 성별, 동네, 위치, 이메일, 사진, 셀카, 채팅 내용, 회원 번호는 보내지 않아요.',
      '직접 쓴 글은 적은 그대로 전달될 수 있으니 이름, 연락처, 건강, 종교 같은 내용은 쓰지 마세요.',
    ],
  },
  {
    title: '4. 정보를 받는 곳',
    lines: [
      '소개 글 작성: Anthropic, PBC (미국)',
      '성향 분석: OpenAI (미국)',
      '해외에 있는 업체라서 정보가 국외로 전달돼요.',
    ],
  },
  {
    title: '5. 보내는 때와 방법',
    lines: [
      '소개 글 작성: 가입 질문을 마쳤을 때, 오늘의 질문이나 내 주선자의 답변을 저장했을 때, 다시 쓰기를 눌렀을 때 (하루 최대 5번)',
      '성향 분석: 동의한 때, 프로필을 저장한 때, 앱을 열었는데 분석값이 없을 때',
      '반할지도 서버가 암호화된 통신으로 보내요.',
    ],
  },
  {
    title: '6. 보관 기간',
    lines: [
      '반할지도: 답변은 내 주선자에서 지우거나 탈퇴할 때까지 보관해요. 소개 글 초안은 소개를 저장하거나 AI 사용을 끄면 지우고, 성향 분석값은 AI 사용을 끄거나 탈퇴하면 지워요.',
      '받는 업체: 안전 점검 등을 위해 각 업체의 정책에 따라 일정 기간 보관할 수 있어요.',
      'Anthropic은 기업용 약관에서 전달받은 내용을 AI 학습에 쓰지 않는다고 정하고 있어요.',
    ],
  },
  {
    title: '7. AI가 쓴 글',
    lines: [
      '사실과 다르거나 어색할 수 있어요. 내용을 확인하고 고친 뒤 저장해 주세요. 저장하기 전에는 다른 회원에게 보이지 않아요.',
    ],
  },
  {
    title: '8. 거부와 철회',
    lines: [
      '선택 동의라서 거부해도 가입하고 이용할 수 있어요. 대신 소개 글은 직접 쓰고, 성향 분석은 추천에 반영되지 않아요.',
      '설정 > AI 사용에서 언제든 끌 수 있어요. 이미 저장한 자기소개는 그대로 남아요.',
    ],
  },
];

export function AiNotice() {
  return (
    <Card className="gap-3.5 p-4">
      <Text className="text-sm font-semibold text-fg">AI 사용을 위한 개인정보 처리 안내 (선택)</Text>
      {ITEMS.map((item) => (
        <View key={item.title} className="gap-1">
          <Text className="text-[13px] font-semibold leading-5 text-fg">{item.title}</Text>
          {item.lines.map((line) => (
            <View key={line} className="flex-row gap-1.5">
              <Text className="text-[13px] leading-5 text-muted">•</Text>
              <Text className="flex-1 text-[13px] leading-5 text-muted">{line}</Text>
            </View>
          ))}
        </View>
      ))}
    </Card>
  );
}
