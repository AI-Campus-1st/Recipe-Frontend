/** Final consonant of the last Hangul syllable: `null` when the word does not end in Hangul, 0 when it has none. */
function finalOf(word: string): number | null {
  const trimmed = word.trim();
  const code = trimmed.charCodeAt(trimmed.length - 1) - 0xac00;
  return code < 0 || code > 11171 ? null : code % 28;
}

/** 을 / 를 by the final sound; the "(을)를" style fallback when the word does not end in Hangul (e.g. "BLT"). */
export const withEulReul = (word: string): string => {
  const final = finalOf(word);
  return final === null ? `${word}을(를)` : `${word}${final === 0 ? "를" : "을"}`;
};

/** 이 / 가 */
export const withIGa = (word: string): string => {
  const final = finalOf(word);
  return final === null ? `${word}이(가)` : `${word}${final === 0 ? "가" : "이"}`;
};

/** 로 / 으로: no final sound or ㄹ takes 로. */
export const withRo = (word: string): string => {
  const final = finalOf(word);
  return final === null ? `${word}(으)로` : `${word}${final === 0 || final === 8 ? "로" : "으로"}`;
};
