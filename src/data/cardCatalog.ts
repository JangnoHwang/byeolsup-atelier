import type { CharacterCard, WorldCard } from '../types';
import { CATALOG_CHARACTERS } from './catalogCharacters';
import { CATALOG_WORLDS } from './catalogWorlds';

export { CATALOG_CHARACTERS, CATALOG_WORLDS };

export const CARDS_PER_PAGE = 5;

export function isCatalogId(id: string): boolean {
  return id.startsWith('cat-char-') || id.startsWith('cat-world-');
}

/** 내 카드 + (아직 내 카드집에 없는) 기본 도감 카드. 같은 id 면 내 카드가 이긴다 */
export function withCatalogCharacters(mine: CharacterCard[]): CharacterCard[] {
  const ids = new Set(mine.map((c) => c.id));
  return [...mine, ...CATALOG_CHARACTERS.filter((c) => !ids.has(c.id))];
}

export function withCatalogWorlds(mine: WorldCard[]): WorldCard[] {
  const ids = new Set(mine.map((w) => w.id));
  return [...mine, ...CATALOG_WORLDS.filter((w) => !ids.has(w.id))];
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, '');
}

/** 띄어쓰기로 나눈 낱말이 모두 들어 있으면 찾은 것으로 본다 */
function matches(haystack: string, query: string): boolean {
  const words = query.trim().split(/\s+/).filter(Boolean).map(normalize);
  if (words.length === 0) return true;
  const hay = normalize(haystack);
  return words.every((w) => hay.includes(w));
}

export function searchCharacters(list: CharacterCard[], query: string): CharacterCard[] {
  if (!query.trim()) return list;
  return list.filter((c) =>
    matches(
      [c.name, c.role, c.ageOrSpecies, c.personality.join(' '), c.flaw, c.desire, c.catchphrase, c.visualTraitsKo, (c.tags ?? []).join(' ')].join(' '),
      query
    )
  );
}

export function searchWorlds(list: WorldCard[], query: string): WorldCard[] {
  if (!query.trim()) return list;
  return list.filter((w) =>
    matches(
      [w.name, w.seasonOrTime, w.description, w.visualCue, w.soundCue, w.scentCue, w.magicRule, (w.tags ?? []).join(' ')].join(' '),
      query
    )
  );
}

/** 자주 쓰는 검색어 (단추) */
export const CHARACTER_QUICK_TAGS = ['동물', '사물', '아이', '어른', '상상', '옛이야기', '가족', '학교', '용기', '친구'];
export const WORLD_QUICK_TAGS = ['일상', '상상', '시장', '학교', '바다', '겨울', '밤', '할머니', '전통', '소원'];
