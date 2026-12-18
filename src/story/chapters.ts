import type {
  CatNpc,
  ChapterDefinition,
  CoatStyle,
  Collectible,
  DogNpc,
  HumanNpc,
  InteriorZone,
  NpcConversation,
  Platform,
  SwipableObstacle,
} from "../engine/types";
import { createChapter2 } from "./chapter2";
import { createChapter3 } from "./chapter3";
import { createChapter4 } from "./chapter4";
import { createChapter5 } from "./chapter5";

export { createChapter2, createChapter3, createChapter4, createChapter5 };

export interface ChapterOverview {
  id: string;
  index: number;
  code: string;
  title: string;
  playable: boolean;
  premise: string;
  chapterRewardCoat?: CoatStyle;
}

export const ALL_CHAPTER_IDS = [
  "ch1-silent-rooftops",
  "ch2-rain-market",
  "ch3-glass-greenhouse",
  "ch4-antenna-ridge",
  "ch5-warm-window",
] as const;

export type StoryChapterId = (typeof ALL_CHAPTER_IDS)[number];

/**
 * Approved Story Arc — "Suskun Şehir ve Son Fener" (The Quiet City & The Last Lantern):
 * A warm monochrome Istanbul journey across rooftops, apartment interiors, tea houses,
 * cobblestone alleys, and misty skylines in 5 handcrafted chapters.
 */
export const STORY_ARC: ChapterOverview[] = [
  {
    id: "ch1-silent-rooftops",
    index: 1,
    code: "BÖLÜM 01",
    title: "Sessiz Çatılar — Galata'dan Sokaklara",
    playable: true,
    premise:
      "Büyük Boğaz Sisi ve elektrik kesintisiyle uyanan Mino; Karaköy apartman koridorlarından, sıcak mahalle fırınından ve köpekli Arnavut kaldırımlı sokaklardan geçerek Sora'nın ilk izini arar.",
    chapterRewardCoat: "calico-mono",
  },
  {
    id: "ch2-rain-market",
    index: 2,
    code: "BÖLÜM 02",
    title: "Sisli Çarşı Üstü — Yağmur ve Çay Ocağı",
    playable: true,
    premise:
      "Yağmurlu çarşı tenteleri, dedikodulu çay ocağı, terzi deposu ve kedi severlerle köpeklerin kol gezdiği sokakların ardından fırtına koridorunda Sora'nın kurdelesine ulaş.",
    chapterRewardCoat: "tabby",
  },
  {
    id: "ch3-glass-greenhouse",
    index: 3,
    code: "BÖLÜM 03",
    title: "Cam Sera Kulesi — Sırça Bahçe ve Merdivenler",
    playable: true,
    premise:
      "Çatlak sera kubbeleri, hüzünlü botanikçinin cam atriyumu, huysuz hademenin merdiven boşluğu, karşı-ağırlık makaraları ve Fenerci Usta'nın gizli fener eskiz odası.",
    chapterRewardCoat: "van",
  },
  {
    id: "ch4-antenna-ridge",
    index: 4,
    code: "BÖLÜM 04",
    title: "Anten Sırtı — Fırtına ve Boğaz Rüzgârı",
    playable: true,
    premise:
      "Boğaz fırtınasında telsiz atölyesinden geç, köprü altındaki köpek sürüsünden çatı yoluna kaç ve rüzgârlı uçurumun ötesinde fener tutan Sora'ya yetiş.",
  },
  {
    id: "ch5-warm-window",
    index: 5,
    code: "BÖLÜM 05",
    title: "Sıcak Pencere — Şafak ve Eve Dönüş",
    playable: true,
    premise:
      "Haliç şafağında Fenerci Usta'nın eski atölyesinden ve sıcak apartman sahanlığından tırman, son ziyafet sınavını aş ve Mino ile Sora'yı sıcak pencereye kavuştur.",
  },
];

export function createChapter1(): ChapterDefinition {
  const platforms: Platform[] = [
    // Act 1: Cozy Galata awakening roof
    {
      id: "r1",
      x: -120,
      y: 420,
      width: 480,
      height: 430,
      kind: "roof",
      hasRailing: true,
      windowCols: 5,
      windowRows: 5,
    },
    // Gentle intro leap onto Galata neighbor roof
    {
      id: "r2",
      x: 455,
      y: 390,
      width: 325,
      height: 460,
      kind: "roof",
      signText: "GALATA",
      windowCols: 4,
      windowRows: 5,
    },
    // Interior 1 floor: Karaköy Apartman Koridoru (seamless walk-in from r2!)
    {
      id: "ch1-int-fl1",
      x: 780,
      y: 390,
      width: 480,
      height: 460,
      kind: "interior_floor",
    },
    // Interior 2 floor: Karaköy Mahalle Fırını (easy 90px hop from apartment exit)
    {
      id: "ch1-int-fl2",
      x: 1350,
      y: 390,
      width: 450,
      height: 460,
      kind: "interior_floor",
    },
    // Checkpoint 1 terrace right outside the warm bakery (seamless exit!)
    {
      id: "r4",
      x: 1800,
      y: 390,
      width: 360,
      height: 460,
      kind: "roof",
      hasRailing: true,
      signText: "FIRIN",
      windowCols: 4,
      windowRows: 5,
    },
    // Act 2: Stepped descent bridge to cobblestone Karaköy alley (dy=80 each way)
    {
      id: "ch1-b-desc1",
      x: 2215,
      y: 470,
      width: 120,
      height: 16,
      kind: "bridge",
    },
    // Cobblestone Istanbul side street (y=550, well above fallResetY=980)
    {
      id: "ch1-st1",
      x: 2335,
      y: 550,
      width: 1180,
      height: 300,
      kind: "street",
    },
    // Optional rooftop/awning escape path OVER the patrolling street dog (y=420..470)
    {
      id: "ch1-awn-esc1",
      x: 2425,
      y: 470,
      width: 120,
      height: 20,
      kind: "awning",
      bounceFactor: 1.0,
    },
    {
      id: "ch1-b-esc1",
      x: 2600,
      y: 425,
      width: 220,
      height: 18,
      kind: "bridge",
    },
    {
      id: "ch1-b-esc2",
      x: 2905,
      y: 420,
      width: 235,
      height: 18,
      kind: "bridge",
    },
    {
      id: "ch1-awn-esc2",
      x: 3220,
      y: 465,
      width: 115,
      height: 20,
      kind: "awning",
      bounceFactor: 1.05,
    },
    // Fire-escape step back up from street (550 -> 470 -> 395)
    {
      id: "ch1-b-climb1",
      x: 3425,
      y: 470,
      width: 125,
      height: 16,
      kind: "bridge",
    },
    // Act 3: Checkpoint 2 Water Tower roof
    {
      id: "r5",
      x: 3560,
      y: 395,
      width: 380,
      height: 455,
      kind: "roof",
      hasRailing: true,
      hasWaterTower: true,
      signText: "MINO",
      windowCols: 5,
      windowRows: 5,
    },
    // Skylight building: main left deck + breakable fragile glass skylight + secret cellar + right deck
    {
      id: "r6a",
      x: 4035,
      y: 395,
      width: 210,
      height: 455,
      kind: "roof",
      windowCols: 2,
      windowRows: 4,
    },
    {
      id: "frag1",
      x: 4245,
      y: 395,
      width: 135,
      height: 22,
      kind: "fragile",
    },
    {
      id: "r6-secret",
      x: 4205,
      y: 525,
      width: 275,
      height: 325,
      kind: "roof",
      windowCols: 3,
      windowRows: 2,
    },
    {
      id: "b-escape",
      x: 4305,
      y: 460,
      width: 78,
      height: 16,
      kind: "bridge",
    },
    {
      id: "r6b",
      x: 4380,
      y: 395,
      width: 245,
      height: 455,
      kind: "roof",
      windowCols: 3,
      windowRows: 4,
    },
    // Overheard rooftop neighbors terrace
    {
      id: "r7",
      x: 4725,
      y: 365,
      width: 460,
      height: 485,
      kind: "roof",
      hasRailing: true,
      windowCols: 5,
      windowRows: 5,
    },
    // Act 4: Elevated pipe catwalk & burn-dash ridge
    {
      id: "b2",
      x: 5280,
      y: 315,
      width: 155,
      height: 18,
      kind: "bridge",
    },
    // Checkpoint 3 tower
    {
      id: "r8",
      x: 5520,
      y: 345,
      width: 370,
      height: 505,
      kind: "roof",
      hasRailing: true,
      signText: "CH01",
      windowCols: 4,
      windowRows: 5,
    },
    // Final sprint roof with tempting can before Sora's clue
    {
      id: "r9",
      x: 5995,
      y: 375,
      width: 230,
      height: 475,
      kind: "roof",
      windowCols: 3,
      windowRows: 4,
    },
    // Chapter 1 Goal Roof
    {
      id: "r10-goal",
      x: 6320,
      y: 330,
      width: 460,
      height: 520,
      kind: "roof",
      hasRailing: true,
      windowCols: 5,
      windowRows: 5,
    },
  ];

  const interiors: InteriorZone[] = [
    {
      id: "ch1-int-apt",
      x: 780,
      y: 215,
      width: 480,
      height: 175,
      theme: "apartment",
      label: "Karaköy Apartman Koridoru",
      hasLamp: true,
      hasBookshelf: true,
      hasWindow: true,
    },
    {
      id: "ch1-int-bakery",
      x: 1350,
      y: 215,
      width: 450,
      height: 175,
      theme: "bakery",
      label: "Karaköy Mahalle Fırını",
      hasLamp: true,
      hasWindow: true,
    },
  ];

  const obstacles: SwipableObstacle[] = [
    {
      id: "ch1-obs-box1",
      x: 980,
      y: 344,
      width: 44,
      height: 46,
      kind: "box",
      hp: 2,
      maxHp: 2,
      blocksPassage: true,
      dropKibble: true,
    },
    {
      id: "ch1-obs-crate1",
      x: 1690,
      y: 342,
      width: 46,
      height: 48,
      kind: "crate",
      hp: 3,
      maxHp: 3,
      blocksPassage: true,
      dropKibble: true,
    },
    {
      id: "ch1-obs-trash1",
      x: 2635,
      y: 504,
      width: 42,
      height: 46,
      kind: "trashbin",
      hp: 2,
      maxHp: 2,
      blocksPassage: false,
      dropKibble: true,
    },
    {
      id: "ch1-obs-shutter1",
      x: 5790,
      y: 295,
      width: 40,
      height: 50,
      kind: "shutter",
      hp: 2,
      maxHp: 2,
      blocksPassage: true,
      dropKibble: false,
    },
  ];

  const humans: HumanNpc[] = [
    {
      id: "ch1-h-selin",
      name: "Selin",
      x: 610,
      y: 390,
      homeX: 610,
      patrolMinX: 500,
      patrolMaxX: 730,
      facing: -1,
      mood: "curious",
      state: "idle",
    },
    {
      id: "ch1-h-nalan",
      name: "Nalan Hanım",
      x: 1105,
      y: 390,
      homeX: 1105,
      patrolMinX: 1080,
      patrolMaxX: 1135,
      facing: 1,
      mood: "chatting",
      state: "chatting",
    },
    {
      id: "ch1-h-hakki",
      name: "Hakkı Bey",
      x: 1185,
      y: 390,
      homeX: 1185,
      patrolMinX: 1155,
      patrolMaxX: 1215,
      facing: -1,
      mood: "chatting",
      state: "chatting",
    },
    {
      id: "ch1-h-baker",
      name: "Fırıncı Kemal",
      x: 1530,
      y: 390,
      homeX: 1530,
      patrolMinX: 1410,
      patrolMaxX: 1625,
      facing: -1,
      mood: "angry",
      state: "steaming",
    },
    {
      id: "ch1-h-kerem",
      name: "Kerem",
      x: 2045,
      y: 390,
      homeX: 2045,
      patrolMinX: 1980,
      patrolMaxX: 2115,
      facing: 1,
      mood: "sad",
      state: "smoking",
    },
    {
      id: "ch1-h-ayse",
      name: "Ayşe Teyze",
      x: 3345,
      y: 550,
      homeX: 3345,
      patrolMinX: 3200,
      patrolMaxX: 3455,
      facing: -1,
      mood: "happy",
      state: "idle",
    },
    {
      id: "ch1-h-emre",
      name: "Emre",
      x: 4895,
      y: 365,
      homeX: 4895,
      patrolMinX: 4865,
      patrolMaxX: 4925,
      facing: 1,
      mood: "chatting",
      state: "chatting",
    },
    {
      id: "ch1-h-defne",
      name: "Defne",
      x: 4970,
      y: 365,
      homeX: 4970,
      patrolMinX: 4940,
      patrolMaxX: 5005,
      facing: -1,
      mood: "chatting",
      state: "chatting",
    },
  ];

  const conversations: NpcConversation[] = [
    {
      id: "ch1-conv-blackout",
      triggerX: 1145,
      triggerY: 390,
      radius: 195,
      lines: [
        {
          speakerName: "Nalan Hanım",
          speakerId: "ch1-h-nalan",
          text: "Hakkı Bey, bütün Karaköy karanlık! Sigortalar mı attı yine?",
          durationSec: 3.8,
        },
        {
          speakerName: "Hakkı Bey",
          speakerId: "ch1-h-hakki",
          text: "Yok hanım, Boğaz'dan bu koyu sis indiğinden beri tek lamba yanmıyor.",
          durationSec: 4.1,
        },
        {
          speakerName: "Nalan Hanım",
          speakerId: "ch1-h-nalan",
          text: "Bir tek yukarılarda Fenerci Usta'nın çatı penceresi parlıyor... Nasıl yanıyor acaba?",
          durationSec: 4.3,
        },
        {
          speakerName: "Hakkı Bey",
          speakerId: "ch1-h-hakki",
          text: "Söylentiye göre sokak kedileri o sıcak ışığın yolunu ezbere biliyormuş.",
          durationSec: 4.0,
        },
      ],
    },
    {
      id: "ch1-conv-lantern",
      triggerX: 4932,
      triggerY: 365,
      radius: 195,
      lines: [
        {
          speakerName: "Defne",
          speakerId: "ch1-h-defne",
          text: "Az önce çatı kenarından siyah-beyaz bir gölge geçti, gördün mü?",
          durationSec: 3.8,
        },
        {
          speakerName: "Emre",
          speakerId: "ch1-h-emre",
          text: "Sora'dır o! Çarşıdan yukarı hep o kedi çıkar, sanki eski bir dostunu arıyor.",
          durationSec: 4.1,
        },
        {
          speakerName: "Defne",
          speakerId: "ch1-h-defne",
          text: "Fenerci Usta'nın penceresi hâlâ yanıyor... Galata'dan bakınca tek umut o.",
          durationSec: 4.2,
        },
        {
          speakerName: "Emre",
          speakerId: "ch1-h-emre",
          text: "Sis dağılana kadar o ışık sönmez. Kediler yolunu her zaman bulur.",
          durationSec: 3.9,
        },
      ],
    },
  ];

  const catNpcs: CatNpc[] = [
    {
      id: "ch1-cat-pamuk",
      name: "Pamuk",
      coatStyle: "van",
      x: 230,
      y: 420,
      facing: -1,
      resting: true,
    },
    {
      id: "ch1-cat-tarcin",
      name: "Tarçın",
      coatStyle: "tabby",
      x: 1425,
      y: 390,
      facing: 1,
      resting: true,
    },
    {
      id: "ch1-cat-komur",
      name: "Kömür",
      coatStyle: "tuxedo",
      x: 5110,
      y: 365,
      facing: -1,
      resting: false,
    },
  ];

  const dogs: DogNpc[] = [
    {
      id: "ch1-dog-karabas",
      name: "Karabaş",
      x: 2820,
      y: 550,
      homeX: 2820,
      patrolMinX: 2520,
      patrolMaxX: 3250,
      vx: 0,
      facing: -1,
      state: "patrol",
    },
  ];

  const collectibles: Collectible[] = [
    // Intro roof arc
    { id: "k1", x: 265, y: 375, kind: "kibble", collected: false, bobOffset: 0.1 },
    { id: "k2", x: 395, y: 345, kind: "kibble", collected: false, bobOffset: 0.6 },
    { id: "k3", x: 525, y: 348, kind: "kibble", collected: false, bobOffset: 1.2 },
    // Apartment & bakery treats
    { id: "k4", x: 890, y: 348, kind: "kibble", collected: false, bobOffset: 1.7 },
    { id: "k5", x: 1305, y: 330, kind: "kibble", collected: false, bobOffset: 2.2 },
    { id: "k6", x: 1620, y: 348, kind: "kibble", collected: false, bobOffset: 2.8 },
    // Cobblestone alley + upper awning escape treats
    { id: "k7", x: 2485, y: 405, kind: "kibble", collected: false, bobOffset: 0.4 },
    { id: "k8", x: 2710, y: 382, kind: "kibble", collected: false, bobOffset: 1.0 },
    { id: "k9", x: 3020, y: 378, kind: "kibble", collected: false, bobOffset: 1.6 },
    { id: "k10", x: 2950, y: 512, kind: "kibble", collected: false, bobOffset: 2.1 },
    { id: "k11", x: 3480, y: 425, kind: "kibble", collected: false, bobOffset: 2.6 },
    // Water Tower Cat Can right before fragile skylight!
    { id: "can1", x: 3825, y: 368, kind: "can", collected: false, bobOffset: 0.5 },
    { id: "k12", x: 4110, y: 350, kind: "kibble", collected: false, bobOffset: 1.1 },
    { id: "k13", x: 4175, y: 350, kind: "kibble", collected: false, bobOffset: 1.7 },
    // Secret cellar Cat Can under frag1!
    { id: "can2", x: 4295, y: 495, kind: "can", collected: false, bobOffset: 2.1 },
    { id: "k14", x: 4255, y: 498, kind: "kibble", collected: false, bobOffset: 0.9 },
    { id: "k15", x: 4345, y: 498, kind: "kibble", collected: false, bobOffset: 1.5 },
    // Neighbors terrace & burn-dash ridge
    { id: "k16", x: 4800, y: 322, kind: "kibble", collected: false, bobOffset: 0.3 },
    { id: "k17", x: 5355, y: 272, kind: "kibble", collected: false, bobOffset: 1.4 },
    { id: "k18", x: 5690, y: 302, kind: "kibble", collected: false, bobOffset: 2.0 },
    // Final Cat Can before Sora's clue
    { id: "can3", x: 6105, y: 348, kind: "can", collected: false, bobOffset: 2.5 },
    { id: "k19", x: 6245, y: 295, kind: "kibble", collected: false, bobOffset: 3.0 },
    { id: "k20", x: 6295, y: 285, kind: "kibble", collected: false, bobOffset: 3.4 },
  ];

  return {
    id: "ch1-silent-rooftops",
    index: 1,
    code: "BÖLÜM 01 · SESSİZ ÇATILAR",
    title: "Sessiz Çatılar — Galata'dan Sokaklara",
    subtitle: "Yemek istiyorum. Ama o zaman zıplayamıyorum.",
    spawnX: 40,
    spawnY: 420,
    goalX: 6560,
    goalY: 330,
    platforms,
    collectibles,
    interiors,
    obstacles,
    humans,
    conversations,
    catNpcs,
    dogs,
    checkpoints: [
      { id: "cp-1", x: 1885, y: 390, activated: false, label: "Karaköy Fırın Terası" },
      { id: "cp-2", x: 3650, y: 395, activated: false, label: "Su Kulesi Terası" },
      { id: "cp-3", x: 5605, y: 345, activated: false, label: "Anten Köprüsü" },
    ],
    storyBeats: [
      {
        id: "beat-1",
        triggerX: 60,
        text: "Şehir sustuğundan beri yalnızca eski fenerler yanıyor... Galata'nın üstünde sıcak bir pencere var.",
        durationSec: 5.0,
        triggered: false,
      },
      {
        id: "beat-2",
        triggerX: 820,
        text: "Apartman koridoruna süzüldün. Komşuların fısıltısını dinlemek için biraz durabilirsin.",
        durationSec: 5.0,
        triggered: false,
      },
      {
        id: "beat-3",
        triggerX: 1380,
        text: "Sıcak ekmek kokusu! Fırıncı öfkeli; kasaları patinle (F/X) kırıp arka terasa çıkabilirsin.",
        durationSec: 5.2,
        triggered: false,
      },
      {
        id: "beat-4",
        triggerX: 2345,
        text: "Arnavut kaldırımlı sokakta Karabaş devriye geziyor! Üstteki tentelerden kaç ya da patinle savur.",
        durationSec: 5.2,
        triggered: false,
      },
      {
        id: "beat-5",
        triggerX: 4050,
        text: "Çatlak tavan camı... Ağırken (%68+) ya da S/↓ ile sert düşerek gizli tavan arasına inebilirsin.",
        durationSec: 5.2,
        triggered: false,
      },
      {
        id: "beat-6",
        triggerX: 6260,
        text: "İlerideki çıkıntıda Sora'nın gölgesi kayboldu — ve ardında şehrin son sıcak penceresi parlıyor.",
        durationSec: 5.4,
        triggered: false,
      },
    ],
  };
}

/**
 * Returns a fresh ChapterDefinition for any story chapter ID, falling back to Chapter 1
 * if an unknown or legacy ID is passed.
 */
export function getChapterById(id: string): ChapterDefinition {
  switch (id) {
    case "ch2-rain-market":
      return createChapter2();
    case "ch3-glass-greenhouse":
      return createChapter3();
    case "ch4-antenna-ridge":
      return createChapter4();
    case "ch5-warm-window":
      return createChapter5();
    case "ch1-silent-rooftops":
    default:
      return createChapter1();
  }
}

/**
 * Returns the next chapter ID along the 5-chapter story arc (1 -> 2 -> 3 -> 4 -> 5 -> null).
 */
export function getNextChapterId(id: string): string | null {
  const idx = ALL_CHAPTER_IDS.indexOf(id as StoryChapterId);
  if (idx === -1 || idx >= ALL_CHAPTER_IDS.length - 1) {
    return null;
  }
  return ALL_CHAPTER_IDS[idx + 1];
}

export interface EndlessSegmentResult {
  platforms: Platform[];
  collectibles: Collectible[];
  obstacles: SwipableObstacle[];
  catNpcs: CatNpc[];
  dogs: DogNpc[];
  nextX: number;
}

const ENDLESS_SIGNS = ["MINO", "GALATA", "ÇARŞI", "BOĞAZ", "FENER", "SOKAK"] as const;
const ENDLESS_CAT_NAMES = ["Pamuk", "Tekir", "Zeytin", "Boncuk", "Duman", "Kömür"] as const;
const ENDLESS_COATS: readonly CoatStyle[] = ["tabby", "van", "tuxedo", "calico-mono"];

/**
 * Generates clean procedural Istanbul rooftops for Endless Mode while preserving
 * fair gap reachability and sprinkling bouncy awnings, bonus fragile decks,
 * swipable crates, friendly rooftop cats, and patrolling guard dogs (with aerial escape!).
 */
export function generateEndlessSegment(
  startX: number,
  seedIndex: number,
): EndlessSegmentResult {
  const platforms: Platform[] = [];
  const collectibles: Collectible[] = [];
  const obstacles: SwipableObstacle[] = [];
  const catNpcs: CatNpc[] = [];
  const dogs: DogNpc[] = [];
  let cursor = startX;
  let prevY = 375;

  for (let i = 0; i < 6; i++) {
    const idx = seedIndex + i;
    const gap = 82 + ((idx * 37) % 68); // 82..149px — always comfortably jumpable
    const width = 230 + ((idx * 53) % 200); // 230..429px
    const rawY = 315 + ((idx * 47) % 105);
    // Clamp upward step to <= 68px so no procedural jump is ever unfair
    const y = Math.max(prevY - 68, Math.min(430, rawY));
    prevY = y;

    // Sprinkle an occasional bouncy market awning mid-gap for playful flow
    if (idx % 5 === 3) {
      const awnX = cursor + 72;
      const awnW = 112;
      const awnY = Math.min(435, y + 48);
      platforms.push({
        id: `end-awn-${idx}`,
        x: awnX,
        y: awnY,
        width: awnW,
        height: 22,
        kind: "awning",
        bounceFactor: 1.05,
      });
      collectibles.push({
        id: `end-k-${idx}-awn`,
        x: awnX + awnW * 0.5,
        y: awnY - 62,
        kind: "kibble",
        collected: false,
        bobOffset: idx * 0.45,
      });
      cursor = awnX + awnW + 76;
    } else {
      cursor += gap;
      // Kibble arc over gap
      collectibles.push({
        id: `end-k-${idx}-a`,
        x: cursor - gap * 0.5,
        y: y - 55,
        kind: "kibble",
        collected: false,
        bobOffset: idx * 0.6,
      });
    }

    platforms.push({
      id: `end-r-${idx}`,
      x: cursor,
      y,
      width,
      height: 520,
      kind: "roof",
      hasRailing: idx % 2 === 0,
      hasWaterTower: idx % 6 === 2,
      signText: idx % 4 === 0 ? ENDLESS_SIGNS[idx % ENDLESS_SIGNS.length] : undefined,
      windowCols: Math.max(2, Math.floor((width - 36) / 36)),
      windowRows: 5,
    });

    // Occasional elevated bonus fragile glass deck safely above the solid roof
    if (idx % 6 === 4 && width >= 270) {
      const fragW = 120;
      const fragX = cursor + Math.round((width - fragW) * 0.5);
      const fragY = y - 68;
      platforms.push({
        id: `end-frag-${idx}`,
        x: fragX,
        y: fragY,
        width: fragW,
        height: 20,
        kind: "fragile",
      });
      collectibles.push({
        id: `end-can-${idx}-frag`,
        x: fragX + fragW * 0.5,
        y: fragY - 28,
        kind: "can",
        collected: false,
        bobOffset: idx * 1.25,
      });
    }

    // Swipable rooftop crate/box (non-blocking or easily jumpable, drops bonus kibble!)
    if (idx >= 3 && idx % 5 === 1 && width >= 260) {
      const boxKind = idx % 2 === 0 ? "crate" : "box";
      const boxW = 36;
      const boxH = 34;
      obstacles.push({
        id: `end-obs-${idx}`,
        x: cursor + Math.round(width * 0.52),
        y: y - boxH,
        width: boxW,
        height: boxH,
        kind: boxKind,
        hp: boxKind === "crate" ? 2 : 1,
        maxHp: boxKind === "crate" ? 2 : 1,
        blocksPassage: true,
        dropKibble: true,
      });
    }

    // Friendly neighborhood rooftop cat who meows back when Mino passes or meows!
    if (idx % 7 === 2 && width >= 250) {
      catNpcs.push({
        id: `end-cat-${idx}`,
        name: ENDLESS_CAT_NAMES[idx % ENDLESS_CAT_NAMES.length],
        coatStyle: ENDLESS_COATS[idx % ENDLESS_COATS.length],
        x: cursor + Math.round(width * 0.3),
        y,
        facing: idx % 2 === 0 ? -1 : 1,
        resting: idx % 3 === 0,
      });
    }

    // Patrolling terrace dog on extra-wide roofs (with high escape bridge right above!)
    if (idx >= 6 && idx % 8 === 5 && width >= 330) {
      const minX = cursor + 65;
      const maxX = cursor + width - 65;
      dogs.push({
        id: `end-dog-${idx}`,
        name: "Bekçi",
        x: Math.round((minX + maxX) * 0.5),
        y,
        homeX: Math.round((minX + maxX) * 0.5),
        patrolMinX: minX,
        patrolMaxX: maxX,
        vx: 0,
        facing: -1,
        state: "patrol",
      });
      // Safe aerial bypass bridge above the dog so players can choose rooftop stealth or paw-swipe!
      platforms.push({
        id: `end-esc-${idx}`,
        x: cursor + 55,
        y: y - 78,
        width: width - 110,
        height: 16,
        kind: "bridge",
      });
    }

    if (idx % 3 === 1) {
      collectibles.push({
        id: `end-can-${idx}`,
        x: cursor + width * 0.62,
        y: y - 26,
        kind: "can",
        collected: false,
        bobOffset: idx * 1.1,
      });
    } else {
      collectibles.push({
        id: `end-k-${idx}-b`,
        x: cursor + width * 0.4,
        y: y - 42,
        kind: "kibble",
        collected: false,
        bobOffset: idx * 0.9,
      });
      collectibles.push({
        id: `end-k-${idx}-c`,
        x: cursor + width * 0.65,
        y: y - 42,
        kind: "kibble",
        collected: false,
        bobOffset: idx * 1.4,
      });
    }

    cursor += width;
  }

  return { platforms, collectibles, obstacles, catNpcs, dogs, nextX: cursor };
}
