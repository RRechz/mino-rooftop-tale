import type { ChapterDefinition, Collectible, Platform } from "../engine/types";

/**
 * Chapter 3: "Cam Sera Kulesi" (Glass Greenhouse Tower)
 * Features paired counterweight lifts (`linkedPlatformId`) tuned for BOTH 1P solo
 * (eat to lower Lift A, then burn/leap across rising Lift B) and 2P Co-op
 * (heavy Mino anchors Lift A while light Sora leaps across Lift B),
 * fragile greenhouse glass roofs with secret lower rooms, and the owner's old lantern sketch.
 */
export function createChapter3(): ChapterDefinition {
  const platforms: Platform[] = [
    // Greenhouse entry terrace
    {
      id: "ch3-r1",
      x: -120,
      y: 420,
      width: 450,
      height: 430,
      kind: "roof",
      hasRailing: true,
      signText: "SERA",
      windowCols: 5,
      windowRows: 5,
    },
    // First greenhouse glass roof + secret lower botanical room
    {
      id: "ch3-frag1",
      x: 395,
      y: 365,
      width: 155,
      height: 22,
      kind: "fragile",
    },
    {
      id: "ch3-r1-secret",
      x: 380,
      y: 485,
      width: 260,
      height: 365,
      kind: "roof",
      windowCols: 3,
      windowRows: 2,
    },
    {
      id: "ch3-b-esc1",
      x: 495,
      y: 435,
      width: 65,
      height: 14,
      kind: "bridge",
    },
    {
      id: "ch3-awn-esc1",
      x: 565,
      y: 382,
      width: 76,
      height: 20,
      kind: "awning",
      bounceFactor: 1.18,
    },
    // Supply terrace before Counterweight Pair 1
    {
      id: "ch3-r2",
      x: 650,
      y: 320,
      width: 390,
      height: 530,
      kind: "roof",
      hasRailing: true,
      windowCols: 5,
      windowRows: 5,
    },
    // Counterweight Lift Pair 1: Entrance Conservatory Pulley
    // Heavy cat (>=56%) lowers ch3-lift-1a (270 -> 410), raising ch3-lift-1b (455 -> 315)!
    {
      id: "ch3-lift-1a",
      x: 1095,
      y: 270,
      width: 135,
      height: 22,
      kind: "lift",
      liftConfig: {
        restY: 270,
        loweredY: 410,
        triggerWeight: 56,
        linkedPlatformId: "ch3-lift-1b",
      },
    },
    // Slim recovery bridge between Lift 1A & 1B so solo players can reset easily
    {
      id: "ch3-b-ret1",
      x: 1236,
      y: 392,
      width: 48,
      height: 14,
      kind: "bridge",
    },
    {
      id: "ch3-lift-1b",
      x: 1290,
      y: 455,
      width: 140,
      height: 22,
      kind: "lift",
      liftConfig: {
        restY: 455,
        loweredY: 595,
        triggerWeight: 82,
      },
    },
    // Checkpoint 1: Upper Glass Dome Balcony (y=300: 155px above resting Lift 1B -> requires counterweight!)
    {
      id: "ch3-r3",
      x: 1490,
      y: 300,
      width: 420,
      height: 550,
      kind: "roof",
      hasRailing: true,
      signText: "KULE",
      windowCols: 5,
      windowRows: 6,
    },
    // Double greenhouse glass span over secret botanical terrarium
    {
      id: "ch3-frag2",
      x: 1965,
      y: 315,
      width: 150,
      height: 22,
      kind: "fragile",
    },
    {
      id: "ch3-frag3",
      x: 2175,
      y: 340,
      width: 150,
      height: 22,
      kind: "fragile",
    },
    {
      id: "ch3-r-terrarium",
      x: 1960,
      y: 475,
      width: 485,
      height: 375,
      kind: "roof",
      windowCols: 5,
      windowRows: 2,
    },
    {
      id: "ch3-b-esc2",
      x: 2285,
      y: 432,
      width: 72,
      height: 14,
      kind: "bridge",
    },
    {
      id: "ch3-awn-esc2",
      x: 2365,
      y: 380,
      width: 82,
      height: 20,
      kind: "awning",
      bounceFactor: 1.18,
    },
    // Checkpoint 2: Owner's Old Lantern Sketch Terrace + supply cans for Pair 2
    {
      id: "ch3-r4",
      x: 2470,
      y: 320,
      width: 420,
      height: 530,
      kind: "roof",
      hasRailing: true,
      hasWaterTower: true,
      windowCols: 5,
      windowRows: 5,
    },
    // Counterweight Lift Pair 2: Great Conservatory Hoist
    // Heavy cat (>=58%) lowers ch3-lift-2a (270 -> 410), raising ch3-lift-2b (455 -> 315)!
    {
      id: "ch3-lift-2a",
      x: 2950,
      y: 270,
      width: 140,
      height: 22,
      kind: "lift",
      liftConfig: {
        restY: 270,
        loweredY: 410,
        triggerWeight: 58,
        linkedPlatformId: "ch3-lift-2b",
      },
    },
    // Bonus lower glass shelf reachable from lowered Lift 2A with zero-softlock awning return
    {
      id: "ch3-ledge-bonus",
      x: 2910,
      y: 490,
      width: 135,
      height: 18,
      kind: "ledge",
    },
    {
      id: "ch3-awn-bonus",
      x: 3055,
      y: 472,
      width: 90,
      height: 20,
      kind: "awning",
      bounceFactor: 1.15,
    },
    {
      id: "ch3-lift-2b",
      x: 3155,
      y: 455,
      width: 145,
      height: 22,
      kind: "lift",
      liftConfig: {
        restY: 455,
        loweredY: 595,
        triggerWeight: 84,
      },
    },
    // Upper Greenhouse Dome Crest (y=300: 155px above resting Lift 2B -> requires counterweight!)
    {
      id: "ch3-r5",
      x: 3360,
      y: 300,
      width: 345,
      height: 550,
      kind: "roof",
      signText: "CH03",
      windowCols: 4,
      windowRows: 6,
    },
    // Final glass catwalk & fragile arch with safety awning below
    {
      id: "ch3-b-sky",
      x: 3780,
      y: 270,
      width: 155,
      height: 18,
      kind: "bridge",
    },
    {
      id: "ch3-frag4",
      x: 4005,
      y: 280,
      width: 110,
      height: 22,
      kind: "fragile",
    },
    {
      id: "ch3-awn-fin",
      x: 4015,
      y: 338,
      width: 96,
      height: 20,
      kind: "awning",
      bounceFactor: 1.12,
    },
    // Chapter 3 Goal Roof
    {
      id: "ch3-r6-goal",
      x: 4180,
      y: 280,
      width: 410,
      height: 570,
      kind: "roof",
      hasRailing: true,
      windowCols: 5,
      windowRows: 6,
    },
  ];

  const collectibles: Collectible[] = [
    // Entry terrace & first glass arch
    { id: "ch3-k1", x: 240, y: 375, kind: "kibble", collected: false, bobOffset: 0.2 },
    { id: "ch3-k2", x: 465, y: 325, kind: "kibble", collected: false, bobOffset: 0.8 },
    // Secret room under ch3-frag1
    { id: "ch3-can-s1", x: 445, y: 456, kind: "can", collected: false, bobOffset: 1.3 },
    { id: "ch3-k3", x: 408, y: 458, kind: "kibble", collected: false, bobOffset: 1.9 },
    // Supply cans before Counterweight Pair 1
    { id: "ch3-can1", x: 770, y: 293, kind: "can", collected: false, bobOffset: 0.4 },
    { id: "ch3-can2", x: 845, y: 293, kind: "can", collected: false, bobOffset: 1.0 },
    { id: "ch3-k4", x: 915, y: 282, kind: "kibble", collected: false, bobOffset: 1.5 },
    { id: "ch3-k5", x: 965, y: 282, kind: "kibble", collected: false, bobOffset: 2.1 },
    // Guiding treats above Lift 1B rise path
    { id: "ch3-k6", x: 1365, y: 300, kind: "kibble", collected: false, bobOffset: 0.7 },
    { id: "ch3-k7", x: 1455, y: 258, kind: "kibble", collected: false, bobOffset: 1.4 },
    // Glass bridge treats + hidden terrarium stash
    { id: "ch3-k8", x: 2040, y: 272, kind: "kibble", collected: false, bobOffset: 2.0 },
    { id: "ch3-k9", x: 2250, y: 298, kind: "kibble", collected: false, bobOffset: 2.5 },
    { id: "ch3-k-s3", x: 2045, y: 448, kind: "kibble", collected: false, bobOffset: 0.6 },
    { id: "ch3-can-s2", x: 2115, y: 446, kind: "can", collected: false, bobOffset: 1.2 },
    { id: "ch3-k-s4", x: 2205, y: 448, kind: "kibble", collected: false, bobOffset: 1.8 },
    // Supply cans on Checkpoint 2 roof before Counterweight Pair 2
    { id: "ch3-can3", x: 2670, y: 293, kind: "can", collected: false, bobOffset: 0.5 },
    { id: "ch3-can4", x: 2745, y: 293, kind: "can", collected: false, bobOffset: 1.1 },
    { id: "ch3-k10", x: 2815, y: 284, kind: "kibble", collected: false, bobOffset: 1.7 },
    { id: "ch3-k11", x: 2855, y: 284, kind: "kibble", collected: false, bobOffset: 2.3 },
    // Secret lower shelf bonus can under Lift 2A
    { id: "ch3-can-bonus", x: 2975, y: 466, kind: "can", collected: false, bobOffset: 2.8 },
    // Guiding treats above Lift 2B & final sky bridge
    { id: "ch3-k12", x: 3240, y: 295, kind: "kibble", collected: false, bobOffset: 0.9 },
    { id: "ch3-k13", x: 3855, y: 228, kind: "kibble", collected: false, bobOffset: 1.6 },
    { id: "ch3-k14", x: 4060, y: 238, kind: "kibble", collected: false, bobOffset: 2.2 },
  ];

  return {
    id: "ch3-glass-greenhouse",
    index: 3,
    code: "BÖLÜM 03 · CAM SERA KULESİ",
    title: "Cam Sera Kulesi",
    subtitle: "Bir kedi aşağı basar, diğeri yıldızlara yükselir.",
    spawnX: 40,
    spawnY: 420,
    goalX: 4410,
    goalY: 280,
    platforms,
    collectibles,
    checkpoints: [
      { id: "ch3-cp-1", x: 1585, y: 300, activated: false, label: "Cam Kubbe Balkonu" },
      { id: "ch3-cp-2", x: 2545, y: 320, activated: false, label: "Fener Eskizi Terası" },
    ],
    storyBeats: [
      {
        id: "ch3-beat-1",
        triggerX: 60,
        text: "Eski cam seranın kubbeleri sisle kaplı — her adımın yankısı aşağıda duyuluyor.",
        durationSec: 4.8,
        triggered: false,
      },
      {
        id: "ch3-beat-2",
        triggerX: 730,
        text: "Paslı makaralar ağırlıkla çalışır: İlk platformu bastır, yükselen diğerine hızla geç.",
        durationSec: 5.4,
        triggered: false,
      },
      {
        id: "ch3-beat-3",
        triggerX: 1565,
        text: "Sora karşı halattan tırmanırken seranın camları ay ışığını kırıyor.",
        durationSec: 4.8,
        triggered: false,
      },
      {
        id: "ch3-beat-4",
        triggerX: 2510,
        text: "Kırık saksıların arasında eski bir fener eskizi duruyor — sahibinin çizgileri hâlâ taze.",
        durationSec: 5.2,
        triggered: false,
      },
      {
        id: "ch3-beat-5",
        triggerX: 3750,
        text: "Seranın ötesinde anten sırtı yükseliyor; sıcak pencere artık çok daha yakın.",
        durationSec: 5.0,
        triggered: false,
      },
    ],
  };
}
