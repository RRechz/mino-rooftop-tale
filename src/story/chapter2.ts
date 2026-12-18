import type { ChapterDefinition, Collectible, Platform, WindZone } from "../engine/types";

/**
 * Chapter 2: "Sisli Çarşı Üstü" (Above the Misty Market)
 * Introduces market canopy awnings (bounce), headwind corridors (heavy cat >=68% resists wind),
 * and warm chimney updrafts (light cat soars), plus a hidden skylight storeroom and Sora's first gift.
 */
export function createChapter2(): ChapterDefinition {
  const platforms: Platform[] = [
    // Starting market terrace
    {
      id: "ch2-r1",
      x: -120,
      y: 420,
      width: 460,
      height: 430,
      kind: "roof",
      hasRailing: true,
      signText: "PAZAR",
      windowCols: 5,
      windowRows: 5,
    },
    // First bouncy market canopy + optional high treat bridge
    {
      id: "ch2-awn1",
      x: 420,
      y: 430,
      width: 135,
      height: 22,
      kind: "awning",
      bounceFactor: 1.0,
    },
    {
      id: "ch2-b1",
      x: 560,
      y: 300,
      width: 120,
      height: 16,
      kind: "bridge",
    },
    // Mid-market roof with water tower
    {
      id: "ch2-r2",
      x: 635,
      y: 365,
      width: 320,
      height: 485,
      kind: "roof",
      hasWaterTower: true,
      windowCols: 4,
      windowRows: 5,
    },
    // Second canopy leading up to Checkpoint 1
    {
      id: "ch2-awn2",
      x: 1035,
      y: 395,
      width: 130,
      height: 22,
      kind: "awning",
      bounceFactor: 1.05,
    },
    // Checkpoint 1: Abandoned kibble vending terrace right before headwind corridor
    {
      id: "ch2-r3",
      x: 1245,
      y: 350,
      width: 400,
      height: 500,
      kind: "roof",
      hasRailing: true,
      signText: "OTOMAT",
      windowCols: 5,
      windowRows: 5,
    },
    // Headwind market corridor deck (heavy cat strides through effortlessly)
    {
      id: "ch2-r4",
      x: 1720,
      y: 355,
      width: 470,
      height: 495,
      kind: "roof",
      windowCols: 6,
      windowRows: 5,
    },
    // Sheltered alley roof leading into fragile market skylight
    {
      id: "ch2-r5",
      x: 2275,
      y: 375,
      width: 170,
      height: 475,
      kind: "roof",
      windowCols: 2,
      windowRows: 4,
    },
    {
      id: "ch2-frag1",
      x: 2445,
      y: 375,
      width: 165,
      height: 22,
      kind: "fragile",
    },
    // Hidden lower market storeroom beneath skylight (zero-softlock bridge + awning exit)
    {
      id: "ch2-r5-secret",
      x: 2430,
      y: 495,
      width: 275,
      height: 355,
      kind: "roof",
      windowCols: 3,
      windowRows: 2,
    },
    {
      id: "ch2-b-escape",
      x: 2560,
      y: 455,
      width: 65,
      height: 14,
      kind: "bridge",
    },
    {
      id: "ch2-awn-escape",
      x: 2628,
      y: 425,
      width: 78,
      height: 20,
      kind: "awning",
      bounceFactor: 1.18,
    },
    // Checkpoint 2: Market lantern roof where Sora leaves half a can
    {
      id: "ch2-r6",
      x: 2710,
      y: 375,
      width: 390,
      height: 475,
      kind: "roof",
      hasRailing: true,
      signText: "SORA",
      windowCols: 5,
      windowRows: 5,
    },
    // Safety / boost awning at the base of the warm steam-vent updraft
    {
      id: "ch2-awn3",
      x: 3180,
      y: 435,
      width: 135,
      height: 22,
      kind: "awning",
      bounceFactor: 1.05,
    },
    // High market overpass reached via updraft (light cat) or slam super-bounce
    {
      id: "ch2-r7",
      x: 3390,
      y: 265,
      width: 310,
      height: 585,
      kind: "roof",
      signText: "CH02",
      windowCols: 4,
      windowRows: 6,
    },
    // Final breezy awning glide toward the warm window
    {
      id: "ch2-awn4",
      x: 3785,
      y: 365,
      width: 135,
      height: 22,
      kind: "awning",
      bounceFactor: 1.08,
    },
    {
      id: "ch2-b2",
      x: 3965,
      y: 315,
      width: 105,
      height: 18,
      kind: "bridge",
    },
    // Chapter 2 Goal Roof
    {
      id: "ch2-r8-goal",
      x: 4135,
      y: 310,
      width: 420,
      height: 540,
      kind: "roof",
      hasRailing: true,
      windowCols: 5,
      windowRows: 5,
    },
  ];

  const windZones: WindZone[] = [
    // Strong market alley headwind — eating cans (>=68%) lets Mino push steadily through!
    {
      id: "ch2-wind-head1",
      x: 1690,
      y: 170,
      width: 520,
      height: 230,
      forceX: -590,
      forceY: 0,
    },
    // Warm chimney steam updraft — light Mino soars effortlessly to the upper market overpass
    {
      id: "ch2-wind-up1",
      x: 3125,
      y: 165,
      width: 260,
      height: 305,
      forceX: 55,
      forceY: -2950,
    },
    // High-rooftop crosswind gust before final awnings
    {
      id: "ch2-wind-head2",
      x: 3715,
      y: 150,
      width: 325,
      height: 250,
      forceX: -460,
      forceY: 0,
    },
  ];

  const collectibles: Collectible[] = [
    // Intro treats & high awning reward
    { id: "ch2-k1", x: 245, y: 375, kind: "kibble", collected: false, bobOffset: 0.2 },
    { id: "ch2-k2", x: 488, y: 350, kind: "kibble", collected: false, bobOffset: 0.8 },
    { id: "ch2-k3", x: 600, y: 258, kind: "kibble", collected: false, bobOffset: 1.4 },
    { id: "ch2-k4", x: 648, y: 258, kind: "kibble", collected: false, bobOffset: 1.9 },
    { id: "ch2-k5", x: 785, y: 322, kind: "kibble", collected: false, bobOffset: 2.3 },
    { id: "ch2-k6", x: 1100, y: 318, kind: "kibble", collected: false, bobOffset: 2.7 },
    // Vending terrace feast right before headwind corridor (guarantees >=68% heavy)
    { id: "ch2-can1", x: 1470, y: 323, kind: "can", collected: false, bobOffset: 0.4 },
    { id: "ch2-can2", x: 1540, y: 323, kind: "can", collected: false, bobOffset: 1.1 },
    { id: "ch2-k7", x: 1595, y: 315, kind: "kibble", collected: false, bobOffset: 1.6 },
    { id: "ch2-k8", x: 1630, y: 315, kind: "kibble", collected: false, bobOffset: 2.1 },
    // Extra can at wind corridor entrance + mid-corridor treats
    { id: "ch2-can3", x: 1795, y: 328, kind: "can", collected: false, bobOffset: 0.6 },
    { id: "ch2-k9", x: 1965, y: 315, kind: "kibble", collected: false, bobOffset: 1.3 },
    { id: "ch2-k10", x: 2075, y: 315, kind: "kibble", collected: false, bobOffset: 2.0 },
    // Secret market storeroom stash under ch2-frag1
    { id: "ch2-k-s1", x: 2475, y: 468, kind: "kibble", collected: false, bobOffset: 0.5 },
    { id: "ch2-can-secret", x: 2520, y: 466, kind: "can", collected: false, bobOffset: 1.2 },
    { id: "ch2-k-s2", x: 2562, y: 468, kind: "kibble", collected: false, bobOffset: 1.8 },
    // Sora's half-can trust gift on Checkpoint 2 roof
    { id: "ch2-can-sora", x: 2985, y: 348, kind: "can", collected: false, bobOffset: 0.9 },
    // Updraft column trail guiding upward flight
    { id: "ch2-k11", x: 3240, y: 345, kind: "kibble", collected: false, bobOffset: 0.3 },
    { id: "ch2-k12", x: 3255, y: 275, kind: "kibble", collected: false, bobOffset: 1.0 },
    { id: "ch2-k13", x: 3325, y: 225, kind: "kibble", collected: false, bobOffset: 1.7 },
    // Final sprint treats
    { id: "ch2-k14", x: 3560, y: 222, kind: "kibble", collected: false, bobOffset: 2.4 },
    { id: "ch2-k15", x: 3855, y: 290, kind: "kibble", collected: false, bobOffset: 2.9 },
    { id: "ch2-k16", x: 4018, y: 272, kind: "kibble", collected: false, bobOffset: 3.3 },
  ];

  return {
    id: "ch2-rain-market",
    index: 2,
    code: "BÖLÜM 02 · SİSLİ ÇARŞI ÜSTÜ",
    title: "Sisli Çarşı Üstü",
    subtitle: "Rüzgâra dayanmak için ağırlaş, yükselmek için hafif kal.",
    spawnX: 40,
    spawnY: 420,
    goalX: 4375,
    goalY: 310,
    platforms,
    windZones,
    collectibles,
    checkpoints: [
      { id: "ch2-cp-1", x: 1320, y: 350, activated: false, label: "Eski Otomat Terası" },
      { id: "ch2-cp-2", x: 2790, y: 375, activated: false, label: "Çarşı Feneri" },
    ],
    storyBeats: [
      {
        id: "ch2-beat-1",
        triggerX: 60,
        text: "Sisli çarşının üstü sessiz — eski tenteler hâlâ zıplayacak kadar gergin.",
        durationSec: 4.8,
        triggered: false,
      },
      {
        id: "ch2-beat-2",
        triggerX: 1290,
        text: "İleride sert bir rüzgâr koridoru uğulduyor. Ağırlaşırsan (%68+) rüzgâr seni savuramaz.",
        durationSec: 5.2,
        triggered: false,
      },
      {
        id: "ch2-beat-3",
        triggerX: 2285,
        text: "Ağır adımlar fırtınayı yardı — ilerideki çatlak camın altında unutulmuş bir çarşı kileri var.",
        durationSec: 5.0,
        triggered: false,
      },
      {
        id: "ch2-beat-4",
        triggerX: 2770,
        text: "Sokak kedisi Sora buraya yarım bir konserve bırakmış... Artık bu çatılarda yalnız değilsin.",
        durationSec: 5.2,
        triggered: false,
      },
      {
        id: "ch2-beat-5",
        triggerX: 3105,
        text: "Sıcak baca buharı göğe yükseliyor. Enerji yakıp hafiflersen rüzgâr seni yukarı taşır.",
        durationSec: 5.0,
        triggered: false,
      },
    ],
  };
}
