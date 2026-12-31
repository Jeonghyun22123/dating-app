/** 띄어쓰기와 문장부호를 뺀 두 글자 묶음. 조사와 어미가 조금 달라도 겹치는 정도를 셀 수 있습니다 */
function pairs(text: string) {
  // 어느 문장에나 붙는 끝말은 비교에서 뺍니다. 남겨 두면 다른 이야기도 비슷하다고 나옵니다.
  const plain = text
    .replace(/[^\p{L}\p{N}]/gu, '')
    .replace(/(는편이에요|편이에요|좋아해요|좋아요|있어요|해요|에요|어요|아요)$/, '');
  return Array.from({ length: Math.max(plain.length - 1, 0) }, (_, i) => plain.slice(i, i + 2));
}

/** 앞 문장의 내용이 새 문장에 거의 다 들어 있는지 */
function covers(next: string, old: string) {
  const oldPairs = pairs(old);
  if (oldPairs.length < 3) return false;
  const nextPairs = new Set(pairs(next));
  return oldPairs.filter((pair) => nextPairs.has(pair)).length / oldPairs.length >= 0.7;
}

/**
 * 소개에서 새 문장과 내용이 겹치는 문장 하나를 찾아 앞·겹친 문장·뒤로 나눕니다. 겹치는 문장이 없으면 null.
 * 앱 안에서만 비교하므로 소개 글을 AI 에 보내지 않습니다.
 */
export function findOverlap(bio: string, sentence: string) {
  if (!sentence || bio.includes(sentence)) return null;
  for (const match of bio.matchAll(/[^.!?~…\n]+[.!?~…]*/g)) {
    const old = match[0].trim();
    if (!old || !covers(sentence, old)) continue;
    const start = match.index + match[0].indexOf(old);
    return { before: bio.slice(0, start), old, after: bio.slice(start + old.length) };
  }
  return null;
}
