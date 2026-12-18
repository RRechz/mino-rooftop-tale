import type { ChapterDefinition, Collectible, Platform } from "../engine/types";

export interface ChapterOverview {
  id: string;
  index: number;
  code: string;
  title: string;
  playable: boolean;
  premise: string;
}

/**
 * Stray-inspired environmental narrative arc across 5 atmospheric chapters.
 * Chapter 1 is fully playable in v0.1; Chapters 2-5 are documented in docs/02-story-and-chapters.md.
 */
export const STORY_ARC: ChapterOverview[] = [
  {
    id: "ch1-silent-rooftops",
    index: 1,
    code: "BÖLÜM 01",
    title: "Sessiz Çatılar",
    playable: true,
    premise:
      "Işıklar söndüğünde Mino yüksek çatılarda uyanır. Uzaktaki tek sıcak pencereye ulaşmak için açlığı ve ağırlığı dengelemelidir.",
  },
  {
    id: "ch2-rain-market",
    index: 2,
    code: "BÖLÜM 02",
    title: "Sisli Çarşı Üstü",
    playable: false,
    premise: "Terk edilmiş otomatlar, kaygan tenteler ve rüzgâr tünelleri — ağır olmak bazen rüzgâra karşı tek çaredir.",
  },
  {
    id: "ch3-glass-greenhouse",
    index: 3,
    code: "BÖLÜM 03",
    title: "Cam Sera Kulesi",
    playable: false,
    premise: "Çatlak cam kubbeler, ağırlıkla çalışan eski mekanik asansörler ve iki kedilik iş birliği bulmacaları.",
  },
  {
    id: "ch4-antenna-ridge",
    index: 4,
    code: "BÖLÜM 04",
    title: "Anten Sırtı",
    playable: false,
    premise: "Şehrin en yüksek antenleri arasında sinyali takip ederek kayıp evin yönünü bulma.",
  },
  {
    id: "ch5-warm-window",
    index: 5,
    code: "BÖLÜM 05",
    title: "Sıcak Pencere",
    playable: false,
    premise: "Son tırmanış, gece lambaları ve eve dönüş.",
  },
];

export function createChapter1(): ChapterDefinition {
  const platforms: Platform[] = [
    // Starting balcony roof
    { id: "r1", x: -120, y: 420, width: 470, height: 420, kind: "roof", hasRailing: true, windowCols: 5, windowRows: 5 },
    // Gentle intro leap
    { id: "r2", x: 430, y: 380, width: 320, height: 460, kind: "roof", signText: "MINO", windowCols: 4, windowRows: 5 },
    // Elevated pipe catwalk (easy when light, challenging when chonky)
    { id: "b1", x: 830, y: 315, width: 170, height: 18, kind: "bridge" },
    // Mid building with first Cat Can + checkpoint 1
    { id: "r3", x: 1065, y: 365, width: 390, height: 480, kind: "roof", hasRailing: true, windowCols: 5, windowRows: 5 },
    // Skylight building: main left deck + breakable fragile glass skylight + right deck
    { id: "r4a", x: 1550, y: 390, width: 210, height: 450, kind: "roof", windowCols: 2, windowRows: 4 },
    { id: "frag1", x: 1760, y: 390, width: 135, height: 22, kind: "fragile" },
    // Hidden lower attic floor underneath the fragile skylight with bonus Cat Can!
    { id: "r4-secret", x: 1720, y: 525, width: 280, height: 320, kind: "roof", windowCols: 3, windowRows: 2 },
    { id: "b-escape", x: 1920, y: 455, width: 110, height: 16, kind: "bridge" },
    { id: "r4b", x: 1895, y: 390, width: 240, height: 450, kind: "roof", windowCols: 3, windowRows: 4 },
    // Stepping ledges testing light vs heavy tradeoff (burn dash shines here!)
    { id: "r5", x: 2230, y: 340, width: 220, height: 500, kind: "roof", hasRailing: true, windowCols: 3, windowRows: 5 },
    { id: "b2", x: 2535, y: 285, width: 150, height: 18, kind: "bridge" },
    // Checkpoint 2 tower
    { id: "r6", x: 2770, y: 335, width: 360, height: 510, kind: "roof", signText: "CH01", windowCols: 4, windowRows: 5 },
    // Final sprint gap with tempting kibble arc
    { id: "r7", x: 3235, y: 375, width: 260, height: 470, kind: "roof", windowCols: 3, windowRows: 4 },
    { id: "r8-goal", x: 3590, y: 330, width: 460, height: 520, kind: "roof", hasRailing: true, windowCols: 5, windowRows: 5 },
  ];

  const collectibles: Collectible[] = [
    // Arc between r1 and r2
    { id: "k1", x: 250, y: 375, kind: "kibble", collected: false, bobOffset: 0.1 },
    { id: "k2", x: 350, y: 335, kind: "kibble", collected: false, bobOffset: 0.7 },
    { id: "k3", x: 405, y: 325, kind: "kibble", collected: false, bobOffset: 1.3 },
    { id: "k4", x: 560, y: 335, kind: "kibble", collected: false, bobOffset: 1.9 },
    // High route reward on bridge b1
    { id: "k5", x: 880, y: 272, kind: "kibble", collected: false, bobOffset: 2.3 },
    { id: "k6", x: 945, y: 272, kind: "kibble", collected: false, bobOffset: 2.8 },
    // Cat Can on r3 (classic concept-sheet moment right before fragile skylight!)
    { id: "can1", x: 1295, y: 338, kind: "can", collected: false, bobOffset: 0.4 },
    { id: "k7", x: 1620, y: 345, kind: "kibble", collected: false, bobOffset: 1.1 },
    { id: "k8", x: 1685, y: 345, kind: "kibble", collected: false, bobOffset: 1.7 },
    // Secret cellar Cat Can under frag1!
    { id: "can2", x: 1830, y: 495, kind: "can", collected: false, bobOffset: 2.1 },
    { id: "k9", x: 1780, y: 498, kind: "kibble", collected: false, bobOffset: 0.9 },
    { id: "k10", x: 1880, y: 498, kind: "kibble", collected: false, bobOffset: 1.5 },
    // Tempting treats before elevated ridge
    { id: "k11", x: 2310, y: 295, kind: "kibble", collected: false, bobOffset: 0.3 },
    { id: "k12", x: 2375, y: 295, kind: "kibble", collected: false, bobOffset: 0.9 },
    { id: "k13", x: 2605, y: 242, kind: "kibble", collected: false, bobOffset: 1.8 },
    // Final Cat Can before Home window
    { id: "can3", x: 3360, y: 348, kind: "can", collected: false, bobOffset: 2.5 },
    { id: "k14", x: 3495, y: 295, kind: "kibble", collected: false, bobOffset: 3.0 },
    { id: "k15", x: 3550, y: 285, kind: "kibble", collected: false, bobOffset: 3.4 },
  ];

  return {
    id: "ch1-silent-rooftops",
    index: 1,
    code: "BÖLÜM 01 · SESSİZ ÇATILAR",
    title: "Sessiz Çatılar",
    subtitle: "Yemek istiyorum. Ama o zaman zıplayamıyorum.",
    spawnX: 40,
    spawnY: 420,
    goalX: 3860,
    goalY: 330,
    platforms,
    collectibles,
    checkpoints: [
      { id: "cp-1", x: 1135, y: 365, activated: false, label: "Su Kulesi Terası" },
      { id: "cp-2", x: 2850, y: 335, activated: false, label: "Anten Köprüsü" },
    ],
    storyBeats: [
      {
        id: "beat-1",
        triggerX: 60,
        text: "Şehir sustuğundan beri sadece çatılardaki eski fenerler yanıyor...",
        durationSec: 4.8,
        triggered: false,
      },
      {
        id: "beat-2",
        triggerX: 1120,
        text: "Sıcak bir konserve kokusu. Tok kalmak güzel — ama ağırlaşınca zıplamak zorlaşır.",
        durationSec: 5.2,
        triggered: false,
      },
      {
        id: "beat-3",
        triggerX: 1620,
        text: "İpucu: Ağırken (%68+) veya S/↓ ile sert düşerek çatlak camları kırabilirsin.",
        durationSec: 5.2,
        triggered: false,
      },
      {
        id: "beat-4",
        triggerX: 2240,
        text: "Çok mu ağırlaştın? Shift (veya B/○) ile hızlıca enerji yakıp hafifleyebilirsin.",
        durationSec: 5.0,
        triggered: false,
      },
      {
        id: "beat-5",
        triggerX: 3560,
        text: "İşte orada... Uzaktan seçilen tek sıcak çatı penceresi.",
        durationSec: 5.0,
        triggered: false,
      },
    ],
  };
}

/**
 * Generates clean procedural rooftops for Endless Mode while preserving
 * the exact rhythm and weight risk-reward balance of Story Mode.
 */
export function generateEndlessSegment(
  startX: number,
  seedIndex: number,
): { platforms: Platform[]; collectibles: Collectible[]; nextX: number } {
  const platforms: Platform[] = [];
  const collectibles: Collectible[] = [];
  let cursor = startX;

  for (let i = 0; i < 6; i++) {
    const idx = seedIndex + i;
    const gap = 82 + ((idx * 37) % 72);
    const width = 220 + ((idx * 53) % 210);
    const y = 320 + ((idx * 47) % 110);
    cursor += gap;

    platforms.push({
      id: `end-r-${idx}`,
      x: cursor,
      y,
      width,
      height: 520,
      kind: "roof",
      hasRailing: idx % 2 === 0,
      signText: idx % 4 === 0 ? "MINO" : undefined,
      windowCols: Math.max(2, Math.floor((width - 36) / 36)),
      windowRows: 5,
    });

    // Kibble arc over gap
    collectibles.push({
      id: `end-k-${idx}-a`,
      x: cursor - gap * 0.5,
      y: y - 55,
      kind: "kibble",
      collected: false,
      bobOffset: idx * 0.6,
    });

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

  return { platforms, collectibles, nextX: cursor };
}
