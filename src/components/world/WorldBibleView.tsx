import { useMemo, useState } from 'react';
import {
  Edit3,
  Globe2,
  ImagePlus,
  Plus,
  Sparkles,
  Trash2,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import {
  CHARACTER_QUICK_TAGS,
  isCatalogId,
  searchCharacters,
  searchWorlds,
  withCatalogCharacters,
  withCatalogWorlds,
  WORLD_QUICK_TAGS,
} from '../../data/cardCatalog';
import { generateIllustration } from '../../services/aiService';
import { CardSearchBar, Pager, usePaged } from '../common/CardSearchPager';
import type {
  AuthorSettings,
  CharacterCard,
  StudioSeedDraft,
  WorldCard,
} from '../../types';

interface WorldBibleViewProps {
  characters: CharacterCard[];
  worlds: WorldCard[];
  settings: AuthorSettings;
  onSaveCharacter: (char: CharacterCard) => Promise<void>;
  onDeleteCharacter: (id: string) => Promise<void>;
  onSaveWorld: (world: WorldCard) => Promise<void>;
  onDeleteWorld: (id: string) => Promise<void>;
  onStartStudioWithSeed: (seed: StudioSeedDraft) => void;
  onNotify: (message: string) => void;
}

const EMPTY_CHAR = (): CharacterCard => ({
  id: `char-${Date.now()}`,
  name: '',
  role: '주인공',
  ageOrSpecies: '',
  personality: [],
  flaw: '',
  desire: '',
  catchphrase: '',
  visualTraitsKo: '',
  visualTraitsEn: '',
  linkedSeries: '',
  createdAt: new Date().toISOString(),
});

const EMPTY_WORLD = (): WorldCard => ({
  id: `world-${Date.now()}`,
  name: '',
  seasonOrTime: '',
  visualCue: '',
  soundCue: '',
  scentCue: '',
  magicRule: '',
  colorPalette: ['#FAF6EE', '#D97757', '#6E8B74', '#E5B85B'],
  description: '',
  createdAt: new Date().toISOString(),
});

export function WorldBibleView({
  characters,
  worlds,
  settings,
  onSaveCharacter,
  onDeleteCharacter,
  onSaveWorld,
  onDeleteWorld,
  onStartStudioWithSeed,
  onNotify,
}: WorldBibleViewProps) {
  const [activeTab, setActiveTab] = useState<'characters' | 'worlds'>('characters');
  // 검색 · 5개씩 넘기기 (내 카드 + 기본 도감)
  const [charQuery, setCharQuery] = useState('');
  const [worldQuery, setWorldQuery] = useState('');
  const [source, setSource] = useState<'all' | 'mine' | 'catalog'>('all');
  const myCharIds = useMemo(() => new Set(characters.map((c) => c.id)), [characters]);
  const myWorldIds = useMemo(() => new Set(worlds.map((w) => w.id)), [worlds]);
  const allChars = useMemo(() => withCatalogCharacters(characters), [characters]);
  const allWorlds = useMemo(() => withCatalogWorlds(worlds), [worlds]);
  const shownChars = useMemo(
    () =>
      searchCharacters(
        allChars.filter((c) =>
          source === 'all' ? true : source === 'mine' ? myCharIds.has(c.id) : !myCharIds.has(c.id)
        ),
        charQuery
      ),
    [allChars, charQuery, myCharIds, source]
  );
  const shownWorlds = useMemo(
    () =>
      searchWorlds(
        allWorlds.filter((w) =>
          source === 'all' ? true : source === 'mine' ? myWorldIds.has(w.id) : !myWorldIds.has(w.id)
        ),
        worldQuery
      ),
    [allWorlds, worldQuery, myWorldIds, source]
  );
  const charPage = usePaged(shownChars, `${charQuery}|${source}`);
  const worldPage = usePaged(shownWorlds, `${worldQuery}|${source}`);
  const [editingChar, setEditingChar] = useState<CharacterCard | null>(null);
  const [personalityInput, setPersonalityInput] = useState('');
  const [editingWorld, setEditingWorld] = useState<WorldCard | null>(null);
  const [paletteInput, setPaletteInput] = useState('');
  const [generatingPortrait, setGeneratingPortrait] = useState(false);

  const openCharModal = (char?: CharacterCard) => {
    const target = char ? { ...char } : EMPTY_CHAR();
    setEditingChar(target);
    setPersonalityInput(target.personality.join(', '));
  };

  const openWorldModal = (world?: WorldCard) => {
    const target = world ? { ...world } : EMPTY_WORLD();
    setEditingWorld(target);
    setPaletteInput(target.colorPalette.join(', '));
  };

  const handleGeneratePortrait = async () => {
    if (!editingChar) return;
    if (!editingChar.name.trim() && !editingChar.visualTraitsKo.trim()) {
      onNotify('먼저 캐릭터 이름과 외형 특징을 적어 주세요.');
      return;
    }
    setGeneratingPortrait(true);
    try {
      const prompt =
        editingChar.visualTraitsEn.trim() ||
        `Cute children storybook character portrait of ${editingChar.name}, ${editingChar.ageOrSpecies}, warm gentle expression`;
      const url = await generateIllustration({
        scenePrompt: `${prompt}, centered character sheet portrait on soft cream background`,
        characterBible: editingChar.visualTraitsEn || editingChar.name,
        style: settings.defaultArtStyle,
        settings,
      });
      setEditingChar((prev) => (prev ? { ...prev, portraitUrl: url } : null));
      onNotify('캐릭터 초상화를 그렸어요!');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : '초상화 생성에 실패했어요.'
      );
    } finally {
      setGeneratingPortrait(false);
    }
  };

  const handleUploadPortrait = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingChar) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditingChar((prev) =>
          prev ? { ...prev, portraitUrl: reader.result as string } : null
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const submitChar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingChar || !editingChar.name.trim()) {
      onNotify('캐릭터 이름을 꼭 입력해 주세요.');
      return;
    }
    const parsedPersonality = personalityInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    await onSaveCharacter({
      ...editingChar,
      personality: parsedPersonality,
      visualTraitsEn:
        editingChar.visualTraitsEn.trim() ||
        `Charming storybook character named ${editingChar.name}, ${editingChar.ageOrSpecies}`,
    });
    setEditingChar(null);
    onNotify(`'${editingChar.name}' 캐릭터 카드를 저장했어요!`);
  };

  const submitWorld = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWorld || !editingWorld.name.trim()) {
      onNotify('세계관 이름을 꼭 입력해 주세요.');
      return;
    }
    const colors = paletteInput
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^#[0-9a-fA-F]{3,8}$/.test(s));

    await onSaveWorld({
      ...editingWorld,
      colorPalette:
        colors.length > 0 ? colors : ['#FAF6EE', '#D97757', '#6E8B74', '#E5B85B'],
    });
    setEditingWorld(null);
    onNotify(`'${editingWorld.name}' 세계관 카드를 저장했어요!`);
  };

  return (
    <div className="space-y-6">
      {/* 상단 헤더 */}
      <div className="atelier-card rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-[#9A6F18] uppercase tracking-wider">
            캐릭터·세계관 카드집
          </span>
          <h2 className="text-2xl font-bold font-serif-book text-[#2F2822] mt-1">
            시리즈로 이어지는 살아 숨 쉬는 나의 동화 우주
          </h2>
          <p className="text-sm text-[#6B5E52] mt-1">
            주인공의 외형 키워드를 저장해 두면 여러 동화책에서 같은 모습으로 등장시킬 수 있어요.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-[#FAF6EE] border border-[#E8DFD1] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('characters')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                activeTab === 'characters'
                  ? 'bg-[#D97757] text-white'
                  : 'text-[#6B5E52]'
              }`}
            >
              캐릭터 ({allChars.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('worlds')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                activeTab === 'worlds'
                  ? 'bg-[#6E8B74] text-white'
                  : 'text-[#6B5E52]'
              }`}
            >
              세계관 ({allWorlds.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              activeTab === 'characters' ? openCharModal() : openWorldModal()
            }
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2F2822] hover:bg-[#463C34] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>
              {activeTab === 'characters' ? '새 캐릭터 만들기' : '새 세계관 만들기'}
            </span>
          </button>
        </div>
      </div>

      {/* 캐릭터 카드 목록 */}
      <div className="atelier-card rounded-3xl p-4 space-y-3">
        {activeTab === 'characters' ? (
          <CardSearchBar
            value={charQuery}
            onChange={setCharQuery}
            placeholder="캐릭터 찾기 (예: 고양이, 겁쟁이, 할머니)"
            quickTags={CHARACTER_QUICK_TAGS}
          />
        ) : (
          <CardSearchBar
            value={worldQuery}
            onChange={setWorldQuery}
            placeholder="세계관 찾기 (예: 바다, 겨울, 시장)"
            quickTags={WORLD_QUICK_TAGS}
            accent="#6E8B74"
          />
        )}
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: '전체' },
              { id: 'mine', label: '내가 만든·고친 카드' },
              { id: 'catalog', label: '기본 도감' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setSource(f.id)}
              className={`min-h-9 px-3 rounded-xl text-xs font-semibold cursor-pointer ${
                source === f.id ? 'bg-[#2F2822] text-white' : 'bg-[#FAF6EE] border border-[#E8DFD1] text-[#6B5E52]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <Pager
          page={activeTab === 'characters' ? charPage.page : worldPage.page}
          pageCount={activeTab === 'characters' ? charPage.pageCount : worldPage.pageCount}
          total={activeTab === 'characters' ? charPage.total : worldPage.total}
          onPage={activeTab === 'characters' ? charPage.setPage : worldPage.setPage}
          unit={activeTab === 'characters' ? '명' : '곳'}
        />
      </div>

      {(activeTab === 'characters' ? charPage.total : worldPage.total) === 0 && (
        <p className="atelier-card rounded-3xl p-8 text-center text-sm text-[#6B5E52]">
          찾는 카드가 없어요. 다른 낱말로 찾아보거나, 「새 {activeTab === 'characters' ? '캐릭터' : '세계관'} 만들기」로 직접 만들어 보세요.
        </p>
      )}

      {activeTab === 'characters' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {charPage.pageItems.map((char) => (
            <article
              key={char.id}
              className="atelier-card rounded-3xl p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-start gap-3.5">
                  <div className="w-16 h-16 rounded-2xl bg-[#FAF6EE] border border-[#E8DFD1] overflow-hidden shrink-0 flex items-center justify-center">
                    {char.portraitUrl ? (
                      <img
                        src={char.portraitUrl}
                        alt={char.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Users className="w-6 h-6 text-[#D97757]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] font-semibold text-[#D97757]">
                      {char.role}
                    </span>
                    {!myCharIds.has(char.id) && (
                      <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#FCF4DF] text-[#8A6719]">
                        기본 도감
                      </span>
                    )}
                    <h3 className="font-serif-book font-bold text-lg text-[#2F2822] truncate">
                      {char.name}
                    </h3>
                    <p className="text-xs text-[#6B5E52] truncate">
                      {char.ageOrSpecies}
                    </p>
                  </div>
                </div>

                {char.personality.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {char.personality.map((trait) => (
                      <span
                        key={trait}
                        className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#FAF6EE] border border-[#E8DFD1] text-[#6B5E52]"
                      >
                        #{trait}
                      </span>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5 text-xs text-[#2F2822] bg-[#FAF6EE]/70 rounded-2xl p-3.5 border border-[#EFE7DA]">
                  {char.flaw && (
                    <p>
                      <strong className="text-[#B35638]">귀여운 결핍:</strong>{' '}
                      {char.flaw}
                    </p>
                  )}
                  {char.desire && (
                    <p>
                      <strong className="text-[#44634A]">간절한 소원:</strong>{' '}
                      {char.desire}
                    </p>
                  )}
                  {char.catchphrase && (
                    <p className="font-serif-book italic text-[#6B5E52] pt-1">
                      {char.catchphrase}
                    </p>
                  )}
                </div>

                {char.visualTraitsKo && (
                  <p className="text-xs text-[#6B5E52] leading-relaxed">
                    <strong className="text-[#2F2822]">삽화 외형:</strong>{' '}
                    {char.visualTraitsKo}
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-[#EFE7DA] flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onStartStudioWithSeed({
                      characterIds: [char.id],
                      topic: `${char.name}의 새로운 모험`,
                    })
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#D97757] hover:bg-[#C66546] text-white text-xs font-semibold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>이 캐릭터로 동화 쓰기</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCharModal(char)}
                  className="p-2 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F3ECE0] text-[#2F2822] cursor-pointer"
                  aria-label="캐릭터 수정"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                {myCharIds.has(char.id) && (
                <button
                  type="button"
                  onClick={async () => {
                    const msg = isCatalogId(char.id)
                      ? `'${char.name}' 카드를 고치기 전 기본 도감 모습으로 되돌릴까요?`
                      : `'${char.name}' 캐릭터 카드를 삭제할까요?`;
                    if (window.confirm(msg)) {
                      await onDeleteCharacter(char.id);
                      onNotify(isCatalogId(char.id) ? '기본 도감 모습으로 되돌렸어요.' : '캐릭터 카드를 삭제했어요.');
                    }
                  }}
                  className="p-2 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F9EAE4] text-[#B35638] cursor-pointer"
                  aria-label="캐릭터 삭제"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        /* 세계관 카드 목록 */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {worldPage.pageItems.map((world) => (
            <article
              key={world.id}
              className="atelier-card rounded-3xl p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold text-[#44634A] flex items-center gap-1">
                      <Globe2 className="w-3.5 h-3.5" />
                      {world.seasonOrTime || '상상의 공간'}
                      {!myWorldIds.has(world.id) && (
                        <span className="ml-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#FCF4DF] text-[#8A6719]">
                          기본 도감
                        </span>
                      )}
                    </span>
                    <h3 className="font-serif-book font-bold text-lg text-[#2F2822] mt-0.5">
                      {world.name}
                    </h3>
                  </div>
                  <div className="flex gap-1">
                    {world.colorPalette.slice(0, 4).map((hex, i) => (
                      <span
                        key={`${world.id}-c-${i}`}
                        className="w-4 h-4 rounded-full border border-[#E8DFD1]"
                        style={{ backgroundColor: hex }}
                        title={hex}
                      />
                    ))}
                  </div>
                </div>

                <p className="text-xs text-[#6B5E52] leading-relaxed">
                  {world.description}
                </p>

                <div className="space-y-1.5 text-xs text-[#2F2822] bg-[#FAF6EE]/70 rounded-2xl p-3.5 border border-[#EFE7DA]">
                  {world.visualCue && (
                    <p>
                      <strong>눈에 보이는 풍경:</strong> {world.visualCue}
                    </p>
                  )}
                  {world.soundCue && (
                    <p>
                      <strong>귀에 들리는 소리:</strong> {world.soundCue}
                    </p>
                  )}
                  {world.scentCue && (
                    <p>
                      <strong>코끝의 향기:</strong> {world.scentCue}
                    </p>
                  )}
                  {world.magicRule && (
                    <p className="text-[#675785] pt-1">
                      <strong>이곳만의 마법 규칙:</strong> {world.magicRule}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-[#EFE7DA] flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onStartStudioWithSeed({
                      worldIds: [world.id],
                      topic: `${world.name}에서 벌어지는 작은 기적`,
                    })
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#6E8B74] hover:bg-[#5B7660] text-white text-xs font-semibold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>이 세계에서 동화 쓰기</span>
                </button>
                <button
                  type="button"
                  onClick={() => openWorldModal(world)}
                  className="p-2 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F3ECE0] text-[#2F2822] cursor-pointer"
                  aria-label="세계관 수정"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                {myWorldIds.has(world.id) && (
                <button
                  type="button"
                  onClick={async () => {
                    const msg = isCatalogId(world.id)
                      ? `'${world.name}' 카드를 고치기 전 기본 도감 모습으로 되돌릴까요?`
                      : `'${world.name}' 세계관 카드를 삭제할까요?`;
                    if (window.confirm(msg)) {
                      await onDeleteWorld(world.id);
                      onNotify(isCatalogId(world.id) ? '기본 도감 모습으로 되돌렸어요.' : '세계관 카드를 삭제했어요.');
                    }
                  }}
                  className="p-2 rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] hover:bg-[#F9EAE4] text-[#B35638] cursor-pointer"
                  aria-label="세계관 삭제"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* 아래쪽 쪽 넘기기 (휴대폰에서 다시 위로 안 올라가도 되게) */}
      <div className="atelier-card rounded-2xl px-4 py-2">
        <Pager
          page={activeTab === 'characters' ? charPage.page : worldPage.page}
          pageCount={activeTab === 'characters' ? charPage.pageCount : worldPage.pageCount}
          total={activeTab === 'characters' ? charPage.total : worldPage.total}
          onPage={(p) => {
            (activeTab === 'characters' ? charPage.setPage : worldPage.setPage)(p);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          unit={activeTab === 'characters' ? '명' : '곳'}
        />
      </div>

      {/* 캐릭터 생성/수정 모달 */}
      {editingChar && (
        <div className="fixed inset-0 z-50 bg-[#2F2822]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={submitChar}
            className="w-full max-w-xl bg-[#FFFDF9] border border-[#E8DFD1] rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92dvh] flex flex-col"
          >
            <div className="px-6 py-4 bg-[#FAF6EE] border-b border-[#EFE7DA] flex items-center justify-between">
              <h3 className="font-serif-book font-bold text-lg text-[#2F2822]">
                캐릭터 카드 만들기 / 다듬기
              </h3>
              <button
                type="button"
                onClick={() => setEditingChar(null)}
                className="p-1.5 rounded-lg text-[#6B5E52] hover:bg-[#F3ECE0] cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-sm">
              {/* 초상화 미리보기 & 생성 */}
              <div className="flex items-center gap-4 bg-[#FAF6EE] border border-[#E8DFD1] rounded-2xl p-3.5">
                <div className="w-20 h-20 rounded-2xl bg-[#FFFDF9] border border-[#E8DFD1] overflow-hidden shrink-0 flex items-center justify-center">
                  {editingChar.portraitUrl ? (
                    <img
                      src={editingChar.portraitUrl}
                      alt="초상화"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Users className="w-7 h-7 text-[#D97757]" />
                  )}
                </div>
                <div className="space-y-2">
                  <p className="text-xs text-[#6B5E52]">
                    캐릭터의 얼굴을 먼저 그려두면 시리즈 동화에 큰 도움이 돼요.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleGeneratePortrait}
                      disabled={generatingPortrait}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#D97757] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>{generatingPortrait ? '그리는 중...' : '초상화 그리기'}</span>
                    </button>
                    <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] text-xs font-medium text-[#2F2822] cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>사진 올리기</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadPortrait}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-xs text-[#6B5E52]">이름 *</span>
                  <input
                    required
                    value={editingChar.name}
                    onChange={(e) =>
                      setEditingChar({ ...editingChar, name: e.target.value })
                    }
                    placeholder="예: 꼬마 도토리 토리"
                    className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-[#6B5E52]">역할</span>
                  <input
                    value={editingChar.role}
                    onChange={(e) =>
                      setEditingChar({ ...editingChar, role: e.target.value })
                    }
                    placeholder="예: 주인공 · 숲속 우체부"
                    className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-xs text-[#6B5E52]">나이/종족</span>
                  <input
                    value={editingChar.ageOrSpecies}
                    onChange={(e) =>
                      setEditingChar({
                        ...editingChar,
                        ageOrSpecies: e.target.value,
                      })
                    }
                    placeholder="예: 여섯 살 다람쥐"
                    className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-[#6B5E52]">성격 (쉼표로 구분)</span>
                  <input
                    value={personalityInput}
                    onChange={(e) => setPersonalityInput(e.target.value)}
                    placeholder="예: 호기심, 다정함, 덜렁거림"
                    className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs text-[#6B5E52]">귀여운 결핍 (약점)</span>
                <input
                  value={editingChar.flaw}
                  onChange={(e) =>
                    setEditingChar({ ...editingChar, flaw: e.target.value })
                  }
                  placeholder="예: 너무 부끄럼이 많아서 말을 꺼내기 전에 볼이 먼저 빨개져요."
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-[#6B5E52]">간절한 소원</span>
                <input
                  value={editingChar.desire}
                  onChange={(e) =>
                    setEditingChar({ ...editingChar, desire: e.target.value })
                  }
                  placeholder="예: 숲속 모든 친구에게 따뜻한 편지를 한 통씩 전해 주고 싶어요."
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-[#6B5E52]">자주 쓰는 말버릇</span>
                <input
                  value={editingChar.catchphrase}
                  onChange={(e) =>
                    setEditingChar({ ...editingChar, catchphrase: e.target.value })
                  }
                  placeholder="예: “오늘도 좋은 소식이 왔을 거야!”"
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-[#6B5E52]">
                  외형 묘사 (한국어)
                </span>
                <textarea
                  rows={2}
                  value={editingChar.visualTraitsKo}
                  onChange={(e) =>
                    setEditingChar({
                      ...editingChar,
                      visualTraitsKo: e.target.value,
                    })
                  }
                  placeholder="예: 빨간 뜨개 모자와 작은 가죽 우체부 가방을 멘 갈색 아기 다람쥐"
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-[#6B5E52]">
                  그림용 영어 설명 (비워 두면 자동으로 채워져요)
                </span>
                <input
                  value={editingChar.visualTraitsEn}
                  onChange={(e) =>
                    setEditingChar({
                      ...editingChar,
                      visualTraitsEn: e.target.value,
                    })
                  }
                  placeholder="예: tiny brown squirrel wearing a red knitted acorn hat and leather satchel"
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2"
                />
              </label>
            </div>

            <div className="px-6 py-4 border-t border-[#EFE7DA] bg-[#FAF6EE] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingChar(null)}
                className="px-4 py-2 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] text-xs font-semibold text-[#6B5E52] cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#D97757] text-white text-xs font-semibold cursor-pointer"
              >
                캐릭터 저장하기
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 세계관 생성/수정 모달 */}
      {editingWorld && (
        <div className="fixed inset-0 z-50 bg-[#2F2822]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={submitWorld}
            className="w-full max-w-xl bg-[#FFFDF9] border border-[#E8DFD1] rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92dvh] flex flex-col"
          >
            <div className="px-6 py-4 bg-[#FAF6EE] border-b border-[#EFE7DA] flex items-center justify-between">
              <h3 className="font-serif-book font-bold text-lg text-[#2F2822]">
                세계관 카드 만들기 / 다듬기
              </h3>
              <button
                type="button"
                onClick={() => setEditingWorld(null)}
                className="p-1.5 rounded-lg text-[#6B5E52] hover:bg-[#F3ECE0] cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-xs text-[#6B5E52]">세계관 이름 *</span>
                  <input
                    required
                    value={editingWorld.name}
                    onChange={(e) =>
                      setEditingWorld({ ...editingWorld, name: e.target.value })
                    }
                    placeholder="예: 별사탕 제과점 골목"
                    className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-[#6B5E52]">계절 / 시간대</span>
                  <input
                    value={editingWorld.seasonOrTime}
                    onChange={(e) =>
                      setEditingWorld({
                        ...editingWorld,
                        seasonOrTime: e.target.value,
                      })
                    }
                    placeholder="예: 노을 지는 초가을 오후"
                    className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs text-[#6B5E52]">공간 소개</span>
                <textarea
                  rows={2}
                  value={editingWorld.description}
                  onChange={(e) =>
                    setEditingWorld({
                      ...editingWorld,
                      description: e.target.value,
                    })
                  }
                  placeholder="이 세계의 분위기를 자유롭게 적어 주세요."
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-[#6B5E52]">시각 단서 (무엇이 보이나요?)</span>
                <input
                  value={editingWorld.visualCue}
                  onChange={(e) =>
                    setEditingWorld({ ...editingWorld, visualCue: e.target.value })
                  }
                  placeholder="예: 유리병마다 반짝이는 주황빛 별사탕이 가득해요"
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-xs text-[#6B5E52]">청각 단서 (소리)</span>
                  <input
                    value={editingWorld.soundCue}
                    onChange={(e) =>
                      setEditingWorld({
                        ...editingWorld,
                        soundCue: e.target.value,
                      })
                    }
                    placeholder="예: 오븐 타이머의 딸랑 소리"
                    className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-[#6B5E52]">후각 단서 (향기)</span>
                  <input
                    value={editingWorld.scentCue}
                    onChange={(e) =>
                      setEditingWorld({
                        ...editingWorld,
                        scentCue: e.target.value,
                      })
                    }
                    placeholder="예: 고소한 버터와 시나몬 향기"
                    className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs text-[#6B5E52]">이 세계만의 마법 규칙</span>
                <input
                  value={editingWorld.magicRule}
                  onChange={(e) =>
                    setEditingWorld({
                      ...editingWorld,
                      magicRule: e.target.value,
                    })
                  }
                  placeholder="예: 진심을 담아 구운 빵을 먹으면 잃어버린 웃음이 되살아난다."
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-[#6B5E52]">대표 색 (예: #F4B6C2, 쉼표로 구분 — 비워 둬도 돼요)</span>
                <input
                  value={paletteInput}
                  onChange={(e) => setPaletteInput(e.target.value)}
                  className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6EE] px-3 py-2"
                />
              </label>
            </div>

            <div className="px-6 py-4 border-t border-[#EFE7DA] bg-[#FAF6EE] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingWorld(null)}
                className="px-4 py-2 rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] text-xs font-semibold text-[#6B5E52] cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#6E8B74] text-white text-xs font-semibold cursor-pointer"
              >
                세계관 저장하기
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
