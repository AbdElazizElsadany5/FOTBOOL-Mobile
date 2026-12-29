/**
 * بيانات تجريبية (Mock) لكل الشاشات.
 * كل الأرقام والأسماء والأخبار هنا عينات للتصميم فقط، وهتتبدل ببيانات الـ API في مرحلة الربط بالـ Backend.
 */

// ───────────── الفرق ─────────────
export type Team = {
  id: string;
  name: string;
  short: string;
  city: string;
  stadium: string;
  capacity: string;
  founded: number;
  coach: string;
  color: string;
  league: string;
  formation: string;
};

export const teams: Team[] = [
  { id: "ahly", name: "الأهلي", short: "AHL", city: "القاهرة", stadium: "ستاد القاهرة الدولي", capacity: "75,000", founded: 1907, coach: "المدرب الأول", color: "#D93A3A", league: "الدوري المصري", formation: "4-3-3" },
  { id: "zamalek", name: "الزمالك", short: "ZAM", city: "الجيزة", stadium: "ستاد القاهرة الدولي", capacity: "75,000", founded: 1911, coach: "المدرب الأول", color: "#E8E8E8", league: "الدوري المصري", formation: "4-2-3-1" },
  { id: "pyramids", name: "بيراميدز", short: "PYR", city: "القاهرة", stadium: "ستاد 30 يونيو", capacity: "30,000", founded: 2008, coach: "المدرب الأول", color: "#4FB3E8", league: "الدوري المصري", formation: "4-3-3" },
  { id: "ismaily", name: "الإسماعيلي", short: "ISM", city: "الإسماعيلية", stadium: "ستاد الإسماعيلية", capacity: "18,000", founded: 1924, coach: "المدرب الأول", color: "#F2C230", league: "الدوري المصري", formation: "4-4-2" },
  { id: "real", name: "ريال مدريد", short: "RMA", city: "مدريد", stadium: "سانتياجو برنابيو", capacity: "83,000", founded: 1902, coach: "المدرب الأول", color: "#F5F5F0", league: "الليجا", formation: "4-3-3" },
  { id: "barca", name: "برشلونة", short: "BAR", city: "برشلونة", stadium: "كامب نو", capacity: "99,000", founded: 1899, coach: "المدرب الأول", color: "#A62B5E", league: "الليجا", formation: "4-3-3" },
  { id: "atletico", name: "أتلتيكو مدريد", short: "ATM", city: "مدريد", stadium: "متروبوليتانو", capacity: "70,000", founded: 1903, coach: "المدرب الأول", color: "#C8372D", league: "الليجا", formation: "4-4-2" },
  { id: "city", name: "مانشستر سيتي", short: "MCI", city: "مانشستر", stadium: "الاتحاد", capacity: "53,000", founded: 1880, coach: "المدرب الأول", color: "#6CABDD", league: "البريميرليج", formation: "4-3-3" },
  { id: "liverpool", name: "ليفربول", short: "LIV", city: "ليفربول", stadium: "أنفيلد", capacity: "61,000", founded: 1892, coach: "المدرب الأول", color: "#D1232A", league: "البريميرليج", formation: "4-3-3" },
  { id: "arsenal", name: "أرسنال", short: "ARS", city: "لندن", stadium: "الإمارات", capacity: "60,000", founded: 1886, coach: "المدرب الأول", color: "#E04242", league: "البريميرليج", formation: "4-3-3" },
  { id: "psg", name: "باريس سان جيرمان", short: "PSG", city: "باريس", stadium: "حديقة الأمراء", capacity: "47,000", founded: 1970, coach: "المدرب الأول", color: "#2A4A8D", league: "الدوري الفرنسي", formation: "4-3-3" },
  { id: "bayern", name: "بايرن ميونخ", short: "BAY", city: "ميونخ", stadium: "أليانز أرينا", capacity: "75,000", founded: 1900, coach: "المدرب الأول", color: "#D4202F", league: "البوندسليجا", formation: "4-2-3-1" },
];

export const getTeam = (id: string) => teams.find((t) => t.id === id) ?? teams[0];

/** تشكيلة أساسية (11 اسم) لكل فريق. أسماء عينة للتصميم. */
const startingXI: Record<string, string[]> = {
  ahly: ["الشناوي", "ياسر إبراهيم", "رامي ربيعة", "علي معلول", "محمد هاني", "إمام عاشور", "مروان عطية", "أفشة", "تريزيجيه", "وسام أبو علي", "ليس ريكاردو"],
  zamalek: ["المثلوثي", "حمزة المثلوثي", "محمود الونش", "أحمد فتوح", "محمد حمدي", "عبد الله السعيد", "أحمد سيد", "ناصر ماهر", "بن شرقي", "مصطفى شلبي", "شيكو بانزا"],
  real: ["كورتوا", "كارفخال", "ميليتاو", "روديجر", "ميندي", "فالفيردي", "تشواميني", "بيلينجهام", "رودريجو", "مبابي", "فينيسيوس"],
  barca: ["تير شتيجن", "كوندي", "كوبارسي", "إيناكي", "بالدي", "دي يونج", "بيدري", "جافي", "لامين يامال", "ليفاندوفسكي", "رافينيا"],
  city: ["إيدرسون", "ووكر", "ديياز", "أكانجي", "جفارديول", "رودري", "دي بروين", "برناردو", "فودين", "مرموش", "هالاند"],
  liverpool: ["أليسون", "ألكسندر أرنولد", "فان دايك", "كوناتي", "روبرتسون", "ماك أليستر", "فيرجيل", "سوبوسلاي", "دياز", "نونيز", "صلاح"],
};

export const squadFor = (teamId: string): string[] =>
  startingXI[teamId] ?? ["حارس المرمى", "مدافع 1", "مدافع 2", "مدافع 3", "مدافع 4", "وسط 1", "وسط 2", "وسط 3", "جناح 1", "مهاجم", "جناح 2"];

// ───────────── البطولات ─────────────
export const leagues = [
  { id: "egy", name: "الدوري المصري", icon: "🇪🇬" },
  { id: "ucl", name: "دوري أبطال أوروبا", icon: "🏆" },
  { id: "pl", name: "البريميرليج", icon: "⚽" },
  { id: "laliga", name: "الليجا", icon: "🇪🇸" },
  { id: "wc", name: "كأس العالم", icon: "🌍" },
];
export const getLeague = (id: string) => leagues.find((l) => l.id === id) ?? leagues[0];

// ───────────── المباريات ─────────────
export type MatchStatus = "live" | "upcoming" | "finished";
export type MatchDay = "today" | "tomorrow" | "yesterday";

export type Match = {
  id: string;
  leagueId: string;
  homeId: string;
  awayId: string;
  homeScore: number;
  awayScore: number;
  status: MatchStatus;
  minute?: number;
  kickoff: string;
  day: MatchDay;
};

export const matches: Match[] = [
  { id: "m1", leagueId: "egy", homeId: "ahly", awayId: "zamalek", homeScore: 1, awayScore: 1, status: "live", minute: 63, kickoff: "20:00", day: "today" },
  { id: "m2", leagueId: "laliga", homeId: "real", awayId: "barca", homeScore: 2, awayScore: 1, status: "live", minute: 78, kickoff: "21:00", day: "today" },
  { id: "m3", leagueId: "pl", homeId: "city", awayId: "liverpool", homeScore: 0, awayScore: 0, status: "live", minute: 12, kickoff: "22:30", day: "today" },
  { id: "m4", leagueId: "ucl", homeId: "psg", awayId: "bayern", homeScore: 0, awayScore: 0, status: "upcoming", kickoff: "23:00", day: "today" },
  { id: "m5", leagueId: "egy", homeId: "pyramids", awayId: "ismaily", homeScore: 0, awayScore: 0, status: "upcoming", kickoff: "22:00", day: "today" },
  { id: "m6", leagueId: "egy", homeId: "ahly", awayId: "pyramids", homeScore: 0, awayScore: 0, status: "upcoming", kickoff: "19:00", day: "tomorrow" },
  { id: "m7", leagueId: "egy", homeId: "zamalek", awayId: "ismaily", homeScore: 0, awayScore: 0, status: "upcoming", kickoff: "17:00", day: "tomorrow" },
  { id: "m8", leagueId: "laliga", homeId: "real", awayId: "atletico", homeScore: 0, awayScore: 0, status: "upcoming", kickoff: "22:00", day: "tomorrow" },
  { id: "m9", leagueId: "ucl", homeId: "arsenal", awayId: "bayern", homeScore: 0, awayScore: 0, status: "upcoming", kickoff: "22:00", day: "tomorrow" },
  { id: "m10", leagueId: "pl", homeId: "liverpool", awayId: "arsenal", homeScore: 2, awayScore: 2, status: "finished", kickoff: "20:00", day: "yesterday" },
  { id: "m11", leagueId: "ucl", homeId: "city", awayId: "bayern", homeScore: 3, awayScore: 1, status: "finished", kickoff: "22:00", day: "yesterday" },
  { id: "m12", leagueId: "egy", homeId: "pyramids", awayId: "zamalek", homeScore: 0, awayScore: 1, status: "finished", kickoff: "18:00", day: "yesterday" },
  { id: "m13", leagueId: "laliga", homeId: "barca", awayId: "atletico", homeScore: 2, awayScore: 0, status: "finished", kickoff: "21:00", day: "yesterday" },
];

export const getMatch = (id: string) => matches.find((m) => m.id === id) ?? matches[0];
export const liveMatchesList = () => matches.filter((m) => m.status === "live");

// ───────────── تفاصيل المباراة (بتتولّد من النتيجة) ─────────────
export type MatchEvent = {
  minute: number;
  type: "goal" | "yellow" | "red" | "sub" | "var";
  side: "home" | "away";
  player: string;
  detail?: string;
};

export type MatchStat = { label: string; home: number; away: number; isPercent?: boolean };

export type MatchDetail = {
  events: MatchEvent[];
  stats: MatchStat[];
  commentary: { minute: number; text: string }[];
};

export function buildMatchDetail(match: Match): MatchDetail {
  const homeXI = squadFor(match.homeId);
  const awayXI = squadFor(match.awayId);
  const last = match.status === "live" ? match.minute ?? 45 : 90;
  const events: MatchEvent[] = [];

  const addGoals = (count: number, side: "home" | "away", xi: string[]) => {
    for (let i = 0; i < count; i++) {
      const minute = Math.min(last, 9 + i * 23 + (side === "away" ? 7 : 0));
      events.push({ minute, type: "goal", side, player: xi[8 + (i % 3)], detail: i % 2 === 0 ? "من لعبة مفتوحة" : "كرة رأسية" });
    }
  };
  addGoals(match.homeScore, "home", homeXI);
  addGoals(match.awayScore, "away", awayXI);

  if (last >= 30) events.push({ minute: 28, type: "yellow", side: "home", player: homeXI[4] });
  if (last >= 55) events.push({ minute: 52, type: "yellow", side: "away", player: awayXI[5] });
  if (last >= 60) events.push({ minute: 58, type: "sub", side: "home", player: homeXI[9], detail: "خروج" });
  if (last >= 70) events.push({ minute: 69, type: "var", side: "away", player: awayXI[2], detail: "مراجعة الفيديو: ركلة جزاء ملغاة" });
  events.sort((a, b) => a.minute - b.minute);

  const diff = match.homeScore - match.awayScore;
  const poss = Math.max(38, Math.min(62, 50 + diff * 4));
  const stats: MatchStat[] = [
    { label: "الاستحواذ", home: poss, away: 100 - poss, isPercent: true },
    { label: "التسديدات", home: 9 + match.homeScore * 2, away: 7 + match.awayScore * 2 },
    { label: "على المرمى", home: 3 + match.homeScore, away: 2 + match.awayScore },
    { label: "الأهداف المتوقعة xG", home: Math.round((1.1 + match.homeScore * 0.4) * 10), away: Math.round((0.9 + match.awayScore * 0.4) * 10) },
    { label: "الركنيات", home: 5, away: 3 },
    { label: "الأخطاء", home: 9, away: 11 },
    { label: "البطاقات الصفراء", home: 1, away: 1 },
  ];

  const commentary = [
    ...events.map((e) => ({
      minute: e.minute,
      text:
        e.type === "goal"
          ? `هدف! ${e.player} يسجل ${e.detail ? "(" + e.detail + ")" : ""}`
          : e.type === "yellow"
          ? `بطاقة صفراء لـ ${e.player}`
          : e.type === "sub"
          ? `تبديل: خروج ${e.player}`
          : `${e.detail}`,
    })),
    { minute: 1, text: "بدأت المباراة بحذر من الفريقين." },
    { minute: 15, text: "ضغط عالٍ من أصحاب الأرض ومحاولة للتمرير بين الخطوط." },
    { minute: 40, text: "فرصة خطيرة تمر بجوار القائم." },
  ].sort((a, b) => b.minute - a.minute);

  return { events, stats, commentary };
}

// ───────────── اللاعبون ─────────────
export type Player = {
  id: string;
  name: string;
  teamId: string;
  number: number;
  position: string;
  age: number;
  nationality: string;
  rating: number;
  apps: number;
  goals: number;
  assists: number;
  minutes: number;
  value: string;
  career: { season: string; club: string; apps: number; goals: number }[];
  videos: { id: string; title: string; duration: string }[];
};

const vids = (n: string) => [
  { id: "v1", title: `أفضل أهداف ${n}`, duration: "4:12" },
  { id: "v2", title: `مهارات ${n} هذا الموسم`, duration: "3:05" },
  { id: "v3", title: `تحليل أسلوب لعب ${n}`, duration: "7:48" },
];

export const players: Player[] = [
  { id: "salah", name: "محمد صلاح", teamId: "liverpool", number: 11, position: "جناح أيمن", age: 33, nationality: "مصر", rating: 8.9, apps: 34, goals: 24, assists: 14, minutes: 2870, value: "€55M", career: [{ season: "2025/26", club: "ليفربول", apps: 34, goals: 24 }, { season: "2024/25", club: "ليفربول", apps: 38, goals: 29 }, { season: "2023/24", club: "ليفربول", apps: 37, goals: 18 }, { season: "2017/18", club: "ليفربول", apps: 36, goals: 32 }], videos: vids("صلاح") },
  { id: "mbappe", name: "كيليان مبابي", teamId: "real", number: 9, position: "مهاجم", age: 27, nationality: "فرنسا", rating: 9.1, apps: 33, goals: 28, assists: 8, minutes: 2760, value: "€180M", career: [{ season: "2025/26", club: "ريال مدريد", apps: 33, goals: 28 }, { season: "2024/25", club: "ريال مدريد", apps: 36, goals: 31 }, { season: "2023/24", club: "باريس سان جيرمان", apps: 29, goals: 27 }], videos: vids("مبابي") },
  { id: "haaland", name: "إرلينج هالاند", teamId: "city", number: 9, position: "مهاجم", age: 26, nationality: "النرويج", rating: 8.7, apps: 31, goals: 26, assists: 5, minutes: 2540, value: "€170M", career: [{ season: "2025/26", club: "مانشستر سيتي", apps: 31, goals: 26 }, { season: "2024/25", club: "مانشستر سيتي", apps: 31, goals: 22 }, { season: "2022/23", club: "مانشستر سيتي", apps: 35, goals: 36 }], videos: vids("هالاند") },
  { id: "yamal", name: "لامين يامال", teamId: "barca", number: 10, position: "جناح أيمن", age: 19, nationality: "إسبانيا", rating: 8.8, apps: 35, goals: 15, assists: 17, minutes: 2890, value: "€200M", career: [{ season: "2025/26", club: "برشلونة", apps: 35, goals: 15 }, { season: "2024/25", club: "برشلونة", apps: 55, goals: 18 }], videos: vids("يامال") },
  { id: "kane", name: "هاري كين", teamId: "bayern", number: 9, position: "مهاجم", age: 33, nationality: "إنجلترا", rating: 8.6, apps: 32, goals: 30, assists: 9, minutes: 2700, value: "€90M", career: [{ season: "2025/26", club: "بايرن ميونخ", apps: 32, goals: 30 }, { season: "2024/25", club: "بايرن ميونخ", apps: 31, goals: 26 }], videos: vids("كين") },
  { id: "saka", name: "بوكايو ساكا", teamId: "arsenal", number: 7, position: "جناح أيمن", age: 25, nationality: "إنجلترا", rating: 8.4, apps: 33, goals: 13, assists: 12, minutes: 2650, value: "€120M", career: [{ season: "2025/26", club: "أرسنال", apps: 33, goals: 13 }, { season: "2024/25", club: "أرسنال", apps: 29, goals: 10 }], videos: vids("ساكا") },
  { id: "vinicius", name: "فينيسيوس جونيور", teamId: "real", number: 7, position: "جناح أيسر", age: 26, nationality: "البرازيل", rating: 8.5, apps: 32, goals: 18, assists: 10, minutes: 2610, value: "€150M", career: [{ season: "2025/26", club: "ريال مدريد", apps: 32, goals: 18 }, { season: "2024/25", club: "ريال مدريد", apps: 39, goals: 21 }], videos: vids("فينيسيوس") },
  { id: "marmoush", name: "عمر مرموش", teamId: "city", number: 7, position: "مهاجم", age: 27, nationality: "مصر", rating: 8.0, apps: 28, goals: 14, assists: 8, minutes: 1980, value: "€60M", career: [{ season: "2025/26", club: "مانشستر سيتي", apps: 28, goals: 14 }, { season: "2024/25", club: "آينتراخت فرانكفورت", apps: 30, goals: 20 }], videos: vids("مرموش") },
];

export const getPlayer = (id: string) => players.find((p) => p.id === id) ?? players[0];

// ───────────── الأخبار ─────────────
export type Comment = { id: string; user: string; text: string; time: string };
export type Article = {
  id: string;
  title: string;
  category: string;
  source: string;
  author: string;
  time: string;
  readMinutes: number;
  teamId?: string;
  body: string[];
  comments: Comment[];
};

export const articles: Article[] = [
  {
    id: "a1", title: "مفاجأة الموسم: صفقة تاريخية تهز سوق الانتقالات", category: "عاجل", source: "FootballVerse News", author: "فريق التحرير", time: "منذ 12 دقيقة", readMinutes: 3,
    body: [
      "تصدّرت أنباء الصفقة المنتظرة عناوين الصحف الرياضية خلال الساعات الماضية، وسط حديث عن مفاوضات مكثفة بين الأطراف الثلاثة.",
      "مصادر مقربة من الملف أكدت أن الصفقة وصلت إلى مراحلها النهائية، وأن التفاصيل المالية باتت محسومة تقريبًا، فيما تبقى بعض البنود المتعلقة بالمكافآت قيد النقاش.",
      "على الجانب الفني، يرى محللون أن الصفقة ستعيد رسم خريطة المنافسة هذا الموسم، خصوصًا مع حاجة الفريق لعنصر يمنحه حلولًا هجومية إضافية في المباريات المغلقة.",
      "وننتظر بيانًا رسميًا خلال الساعات القادمة، وسنوافيكم بكل جديد فور صدوره.",
    ],
    comments: [
      { id: "c1", user: "كابتن_سامي", text: "لو تمت فعلاً هتكون أقوى صفقة في الميركاتو.", time: "منذ 5 دقائق" },
      { id: "c2", user: "ملك_الجيزة", text: "نستنى البيان الرسمي قبل ما نحكم.", time: "منذ 8 دقائق" },
    ],
  },
  {
    id: "a2", title: "تحليل: كيف غيّرت الخطة التكتيكية مجرى الكلاسيكو؟", category: "تحليل", source: "FootballVerse Analysis", author: "محمود الشريف", time: "منذ ساعة", readMinutes: 6, teamId: "real",
    body: [
      "منذ الدقائق الأولى بدا واضحًا أن المدرب قرر الاعتماد على ضغط متقدم يستهدف تمريرات قلبي الدفاع، وهو ما أربك بناء اللعب من الخلف.",
      "التحول الأبرز جاء بعد الدقيقة 60 عندما انتقل الفريق إلى خط وسط بثلاثة لاعبين، ما منحه سيطرة أكبر على نصف الملعب وسمح للظهيرين بالتقدم.",
      "الأرقام تقول إن نسبة الاستحواذ ارتفعت من 44% في الشوط الأول إلى 58% في الشوط الثاني، مع زيادة واضحة في عدد الاستخلاصات في الثلث الأخير.",
      "الخلاصة: الفوز لم يكن وليد الصدفة، بل نتيجة قراءة جيدة لنقاط ضعف المنافس وتعديلات في توقيتها الصحيح.",
    ],
    comments: [{ id: "c3", user: "تكتيك_برو", text: "تحليل ممتاز، خصوصًا نقطة التحول لثلاثي الوسط.", time: "منذ 30 دقيقة" }],
  },
  {
    id: "a3", title: "المنتخب يستعد للتصفيات بمعسكر مكثف", category: "منتخبات", source: "FootballVerse News", author: "هبة عادل", time: "منذ 3 ساعات", readMinutes: 4,
    body: [
      "بدأ الجهاز الفني للمنتخب الاستعدادات للتصفيات القادمة بمعسكر مغلق يستمر عشرة أيام، يتضمن مباراتين وديتين أمام منتخبين من مستوى قوي.",
      "ويركز المعسكر على الجانب البدني وتجانس اللاعبين المحترفين مع المحليين، إلى جانب تجربة أكثر من تشكيل هجومي.",
      "ومن المنتظر الإعلان عن القائمة النهائية قبل انطلاق المعسكر بيومين.",
    ],
    comments: [],
  },
  {
    id: "a4", title: "5 لاعبين شباب يستحقون المتابعة هذا الموسم", category: "مواهب", source: "FootballVerse Scout", author: "أحمد نبيل", time: "أمس", readMinutes: 5,
    body: [
      "كل موسم تظهر أسماء جديدة تفرض نفسها على المشهد، وهذا الموسم لا يختلف عن سابقيه.",
      "اخترنا لكم خمسة لاعبين تحت 21 عامًا قدموا أرقامًا لافتة وأظهروا شخصية كبيرة في المباريات الصعبة، مع تقييمات فنية لكل منهم.",
      "القاسم المشترك بينهم هو الجرأة في المراوغة وسرعة اتخاذ القرار، وهي صفات ترشحهم للتواجد بقوة في السنوات القادمة.",
    ],
    comments: [{ id: "c4", user: "سكاوت_مصر", text: "عايز نسخة تانية عن المواهب المصرية.", time: "أمس" }],
  },
  {
    id: "a5", title: "ديربي القاهرة: الاستعدادات الأخيرة وتوقعات التشكيل", category: "ديربي", source: "FootballVerse News", author: "فريق التحرير", time: "منذ ساعتين", readMinutes: 4, teamId: "ahly",
    body: [
      "تشهد الأجواء قبل الديربي حالة من الترقب الكبير، مع جاهزية شبه كاملة للفريقين.",
      "التوقعات تشير إلى اعتماد كلا المدربين على التشكيل الأساسي، مع احتمالية مفاجآت في مركز الجناح.",
    ],
    comments: [],
  },
  {
    id: "a6", title: "ما الذي يجعل الضغط العالي سلاحًا حاسمًا في الكرة الحديثة؟", category: "تحليل", source: "FootballVerse Analysis", author: "محمود الشريف", time: "منذ يومين", readMinutes: 7,
    body: [
      "الضغط العالي لم يعد خيارًا تكتيكيًا بل أصبح هوية لعدد كبير من الفرق.",
      "ويعتمد نجاحه على ثلاثة عناصر: التوقيت، والمسافات بين الخطوط، واللياقة البدنية العالية.",
      "في هذا المقال نشرح كيف تُبنى الفرق حول هذه الفكرة وما أبرز مخاطرها.",
    ],
    comments: [],
  },
];

export const getArticle = (id: string) => articles.find((a) => a.id === id) ?? articles[0];

// ───────────── الانتقالات والفانتازي والإشعارات ─────────────
export const transfersFor = (teamId: string) => [
  { id: "t1", player: "لاعب جديد 1", type: "in" as const, from: "نادي أ", fee: "€12M" },
  { id: "t2", player: "لاعب جديد 2", type: "in" as const, from: "نادي ب", fee: "إعارة" },
  { id: "t3", player: "لاعب سابق", type: "out" as const, from: "نادي ج", fee: "€8M" },
].map((t) => ({ ...t, id: `${teamId}-${t.id}` }));

export const fantasy = {
  gameweek: 8,
  deadline: "02:14:30",
  budget: "£1.3M",
  points: 62,
  rank: "128,410",
  formation: "4-3-3",
  picks: [
    { id: "f1", name: "أليسون", pos: "GK", pts: 4 },
    { id: "f2", name: "أرنولد", pos: "DEF", pts: 9 },
    { id: "f3", name: "فان دايك", pos: "DEF", pts: 6 },
    { id: "f4", name: "جفارديول", pos: "DEF", pts: 2 },
    { id: "f5", name: "روبرتسون", pos: "DEF", pts: 5 },
    { id: "f6", name: "ساكا", pos: "MID", pts: 8 },
    { id: "f7", name: "فودين", pos: "MID", pts: 3 },
    { id: "f8", name: "صلاح", pos: "MID", pts: 13, captain: true },
    { id: "f9", name: "هالاند", pos: "FWD", pts: 12 },
    { id: "f10", name: "كين", pos: "FWD", pts: 7 },
    { id: "f11", name: "مرموش", pos: "FWD", pts: 5 },
  ] as { id: string; name: string; pos: string; pts: number; captain?: boolean }[],
  bench: ["بديل حارس", "بديل مدافع", "بديل وسط", "بديل مهاجم"],
};

export type NotificationItem = {
  id: string;
  type: "goal" | "news" | "transfer" | "fantasy" | "system";
  title: string;
  body: string;
  time: string;
  unread: boolean;
};

export const notifications: NotificationItem[] = [
  { id: "n1", type: "goal", title: "هدف! الأهلي 1 - 1 الزمالك", body: "تعادل الزمالك في الدقيقة 58.", time: "الآن", unread: true },
  { id: "n2", type: "news", title: "عاجل", body: "مفاجأة الموسم: صفقة تاريخية تهز سوق الانتقالات", time: "منذ 12 دقيقة", unread: true },
  { id: "n3", type: "fantasy", title: "فانتازي الجولة 8", body: "باقي أقل من 3 ساعات على إغلاق التشكيلة.", time: "منذ ساعة", unread: true },
  { id: "n4", type: "transfer", title: "انتقالات", body: "لاعب جديد ينضم لفريقك المفضل.", time: "منذ 3 ساعات", unread: false },
  { id: "n5", type: "goal", title: "نهاية المباراة", body: "مانشستر سيتي 3 - 1 بايرن ميونخ.", time: "أمس", unread: false },
  { id: "n6", type: "system", title: "مرحباً بك في FootballVerse", body: "اضبط فريقك المفضل عشان نبعتلك إشعارات الأهداف.", time: "أمس", unread: false },
];

// ───────────── المستخدم والبحث ─────────────
export const userProfile = {
  name: "يوسف أحمد",
  handle: "@yousef_10",
  favoriteTeamId: "ahly",
  favoritePlayerId: "salah",
  xp: 2450,
  xpNext: 3000,
  level: 7,
  followers: 312,
  following: 189,
  badges: ["🔥", "⚽", "🏆", "🎯"],
};

export const trending = [
  { id: "1", topic: "ديربي القاهرة", posts: "42 ألف منشور" },
  { id: "2", topic: "الكرة الذهبية", posts: "31 ألف منشور" },
  { id: "3", topic: "سوق الانتقالات", posts: "18 ألف منشور" },
];

export const recentSearches = ["محمد صلاح", "الأهلي", "دوري أبطال أوروبا"];
