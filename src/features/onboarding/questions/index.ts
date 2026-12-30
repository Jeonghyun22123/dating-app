import type { ComponentType } from 'react';

import type { JourneyFrame } from '@/components/ui/screen';

import { BirthQuestion } from './birth-question';
import { GenderQuestion } from './gender-question';
import { HobbiesQuestion } from './hobbies-question';
import { MbtiQuestion } from './mbti-question';
import { NicknameQuestion } from './nickname-question';
import { PrefGenderQuestion } from './pref-gender-question';
import { PurposeQuestion } from './purpose-question';

export type QuestionProps = { userId: string; step: number; journey: JourneyFrame };

/** 내 소개에서 한 화면에 하나씩 묻는 질문 (이 순서대로) */
export const QUESTIONS = [
  { id: 'gender', Component: GenderQuestion },
  { id: 'birth', Component: BirthQuestion },
  { id: 'nickname', Component: NicknameQuestion },
  { id: 'purpose', Component: PurposeQuestion },
  { id: 'hobbies', Component: HobbiesQuestion },
  { id: 'mbti', Component: MbtiQuestion },
  { id: 'prefGender', Component: PrefGenderQuestion },
] as const satisfies readonly { id: string; Component: ComponentType<QuestionProps> }[];

export type QuestionId = (typeof QUESTIONS)[number]['id'];
