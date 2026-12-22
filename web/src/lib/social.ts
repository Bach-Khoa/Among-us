import type { Card, Lang } from './types';

type Who = Pick<Card, 'age' | 'gender' | 'name'>;
export const lastName = (name: string) => name.trim().split(/\s+/).pop() ?? name;

/** Gợi ý xưng hô tiếng Việt theo tuổi và giới tính. */
export function pronouns(me: Pick<Card, 'age' | 'gender'> & { xh: 'auto' | 'minh' }, other: Who): { you: string; me: string } {
  if (me.xh === 'minh') return { you: 'bạn', me: 'mình' };
  const gap = other.age - me.age;
  if (Math.abs(gap) <= 2) return { you: 'cậu', me: 'tớ' };
  if (gap > 0) return { you: other.gender === 'm' ? 'anh' : other.gender === 'f' ? 'chị' : 'bạn', me: other.gender === 'x' ? 'mình' : 'em' };
  return me.gender === 'x' ? { you: 'bạn', me: 'mình' } : { you: 'em', me: me.gender === 'm' ? 'anh' : 'chị' };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const fill = (t: string, p: { you: string; me: string }) =>
  t.replaceAll('{you}', p.you).replaceAll('{You}', cap(p.you)).replaceAll('{me}', p.me).replaceAll('{Me}', cap(p.me));

/** Điểm vui theo cung hoàng đạo: cùng nguyên tố cao nhất, rồi tới nguyên tố bổ trợ. Không dùng để ghép đôi. */
export function zodiacFun(a: number, b: number): number {
  const gap = Math.min((a - b + 12) % 12, (b - a + 12) % 12);
  return [84, 66, 80, 64, 92, 68, 78][gap];
}

type Lines = Record<Lang, string>;
const BY_TAG: Record<Card['tags'][number], Lines> = {
  film: { vi: '{You} hay chụp film ở góc nào của Hà Nội nhất?', en: 'Where in Hanoi do you shoot film most?', zh: '你最常在河内哪里拍胶片？', ja: 'ハノイでよくフィルムを撮る場所は？', ko: '하노이에서 필름 사진 제일 자주 찍는 곳은 어디예요?' },
  book: { vi: 'Quán cà phê sách nào {you} ngồi được cả buổi, chỉ {me} với!', en: 'Which book café could you sit in all afternoon?', zh: '哪家书店咖啡你能坐一下午？', ja: '半日いられるブックカフェはどこ？', ko: '반나절 앉아 있을 수 있는 북카페는 어디예요?' },
  badminton: { vi: '{You} đánh cầu lông ở sân nào vậy? {Me} đang tìm chỗ chơi.', en: 'Where do you play badminton? I’m looking for a court.', zh: '你在哪儿打羽毛球？我正想找场地。', ja: 'バドミントンはどこでやってる？コートを探してて。', ko: '배드민턴 어디서 쳐요? 저도 코트 찾고 있어요.' },
  indie: { vi: 'Bài indie Việt nào {you} hay bật nhất lúc đi đường?', en: 'Which Vietnamese indie song do you play on the road?', zh: '路上你最常听哪首越南独立音乐？', ja: '移動中によく聴くベトナムインディーは？', ko: '이동할 때 제일 자주 듣는 베트남 인디 곡은요?' },
  game: { vi: 'Dạo này {you} chơi game gì, có rủ người mới theo được không?', en: 'What are you playing lately? Newcomer friendly?', zh: '你最近在玩什么游戏？带新手吗？', ja: '最近どんなゲームしてる？初心者でも大丈夫？', ko: '요즘 무슨 게임 해요? 초보도 끼워 줘요?' },
  basketball: { vi: '{You} chơi bóng rổ ở vị trí nào?', en: 'What position do you play in basketball?', zh: '你打篮球是什么位置？', ja: 'バスケのポジションは？', ko: '농구할 때 포지션이 뭐예요?' },
  pho: { vi: 'Nếu dẫn {me} đi ăn vặt một vòng, {you} chọn quán nào đầu tiên?', en: 'If we did a street food tour, where would you start?', zh: '带我逛小吃的话，第一站去哪儿？', ja: '屋台めぐりをするなら最初の店は？', ko: '길거리 음식 투어를 하면 첫 집은 어디예요?' },
  lang: { vi: '{You} đang học tiếng gì, câu nào {you} thích nhất?', en: 'Which language are you learning? Got a favourite phrase?', zh: '你在学什么语言？最喜欢哪句话？', ja: '何語を勉強してる？好きなフレーズは？', ko: '무슨 언어 배워요? 제일 좋아하는 표현은요?' },
  paint: { vi: 'Bức màu nước gần nhất {you} vẽ gì thế?', en: 'What was your latest watercolour?', zh: '你最近画的水彩是什么？', ja: '最近描いた水彩画は？', ko: '최근에 그린 수채화는 뭐예요?' },
  run: { vi: '{You} hay chạy ở hồ nào, sáng hay tối?', en: 'Which lake do you run around, mornings or evenings?', zh: '你在哪个湖边跑步？早上还是晚上？', ja: 'どの湖の周りを走ってる？朝派、夜派？', ko: '어느 호수에서 달려요? 아침이에요, 저녁이에요?' },
  cook: { vi: 'Món nào {you} nấu mà ai ăn cũng khen?', en: 'What dish of yours does everyone love?', zh: '你做的哪道菜人人都夸？', ja: 'みんなにほめられる得意料理は？', ko: '다들 칭찬하는 요리가 뭐예요?' },
  chess: { vi: '{You} khai cuộc kiểu gì, công hay thủ?', en: 'How do you open in chess, attack or defend?', zh: '你下棋开局喜欢进攻还是防守？', ja: 'チェスは攻め派？守り派？', ko: '체스 둘 때 공격형이에요, 수비형이에요?' },
  karaoke: { vi: 'Đi karaoke {you} chọn bài nào đầu tiên?', en: 'What’s your first song at karaoke?', zh: '去 KTV 你第一首唱什么？', ja: 'カラオケの1曲目は？', ko: '노래방 첫 곡은 뭐예요?' },
  tea: { vi: 'Trà chanh vỉa hè chỗ nào {you} thấy đáng ngồi nhất?', en: 'Best spot for lemon tea on the pavement?', zh: '哪里的街边柠檬茶最值得坐？', ja: '路上のレモンティー、いちばんの場所は？', ko: '길거리 레몬티 제일 좋은 자리는 어디예요?' },
  pets: { vi: 'Nhà {you} có nuôi bé nào không, kể {me} nghe với!', en: 'Do you have a pet? Tell me about them!', zh: '你养宠物吗？跟我说说！', ja: 'ペットはいる？話を聞かせて！', ko: '반려동물 있어요? 얘기해 줘요!' },
  movie: { vi: 'Phim gần nhất làm {you} nghĩ mãi là phim nào?', en: 'Which recent film stayed on your mind?', zh: '最近哪部电影让你念念不忘？', ja: '最近ずっと頭に残ってる映画は？', ko: '최근에 계속 생각나는 영화는요?' },
  podcast: { vi: 'Podcast nào {you} đang nghe nhiều nhất?', en: 'Which podcast are you into lately?', zh: '你最近最常听哪个播客？', ja: '最近よく聴いてるポッドキャストは？', ko: '요즘 제일 많이 듣는 팟캐스트는요?' },
  kdrama: { vi: '{You} thích bộ K-drama nào nhất?', en: 'Which K-drama is your favourite?', zh: '你最喜欢哪部韩剧？', ja: '一番好きな韓国ドラマは？', ko: '제일 좋아하는 K드라마는 뭐예요?' },
};
const BY_STYLE: Record<Exclude<Card['style'], ''>, Lines> = {
  cheer: { vi: 'Nếu cuối tuần này đi khám phá một chỗ mới, {you} chọn đâu?', en: 'If you explored somewhere new this weekend, where to?', zh: '这周末去个新地方的话，你选哪里？', ja: '今週末、新しい場所へ行くならどこ？', ko: '이번 주말 새로운 곳에 간다면 어디로 갈래요?' },
  deep: { vi: 'Dạo này có điều gì {you} hay nghĩ tới không?', en: 'What’s been on your mind lately?', zh: '最近有什么事你常常在想？', ja: '最近よく考えていることは？', ko: '요즘 자주 생각하는 게 있어요?' },
  warm: { vi: 'Hôm nay của {you} thế nào, có gì vui không?', en: 'How was your day? Anything nice happen?', zh: '你今天过得怎么样？有开心的事吗？', ja: '今日はどんな一日だった？', ko: '오늘 하루 어땠어요? 좋은 일 있었어요?' },
  calm: { vi: 'Một ngày bình thường của {you} thường bắt đầu thế nào?', en: 'How does a normal day start for you?', zh: '你平常的一天是怎么开始的？', ja: '普段の一日はどう始まる？', ko: '평소 하루는 어떻게 시작해요?' },
  open: { vi: 'Kể {me} nghe chuyện buồn cười nhất tuần này của {you} đi!', en: 'Tell me the funniest thing from your week!', zh: '说说你这周最好笑的事吧！', ja: '今週いちばん笑った話を教えて！', ko: '이번 주 제일 웃긴 일 얘기해 줘요!' },
};
const ANY: Lines[] = [
  { vi: 'Cuối tuần này {you} định làm gì vui không?', en: 'Any fun plans this weekend?', zh: '这周末有什么好玩的计划吗？', ja: '今週末は何か楽しい予定ある？', ko: '이번 주말에 재밌는 계획 있어요?' },
  { vi: 'Kể {me} nghe một quán ăn {you} muốn giới thiệu đi', en: 'Tell me about a place to eat you’d recommend', zh: '给我推荐一家你喜欢的店吧', ja: 'おすすめのお店を教えて', ko: '추천하고 싶은 맛집 알려줘요' },
  { vi: 'Dạo này có gì làm {you} vui không?', en: 'What’s been making you happy lately?', zh: '最近有什么开心的事吗？', ja: '最近うれしかったことは？', ko: '요즘 기분 좋은 일 있었어요?' },
];

/** Hỏi tiếp từ điều người kia tự viết trong hồ sơ. */
const BY_WORDS: Lines = {
  vi: '{You} viết “{a}”, kể thêm cho {me} nghe với!', en: 'You wrote “{a}”. Tell me more!', zh: '你写了“{a}”，多跟我说说吧！', ja: '「{a}」って書いてたね。もっと聞かせて！', ko: '“{a}”라고 쓰셨네요. 더 얘기해 줘요!',
};
/** Cắt gọn ở ranh giới từ để câu trích vừa ô nhắn. */
const quote = (s: string, max = 60) => {
  const all = s.replace(/\s+/g, ' ').trim(), c = [...all];
  if (c.length <= max) return all.replace(/[.,;…]+$/, '');
  const cut = c.slice(0, max).join(''), sp = cut.lastIndexOf(' ');
  return (sp > max / 2 ? cut.slice(0, sp) : cut).replace(/[\s.,;…]+$/, '') + '…';
};

const STUCK: Lines[] = [
  ...ANY,
  { vi: 'Mình chơi “Chọn một trong hai” đi, xem {you} với {me} giống nhau mấy câu?', en: 'Let’s play “This or that” and see how many we match on?', zh: '我们玩“二选一”吧，看看有几题一样？', ja: '「どっち派？」で何問一致するかやってみない？', ko: '‘둘 중 하나’ 해볼래요? 몇 개나 같은지 봐요.' },
  { vi: 'Bài hát nào hợp với tâm trạng của {you} hôm nay?', en: 'What song fits your mood today?', zh: '哪首歌符合你今天的心情？', ja: '今日の気分に合う曲は？', ko: '오늘 기분에 어울리는 노래는요?' },
];
const MEET: Lines[] = [
  { vi: '{You} có muốn cà phê cuối tuần này không? Chỗ đông vui, về lúc nào cũng được.', en: 'Fancy a coffee this weekend? Somewhere busy, leave whenever you like.', zh: '这周末想喝杯咖啡吗？找个热闹的地方，随时可以走。', ja: '今週末コーヒーでもどう？人の多い場所で、いつ帰っても大丈夫。', ko: '이번 주말 커피 어때요? 사람 많은 곳에서, 언제든 가도 돼요.' },
  { vi: 'Đi dạo phố đi bộ Hồ Gươm một vòng không {you}?', en: 'Want to take a walk around Hoàn Kiếm Lake?', zh: '要不要去还剑湖步行街走走？', ja: 'ホアンキエム湖の歩行者天国を散歩しない？', ko: '호안끼엠 호수 보행자 거리 산책할래요?' },
  { vi: 'Nếu {you} chưa sẵn sàng gặp thì cứ nhắn thêm nhé, {me} không vội.', en: 'If you’re not ready to meet yet, we can keep chatting. No rush.', zh: '如果还没准备好见面，我们就继续聊，不着急。', ja: 'まだ会うのは早ければ、このまま話そう。急がないよ。', ko: '아직 만날 준비가 안 됐으면 계속 얘기해요. 급하지 않아요.' },
];
export type BupTopic = 'open' | 'stuck' | 'meet';

/** Búp gợi ý câu soạn sẵn; không dùng AI và không đọc tin nhắn. */
export function bupLines(topic: BupTopic, me: Pick<Card, 'age' | 'gender' | 'tags'> & { xh: 'auto' | 'minh' }, other: Card, lang: Lang): string[] {
  if (topic === 'open') return openers(me, other, lang, 5);
  const p = pronouns(me, other);
  return (topic === 'stuck' ? STUCK : MEET).map((l) => (lang === 'vi' ? fill(l.vi, p) : l[lang]));
}

/** Câu mở lời: sở thích chung, rồi điều người kia tự viết, rồi sở thích khác, tính cách, câu chung. */
export function openers(me: Pick<Card, 'age' | 'gender' | 'tags'> & { xh: 'auto' | 'minh' }, other: Card, lang: Lang, n = 3): string[] {
  const both = other.tags.filter((t) => me.tags.includes(t)), rest = other.tags.filter((t) => !me.tags.includes(t));
  const words = quote(other.a1) || quote(other.a2), tag = (t: Card['tags'][number]) => BY_TAG[t];
  const lines = [...both.slice(0, 1).map(tag), ...(words ? [BY_WORDS] : []), ...[...both.slice(1), ...rest].slice(0, both.length ? 1 : 2).map(tag),
    ...(other.style ? [BY_STYLE[other.style]] : []), ...ANY].slice(0, n);
  const p = pronouns(me, other);
  // Điền lời trích sau cùng, để chữ người dùng viết không bị hiểu là chỗ điền.
  return lines.map((l) => (lang === 'vi' ? fill(l.vi, p) : l[lang]).replace('{a}', () => words));
}
