import type { CharacterCard, StoryBook, WorldCard } from '../types';

export const SAMPLE_CHARACTERS: CharacterCard[] = [
  {
    id: 'char-mongsil',
    name: '아기 구름 몽실이',
    role: '주인공 · 밤하늘 산책가',
    ageOrSpecies: '다섯 살 무렵의 솜사탕 아기 구름',
    personality: ['호기심쟁이', '포근함', '솔직함', '장난기'],
    flaw: '반짝이는 것을 보면 잠들 시간도 잊고 훌쩍 따라가 버린다.',
    desire: '모두가 잠든 뒤 밤하늘에 숨은 비밀 불빛들을 하나씩 만나고 싶다.',
    catchphrase: '“조금만, 딱 별 하나만 더 보고 잘래요!”',
    visualTraitsKo:
      '양 볼이 살구빛으로 발그레한 동글동글 하얀 뭉게구름 아이. 왼쪽 귀 곁에 작은 노란 별 머리핀을 꽂고 있으며, 기분이 좋으면 꼬리 구름이 솜사탕처럼 부풀어 오른다.',
    visualTraitsEn:
      'A round fluffy little white cloud child with soft apricot-blushed cheeks, wearing a tiny golden star hairpin on the left side, big curious dark eyes, and a puffy cotton-candy cloud tail',
    linkedSeries: '하늘 마을 몽실이',
    createdAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 'char-zzir',
    name: '별똥별 찌르',
    role: '조력자 · 밤길 안내자',
    ageOrSpecies: '꼬리가 길쭉한 아기 별똥별',
    personality: ['다정함', '길눈이 밝음', '부지런함', '듬직함'],
    flaw: '너무 신나게 날아가다 보면 반짝이 가루를 흩뿌리며 어지럽히곤 한다.',
    desire: '밤하늘에서 길을 잃은 작은 친구들을 안전하게 집으로 데려다주고 싶다.',
    catchphrase: '“반짝! 내 금빛 꼬리를 꼭 따라와!”',
    visualTraitsKo:
      '따뜻한 레몬빛을 띤 다섯 갈래 아기 별. 목에는 남색 밤하늘 무늬 스카프를 둘렀고, 날아갈 때마다 작은 금빛 별가루가 꼬리처럼 반짝이며 뒤따른다.',
    visualTraitsEn:
      'A gentle small warm-lemon-yellow five-pointed shooting star wearing a tiny indigo night-sky scarf, leaving a soft trail of sparkling golden stardust',
    linkedSeries: '하늘 마을 몽실이',
    createdAt: '2026-01-10T09:05:00.000Z',
  },
  {
    id: 'char-bopul',
    name: '지우개 기사 보풀',
    role: '주인공 · 서랍 왕국의 수호자',
    ageOrSpecies: '손바닥 반만 한 사각 하얀 지우개 요정 기사',
    personality: ['용감함', '정의로움', '허당기', '의리 있음'],
    flaw: '기합을 너무 세게 넣으면 모서리가 닳아 하얀 지우개 가루가 폴폴 떨어진다.',
    desire: '서랍 속 문구 친구들이 지워지거나 잊히지 않도록 지키는 전설의 기사가 되고 싶다.',
    catchphrase: '“걱정 마! 틀린 글자도, 어둠도 내가 쓱싹 지워 줄게!”',
    visualTraitsKo:
      '반듯한 흰색 사각 지우개 몸에 반짝이는 은색 종이클립 투구를 쓰고, 몽당연필 끝과 육각 연필심 모양 방패를 든 꼬마 기사. 허리에는 빨간 고무줄 망토를 묶었다.',
    visualTraitsEn:
      'A brave miniature white rectangular eraser knight wearing a shiny silver paperclip helmet, holding a hexagonal pencil-lead shield and a stubby pencil sword, with a tiny red rubber-band cape',
    createdAt: '2026-01-12T10:00:00.000Z',
  },
  {
    id: 'char-minseo',
    name: '민서',
    role: '주인공 · 꼬마 탐험가',
    ageOrSpecies: '8살 단발머리 인간 소녀',
    personality: ['상상력 풍부', '관찰력이 뛰어남', '따뜻함', '용기 있음'],
    flaw: '한 가지 생각에 빠지면 주변을 잊고 공책에 그림을 그리느라 시간 가는 줄 모른다.',
    desire: '일상의 작은 사물들이 들려주는 비밀 이야기를 놓치지 않고 동화로 남기고 싶다.',
    catchphrase: '“어? 방금 뭔가 속삭인 것 같은데!”',
    visualTraitsKo:
      '귀 밑까지 오는 찰랑한 검은 단발머리에 노란 머리띠를 한 8살 소녀. 겨자색 니트 가디건에 남색 주름치마, 작은 토끼 자수가 놓인 크로스백을 메고 다닌다.',
    visualTraitsEn:
      'An imaginative 8-year-old Korean girl with a neat black bob haircut and a yellow headband, wearing a warm mustard-yellow knit cardigan over a white collar shirt, navy pleated skirt, and a small crossbody bag with rabbit embroidery',
    createdAt: '2026-01-12T10:15:00.000Z',
  },
  {
    id: 'char-bogul',
    name: '노래하는 주전자 보글이',
    role: '조력자 · 부엌의 이야기꾼',
    ageOrSpecies: '할머니 부엌에서 30년을 지낸 동글동글 구리 주전자',
    personality: ['흥이 많음', '정겨움', '수다쟁이', '포근함'],
    flaw: '신나는 콧노래를 부르다 보면 주둥이로 하얀 김을 너무 크게 뿜어 앞이 뿌얘진다.',
    desire: '온 가족이 식탁에 둘러앉아 김이 모락모락 나는 차를 마시며 웃는 모습을 매일 보고 싶다.',
    catchphrase: '“보글보글 찌르르, 오늘 하루도 참 고소했구나!”',
    visualTraitsKo:
      '세월의 윤기가 자르르 흐르는 둥근 구리빛 몸통에 동백꽃 무늬 도자기 뚜껑을 얹은 정겨운 주전자. 주둥이 끝에서 음표 모양의 하얀 수증기가 피어오른다.',
    visualTraitsEn:
      'A chubby warm-copper vintage kettle with a glossy patina and a delicate camellia-patterned ceramic lid, cheerful expressive eyes on its round body, and musical-note steam puffs rising from its spout',
    createdAt: '2026-01-15T14:00:00.000Z',
  },
];

export const SAMPLE_WORLDS: WorldCard[] = [
  {
    id: 'world-cloud-hill',
    name: '솜사탕 밤하늘 언덕',
    seasonOrTime: '별빛이 막 켜지기 시작하는 초저녁에서 깊은 자정 사이',
    visualCue:
      '연보라와 남빛이 물감처럼 번진 하늘 위로, 푹신한 뭉게구름 언덕들이 겹겹이 이어져 있고 은빛 초승달 그네가 매달려 있다.',
    soundCue:
      '바람이 구름 결을 스칠 때마다 “사각사각, 몽실몽실” 솜이불 두드리는 소리가 나고, 멀리서 작은 별들이 풍경처럼 “딸랑” 울린다.',
    scentCue:
      '갓 빤 아기 이불에서 나는 보송보송한 햇볕 냄새와 달콤한 바닐라 솜사탕 향기가 은은하게 감돈다.',
    magicRule:
      '하품을 크게 한 번 할 때마다 발밑 구름이 푹신한 침대로 변하고, 반짝이는 눈을 뜨면 별빛 계단이 눈앞에 펼쳐진다.',
    colorPalette: ['#2D325A', '#7B8CDE', '#F9E7B2', '#F4B6C2', '#FFFDF7'],
    description:
      '잠들기 싫어하는 아기 구름들과 길 잃은 별들이 쉬어 가는 포근한 하늘 마을입니다. 눈을 감으면 꿈으로, 눈을 뜨면 모험으로 이어지는 다정한 밤의 놀이터예요.',
    createdAt: '2026-01-10T09:30:00.000Z',
  },
  {
    id: 'world-drawer-kingdom',
    name: '책상 서랍 속 지우개 왕국',
    seasonOrTime: '아이들이 잠든 뒤, 책상 스탠드 불빛이 꺼진 자정',
    visualCue:
      '네모난 나무 서랍 안쪽에 자와 색연필로 세운 성벽이 있고, 깎아 놓은 연필 밥이 꽃잎처럼 흩뿌려진 바닥 위로 클립 깃발이 펄럭인다.',
    soundCue:
      '자그마한 발걸음마다 “사각사각”, 종이 배를 접는 “바스락바스락”, 낡은 스프링이 튕기는 “띠용!” 소리가 울려 퍼진다.',
    scentCue:
      '갓 깎은 향나무 연필의 상쾌한 나무 내음과 고소한 말랑 지우개 향기, 오래된 일기장의 따뜻한 종이 냄새가 어우러진다.',
    magicRule:
      '주인이 진심을 담아 그려 준 그림은 밤이 되면 살아 움직이며, 흩어진 지우개 가루를 모으면 잃어버린 기억도 다시 되살릴 수 있다.',
    colorPalette: ['#FFF8E7', '#FFD166', '#EF476F', '#26547C', '#8D6E63'],
    description:
      '민서의 나무 책상 두 번째 서랍을 열면 펼쳐지는 비밀 문구 왕국입니다. 닳고 작아진 문구 친구들이 저마다의 쓰임을 뽐내며 살아가는 유쾌한 모험의 무대예요.',
    createdAt: '2026-01-12T10:30:00.000Z',
  },
  {
    id: 'world-grandma-kitchen',
    name: '햇살 드는 할머니 부엌',
    seasonOrTime: '오후 네 시, 창문으로 노란 햇살이 길게 누워 드는 늦가을',
    visualCue:
      '하얀 레이스 커튼 사이로 금빛 먼지가 춤추듯 떠다니고, 낡은 나무 찬장에는 꽃무늬 그릇과 유리병에 담긴 노란 유자청이 줄지어 빛난다.',
    soundCue:
      '난로 위에서 물이 “보글보글” 노래하고, 괘종시계가 “똑딱똑딱” 느긋하게 발맞추며, 밖에서는 참새들이 “짹짹” 인사한다.',
    scentCue:
      '구수하게 볶은 보리차 향기, 달큼한 유자청 냄새, 막 구워 낸 밤빵의 버터 향이 문틈까지 가득 배어 있다.',
    magicRule:
      '누구든 이곳의 작은 나무 의자에 앉아 따뜻한 차 한 모금을 마시면, 꽁꽁 얼어 있던 속상한 마음도 눈 녹듯 스르르 풀린다.',
    colorPalette: ['#FFF1D6', '#F7B267', '#E07A5F', '#84A59D', '#5C4742'],
    description:
      '시간이 조금 천천히 흐르는 할머니의 정겨운 부엌입니다. 세월이 묻은 물건 하나하나가 다정한 목소리로 가족의 기억을 지켜 주는 따뜻한 안식처예요.',
    createdAt: '2026-01-15T14:30:00.000Z',
  },
];

export const SAMPLE_BOOKS: StoryBook[] = [
  {
    id: 'book-sample-1',
    title: '잠들기 싫어하는 아기 구름 몽실이',
    subtitle: '하늘 마을 몽실이 1권 · 포근한 잠자리 그림책',
    authorName: '달빛서재 작가',
    ageGroup: 'toddler',
    artStyle: 'watercolor',
    theme: '잠자리 두려움 극복과 다정한 휴식',
    moral: '잠이 드는 시간은 놀이의 끝이 아니라, 포근한 꿈을 만나는 새로운 여행이에요.',
    seriesName: '하늘 마을 몽실이',
    seriesOrder: 1,
    characterIds: ['char-mongsil', 'char-zzir'],
    worldIds: ['world-cloud-hill'],
    characterBiblePrompt:
      'Main character: Mongsil, a round fluffy white baby cloud with soft apricot-blushed cheeks and a tiny golden star hairpin on the left side. Companion: Zzir, a warm-lemon-yellow little shooting star wearing a tiny indigo night-sky scarf. Setting: Cotton-candy night-sky hill with soft lavender and deep indigo watercolor wash.',
    coverImageUrl: '/illustrations/sample1-cover.png',
    dedication: '오늘 밤도 눈을 반짝이며 잠들기 아쉬워하는 작은 별들에게',
    pages: [
      {
        id: 'sample1-p1',
        pageNumber: 1,
        text: '해님이 쏙 숨었어요.\n밤하늘에 별빛이 하나둘 켜졌어요.\n커다란 엄마 구름이 토닥토닥 불렀어요.\n“몽실아, 이제 코오 잘 시간이야.”',
        sceneDescription:
          '연보라빛 저녁 하늘에 작은 별들이 켜지기 시작하고, 포근한 엄마 구름 옆에서 몽실이가 눈을 동그랗게 뜨고 있다.',
        imagePrompt:
          'Evening twilight lavender watercolor sky with first twinkling stars, a gentle large mother cloud softly tucking in little fluffy cloud Mongsil with a golden star hairpin, who keeps wide curious eyes open, soft transparent watercolor picture book style',
        imageUrl: '/illustrations/sample1-p1.png',
        narrationNote:
          '“토닥토닥”은 천천히 리듬을 실어 손으로 아이 등을 두드리듯, 엄마 목소리는 한 톤 낮고 다정하게 읽어 주세요.',
        illustrationStyle: 'watercolor',
      },
      {
        id: 'sample1-p2',
        pageNumber: 2,
        text: '몽실이는 도리도리, 고개를 흔들었어요.\n“싫어요! 조금만, 딱 별 하나만 더 보고 잘래요!”\n솜사탕 꼬리를 통통 튕기며 둥실 떠올랐어요.',
        sceneDescription:
          '잠옷 대신 노란 별 머리핀을 반짝이며 밤하늘 언덕 위로 통통 날아오르는 몽실이.',
        imagePrompt:
          'Little fluffy cloud Mongsil shaking its head playfully and bouncing upward into the indigo sky, golden star hairpin gleaming, puffing tiny cloud trails behind, warm transparent watercolor illustration',
        imageUrl: '/illustrations/sample1-p2.png',
        narrationNote:
          '“도리도리”와 “통통”을 말할 때 고개와 손짓을 살짝 움직이며 경쾌한 호기심을 살려 보세요.',
        illustrationStyle: 'watercolor',
      },
      {
        id: 'sample1-p3',
        pageNumber: 3,
        text: '슈우웅, 반짝! 그때 금빛 꼬리가 스쳐 갔어요.\n길 안내자 별똥별 찌르였어요.\n“몽실아, 밤바람이 차다. 어서 집으로 가자!”',
        sceneDescription:
          '남색 스카프를 두른 아기 별똥별 찌르가 금빛 별가루를 흩뿌리며 몽실이 앞에 멈춰 선다.',
        imagePrompt:
          'Friendly little lemon-yellow shooting star Zzir wearing a tiny indigo scarf swooping gently beside baby cloud Mongsil, leaving a trail of soft golden stardust in the watercolor night sky',
        imageUrl: '/illustrations/sample1-p3.png',
        narrationNote:
          '“슈우웅, 반짝!”에서 소리를 부드럽게 길게 끌다가 톡 끊어 주면 별똥별이 날아오는 느낌이 살아납니다.',
        illustrationStyle: 'watercolor',
      },
      {
        id: 'sample1-p4',
        pageNumber: 4,
        text: '둘이서 나란히 아래를 내려다보았어요.\n작은 아기 새도 둥지 속에 쏘옥.\n졸린 강아지도 엄마 품에 폭 안겨 새근새근.',
        sceneDescription:
          '구름 사이로 내려다보이는 달빛 아래 마을에서 아기 새와 강아지가 포근하게 잠들어 있다.',
        imagePrompt:
          'Aerial dreamy watercolor view through soft clouds looking down at a peaceful moonlit village, a baby bird sleeping in a cozy nest and a puppy curled beside its mother, gentle warm glowing windows',
        imageUrl: '/illustrations/sample1-p4.png',
        narrationNote:
          '이 페이지부터는 속도를 조금 늦추고 속삭이듯 포근하게 낭독하며 잠자리 분위기를 만들어 주세요.',
        illustrationStyle: 'watercolor',
      },
      {
        id: 'sample1-p5',
        pageNumber: 5,
        text: '어느새 몽실이 눈꺼풀도 스르르, 무거워졌어요.\n“하아암…… 찌르야, 달님도 자러 가나 봐.”\n초승달 그네가 살랑살랑 안아 주었어요.',
        sceneDescription:
          '하품을 크게 하는 몽실이의 발밑 구름이 보송한 침대로 변하고, 찌르가 곁에서 반짝이며 지켜본다.',
        imagePrompt:
          'Sleepy baby cloud Mongsil letting out a tiny yawn, resting on a soft crescent moon cradle while little shooting star Zzir hovers nearby casting a warm golden nightlight glow, dreamy watercolor wash',
        imageUrl: '/illustrations/sample1-p5.png',
        narrationNote:
          '“하아암……”을 진짜 하품하듯 길고 부드럽게 읽으면 아이도 자연스럽게 따라 하품하게 됩니다.',
        illustrationStyle: 'watercolor',
      },
      {
        id: 'sample1-p6',
        pageNumber: 6,
        text: '사르르, 엄마 구름 이불 속으로 쏘옥.\n찌르가 별빛 이불을 살며시 덮어 주었어요.\n몽실이는 솜사탕 꿈나라로 둥실 떠났답니다.',
        sceneDescription:
          '엄마 구름 품에 안겨 새근새근 잠든 몽실이와, 그 위를 조용히 밝히는 찌르와 밤하늘 별들.',
        imagePrompt:
          'Cozy close-up watercolor scene of little cloud Mongsil peacefully sleeping tucked inside the soft mother cloud, golden star hairpin gleaming softly, little shooting star Zzir watching over like a gentle nightlight',
        imageUrl: '/illustrations/sample1-p6.png',
        narrationNote:
          '마지막 문장은 숨을 길게 내쉬듯 아주 나지막이 마무리하고, 책을 덮기 전 아이 볼에 토닥토닥 인사해 주세요.',
        illustrationStyle: 'watercolor',
      },
    ],
    createdAt: '2026-01-20T20:00:00.000Z',
    updatedAt: '2026-01-20T20:00:00.000Z',
    isSample: true,
  },
  {
    id: 'book-sample-2',
    title: '지우개 가루 왕국의 비밀',
    subtitle: '책상 서랍 두 번째 칸에서 시작된 꼬마 기사의 모험',
    authorName: '달빛서재 작가',
    ageGroup: 'elementary',
    artStyle: 'colored-pencil',
    theme: '실수를 두려워하지 않는 용기와 작은 존재들의 우정',
    moral: '틀리고 지워진 흔적도 사라지는 것이 아니라, 더 멋진 이야기를 그리기 위한 밑그림이 됩니다.',
    characterIds: ['char-bopul', 'char-minseo'],
    worldIds: ['world-drawer-kingdom'],
    characterBiblePrompt:
      'Minseo: an 8-year-old Korean girl with a black bob haircut, yellow headband, mustard knit cardigan, and navy skirt (miniaturized to thumb size inside the desk drawer). Bopul: a brave tiny white rectangular eraser knight with a silver paperclip helmet, hexagonal pencil-lead shield, and red rubber-band cape. Setting: Wooden desk drawer kingdom made of rulers, colored pencils, and paper scraps.',
    coverImageUrl: '/illustrations/sample2-cover.png',
    dedication: '공책을 꾹꾹 지우며 오늘도 새로운 꿈을 그리는 어린이들에게',
    pages: [
      {
        id: 'sample2-p1',
        pageNumber: 1,
        text: '밤 열두 시, 책상 스탠드가 꺼지자 두 번째 서랍에서 수상한 소리가 들렸어요.\n“사각사각, 챙그랑!”\n잠옷 차림으로 서랍을 살짝 연 민서는 눈이 동그래졌어요. 손가락 반만 한 흰 지우개 기사가 은색 클립 투구를 고쳐 쓰며 외쳤거든요.\n“거기 누구냐! 서랍 왕국의 무지개 색연필 왕관이 사라졌단 말이다!”',
        sceneDescription:
          '어두운 방 안, 살짝 열린 책상 서랍 속에서 작아진 문구 세계의 지우개 기사 보풀이 민서를 올려다보고 있다.',
        imagePrompt:
          'Delicate colored-pencil storybook illustration of a wooden desk drawer opened slightly at midnight, 8-year-old Minseo in her mustard cardigan peering inside in wonder at tiny white eraser knight Bopul wearing a shiny paperclip helmet and holding a pencil-lead shield among rulers and stationery',
        imageUrl: '/illustrations/sample2-p1.png',
        narrationNote:
          '“사각사각, 챙그랑!”은 속삭이듯 긴장감 있게, 보풀 기사의 대사는 또랑또랑하고 당차게 톤을 바꾸어 읽어 주세요.',
        illustrationStyle: 'colored-pencil',
      },
      {
        id: 'sample2-p2',
        pageNumber: 2,
        text: '눈을 한 번 깜빡이자 민서도 딱 지우개 기사만 한 크기로 작아져 버렸어요.\n“안녕, 난 민서야. 내가 왕관을 찾는 걸 도와줄게!”\n“나는 서랍 왕국의 기사 보풀이다. 좋아, 함께 가자!”\n둘은 줄자로 만든 현수교를 건너 ‘연필 깎기 언덕’으로 향했어요. 바닥에는 뾰족한 연필 밥 꽃잎이 흩날렸어요. 지우개 가루 눈송이는 보풀의 어깨에 폴폴 내려앉았지요.',
        sceneDescription:
          '서랍 속 지우개 크기만 해진 민서와 보풀 기사가 플라스틱 자 다리를 건너 연필 밥이 흩날리는 언덕을 탐험하고 있다.',
        imagePrompt:
          'Colored-pencil sketch illustration of miniature Minseo walking side by side with tiny eraser knight Bopul across a bridge made of a wooden ruler inside the desk drawer, colorful curled pencil shavings scattered like autumn leaves around them',
        imageUrl: '/illustrations/sample2-p2.png',
        narrationNote:
          '장면이 바뀌며 펼쳐지는 모험의 설렘을 담아, 단어 하나하나를 또렷하고 생동감 있게 발음해 주세요.',
        illustrationStyle: 'colored-pencil',
      },
      {
        id: 'sample2-p3',
        pageNumber: 3,
        text: '구겨진 연습장 미로 끝에서 둘은 시커먼 그림자와 마주쳤어요.\n민서가 부끄러워서 꾹꾹 지워 버린 ‘틀린 문제 낙서’들이었어요. 낙서들이 뭉쳐 거대한 먹물 괴물이 되어 있었지요!\n“내가 자꾸 틀려서 미안해…….” 민서가 움츠러들자 보풀이 연필심 방패를 들었어요.\n“실수는 부끄러운 게 아니야! 지우고 다시 쓰면 그게 바로 모험의 지도라고!”\n그 말에 민서는 주머니 속 몽당연필을 꼭 쥐었어요. 그러고는 괴물 몸에 적힌 틀린 문제를 하나씩 다시 풀어 또박또박 고쳐 썼어요.\n한 문제를 고칠 때마다 시커먼 선이 스르르 옅어졌어요. 마지막 답을 쓰자 괴물이 사라지고, 무지개 색연필 왕관이 눈부시게 나타났어요.',
        sceneDescription:
          '구겨진 연습장 미로 속에서 민서가 몽당연필로 먹물 괴물 몸에 적힌 틀린 문제를 다시 풀어 고쳐 쓰고, 보풀 기사가 방패를 들고 곁을 지킨다.',
        imagePrompt:
          'Dramatic colored-pencil illustration inside a crumpled notebook paper maze, miniature Minseo bravely rewriting the wrong answers written on a swirling dark scribble monster with a stubby pencil, while tiny eraser knight Bopul stands guard beside her with his pencil-lead shield, the monster fading away to reveal a gleaming rainbow colored-pencil crown',
        imageUrl: '/illustrations/sample2-p3.png',
        narrationNote:
          '클라이맥스 장면입니다! 보풀의 대사는 힘 있고 씩씩하게, 민서가 답을 고쳐 쓰는 대목은 한 문장씩 또박또박 힘을 실어 읽어 통쾌함을 살려 주세요.',
        illustrationStyle: 'colored-pencil',
      },
      {
        id: 'sample2-p4',
        pageNumber: 4,
        text: '보풀이 은색 투구를 벗고 민서에게 꾸벅 인사했어요.\n“네가 직접 다시 풀어서 이긴 거야. 오늘의 진짜 기사는 너였어!”\n흩날리던 하얀 지우개 가루들이 은하수처럼 반짝이며 서랍 왕국을 밝혔지요.\n다음 날 아침, 민서는 서랍 속 보풀에게 작게 속삭이며 새 공책을 펼쳤어요.\n“고마워, 보풀 기사! 오늘은 틀려도 괜찮아. 다시 풀면 되니까!”',
        sceneDescription:
          '아침 햇살이 비치는 책상 앞, 새 공책을 펼친 민서가 서랍 속의 작은 보풀 기사를 보며 환하게 웃고 있다.',
        imagePrompt:
          'Warm morning sunlight streaming onto a wooden desk, Minseo smiling affectionately down at the open drawer where tiny slightly-worn eraser knight Bopul stands proudly beside a sparkling trail of white eraser dust and a new open sketchbook, expressive colored-pencil illustration',
        imageUrl: '/illustrations/sample2-p4.png',
        narrationNote:
          '갈등이 풀린 뒤의 따뜻한 여운이 전해지도록, 마지막 민서의 혼잣말은 미소를 머금은 밝은 목소리로 마무리해 주세요.',
        illustrationStyle: 'colored-pencil',
      },
    ],
    createdAt: '2026-01-24T15:00:00.000Z',
    updatedAt: '2026-01-24T15:00:00.000Z',
    isSample: true,
  },
  {
    id: 'book-sample-3',
    title: '할머니의 노래하는 주전자',
    subtitle: '찬바람 부는 오후, 부엌에서 피어오른 따뜻한 차 한 잔의 기억',
    authorName: '달빛서재 작가',
    ageGroup: 'kindergarten',
    artStyle: 'pastel',
    theme: '가족의 온기와 기다림의 다정함',
    moral: '바쁜 하루 끝에 우리를 기다려 주는 따뜻한 말 한마디와 차 한 잔이 마음을 안아 줍니다.',
    characterIds: ['char-bogul', 'char-minseo'],
    worldIds: ['world-grandma-kitchen'],
    characterBiblePrompt:
      'Bogul: a chubby warm-copper kettle with a camellia-patterned ceramic lid, cheerful expressive eyes, and musical-note steam puffs. Minseo: an 8-year-old girl with a black bob haircut and mustard cardigan, looking younger and cozy at grandma’s table. Setting: Warm late-autumn grandma’s kitchen bathed in golden afternoon sunlight with oil and chalk pastel texture.',
    coverImageUrl: '/illustrations/sample3-cover.png',
    dedication: '언제나 따뜻한 물 끓이며 우리를 기다려 주시는 할머니, 할아버지께',
    pages: [
      {
        id: 'sample3-p1',
        pageNumber: 1,
        text: '바람이 볼을 톡톡 스치는 늦가을 오후예요.\n할머니 부엌에는 봄날처럼 노란 햇살이 가득해요.\n작은 난로 위에는 구리 주전자 ‘보글이’가 앉아 있지요.\n민서가 현관문을 열기도 전이었어요.\n보글이가 귀를 쫑긋 세우고 꽃무늬 뚜껑을 달그락거렸어요.\n“어, 우리 꼬마 손님 발소리다! 어서 따뜻한 노래를 준비해야지!”',
        sceneDescription:
          '노란 햇살이 길게 들어오는 할머니의 나무 부엌, 난로 위의 동글동글 구리 주전자 보글이가 반가운 눈빛으로 문 쪽을 바라본다.',
        imagePrompt:
          'Cozy pastel illustration of a sunlit grandmother’s wooden kitchen in late autumn, golden light streaming through lace curtains, a round warm-copper kettle Bogul with a camellia-patterned lid and gentle eyes perched cheerfully on a warm stove',
        imageUrl: '/illustrations/sample3-p1.png',
        narrationNote:
          '부엌의 포근한 공기를 느끼며 느긋하게 시작하세요. 보글이의 말은 흥겹고 정겨운 할머니 친구 같은 말투가 잘 어울려요.',
        illustrationStyle: 'pastel',
      },
      {
        id: 'sample3-p2',
        pageNumber: 2,
        text: '감기 기운에 코가 빨개진 민서가 시무룩하게 앉았어요.\n그때 난로 위에서 정겨운 노랫소리가 피어올랐어요.\n“보글보글 찌르르, 솔솔솔~\n유자 향기 피어나네, 보글보글 찌르르!”\n보글이 주둥이에서 몽실몽실 하얀 음표 김이 날아왔어요.\n음표 김이 민서의 차가운 볼을 간질였지요.\n할머니가 유자청을 듬뿍 떠서 따끈한 물에 저어 주셨어요.',
        sceneDescription:
          '식탁에 앉은 민서 곁에서 할머니가 유자차를 타 주시고, 주전자 보글이가 음표 모양 수증기를 뿜으며 노래하고 있다.',
        imagePrompt:
          'Soft chalk and oil pastel illustration of grandma stirring golden yuja tea in a ceramic mug for rosy-cheeked Minseo at a rustic wooden kitchen table, while chubby copper kettle Bogul sings and puffs musical-note steam clouds into the warm air',
        imageUrl: '/illustrations/sample3-p2.png',
        narrationNote:
          '“보글보글 찌르르~” 부분은 아이와 함께 작은 리듬을 타며 노래 부르듯 읽어 주세요.',
        illustrationStyle: 'pastel',
      },
      {
        id: 'sample3-p3',
        pageNumber: 3,
        text: '호호 불어 한 모금 마셨어요.\n달콤한 유자 향기가 뱃속까지 퍼졌어요.\n꽁꽁 언 마음도 사르르 녹았지요.\n“할머니, 보글이가 부르는 노래가 차 속에 들어갔나 봐요! 배가 간질간질 따뜻해요.”\n할머니와 민서가 마주 보며 까르르 웃었어요.\n보글이도 배시시 웃으며 조용히 속삭였지요.\n“보글보글 찌르르, 오늘도 다정한 하루가 익어 가는구나.”',
        sceneDescription:
          '따뜻한 찻잔을 두 손으로 감싼 민서와 다정하게 웃는 할머니, 그 곁에서 만족스럽게 김을 내뿜는 보글이의 모습.',
        imagePrompt:
          'Heartwarming pastel picture book ending scene of Minseo cupping a steaming yellow mug with both hands, smiling brightly beside her gentle grandmother, copper kettle Bogul glowing warmly in the golden sunset kitchen light',
        imageUrl: '/illustrations/sample3-p3.png',
        narrationNote:
          '아이와 따뜻한 차 한 잔을 나눠 마시는 기분으로, 마지막 대사는 입가에 미소를 남기며 포근하게 끝맺어 주세요.',
        illustrationStyle: 'pastel',
      },
    ],
    createdAt: '2026-01-28T16:30:00.000Z',
    updatedAt: '2026-01-28T16:30:00.000Z',
    isSample: true,
  },
];
