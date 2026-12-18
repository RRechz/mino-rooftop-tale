import type { ChapterDefinition, Collectible, Platform, WindZone } from "../engine/types";

/**
 * Chapter 4: "Anten Sırtı" (Antenna Ridge)
 * Storm climax high above the silent city combining narrow rooftop antenna bridges,
 * tailwind surges, fierce headwind corridors, a dramatic storm updraft gorge,
 * bouncy awnings, and a fragile skylight shortcut while Sora's lantern guides the way.
 */
export function createChapter4(): ChapterDefinition {
  const platforms: Platform[] = [
    // Storm ridge launch roof
    {
      id: "ch4-r1",
      x: -120,
      y: 410,
      width: 430,
      height: 440,
      kind: "roof",
      hasRailing: true,
      signText: "ANTEN",
      windowCols: 5,
      windowRows: 5,
    },
    // Ascending high antenna catwalks aided by a storm tailwind
    {
      id: "ch4-b1",
      x: 390,
      y: 360,
      width: 155,
      height: 18,
      kind: "bridge",
    },
    {
      id: "ch4-b2",
      x: 630,
      y: 310,
      width: 155,
      height: 18,
      kind: "bridge",
    },
    // Storm supply tower before fierce crosswind
    {
      id: "ch4-r2",
      x: 895,
      y: 335,
      width: 370,
      height: 515,
      kind: "roof",
      hasWaterTower: true,
      windowCols: 4,
      windowRows: 5,
    },
    // Storm headwind antenna span (heavy cat anchors cleanly!)
    {
      id: "ch4-b3",
      x: 1340,
      y: 345,
      width: 175,
      height: 18,
      kind: "bridge",
    },
    {
      id: "ch4-r3",
      x: 1590,
      y: 350,
      width: 320,
      height: 500,
      kind: "roof",
      windowCols: 4,
      windowRows: 5,
    },
    // Checkpoint 1: Sheltered Radio Relay Roof
    {
      id: "ch4-r4",
      x: 1995,
      y: 335,
      width: 380,
      height: 515,
      kind: "roof",
      hasRailing: true,
      signText: "RADYO",
      windowCols: 5,
      windowRows: 5,
    },
    // High light-cat antenna bridge route over the skylight building
    {
      id: "ch4-b4",
      x: 2465,
      y: 265,
      width: 155,
      height: 18,
      kind: "bridge",
    },
    // Lower fragile skylight shortcut route + hidden storm cellar
    {
      id: "ch4-r5a",
      x: 2440,
      y: 375,
      width: 130,
      height: 475,
      kind: "roof",
      windowCols: 2,
      windowRows: 4,
    },
    {
      id: "ch4-frag1",
      x: 2570,
      y: 375,
      width: 145,
      height: 22,
      kind: "fragile",
    },
    {
      id: "ch4-r5-secret",
      x: 2555,
      y: 495,
      width: 245,
      height: 355,
      kind: "roof",
      windowCols: 3,
      windowRows: 2,
    },
    {
      id: "ch4-b-esc1",
      x: 2700,
      y: 452,
      width: 68,
      height: 14,
      kind: "bridge",
    },
    // Bouncy awning launching from skylight exit into the Storm Updraft Gorge
    {
      id: "ch4-awn1",
      x: 2775,
      y: 425,
      width: 115,
      height: 22,
      kind: "awning",
      bounceFactor: 1.1,
    },
    // Safety / super-bounce awning at base of Storm Updraft Gorge
    {
      id: "ch4-awn2",
      x: 2940,
      y: 430,
      width: 120,
      height: 22,
      kind: "awning",
      bounceFactor: 1.15,
    },
    // Checkpoint 2: Sora's Guiding Lantern Tower
    {
      id: "ch4-r6",
      x: 3115,
      y: 275,
      width: 410,
      height: 575,
      kind: "roof",
      hasRailing: true,
      signText: "FENER",
      windowCols: 5,
      windowRows: 6,
    },
    // Climax antenna bridge & bouncy canopy gauntlet
    {
      id: "ch4-b5",
      x: 3605,
      y: 275,
      width: 140,
      height: 18,
      kind: "bridge",
    },
    {
      id: "ch4-awn3",
      x: 3825,
      y: 330,
      width: 130,
      height: 22,
      kind: "awning",
      bounceFactor: 1.1,
    },
    {
      id: "ch4-b6",
      x: 4035,
      y: 275,
      width: 145,
      height: 18,
      kind: "bridge",
    },
    {
      id: "ch4-awn4",
      x: 4255,
      y: 320,
      width: 125,
      height: 22,
      kind: "awning",
      bounceFactor: 1.1,
    },
    // Chapter 4 Goal Roof (Storm's Edge)
    {
      id: "ch4-r7-goal",
      x: 4455,
      y: 265,
      width: 420,
      height: 585,
      kind: "roof",
      hasRailing: true,
      signText: "CH04",
      windowCols: 5,
      windowRows: 6,
    },
  ];

  const windZones: WindZone[] = [
    // Exhilarating tailwind surge over the first antenna catwalks
    {
      id: "ch4-wind-tail1",
      x: 560,
      y: 140,
      width: 400,
      height: 240,
      forceX: 410,
      forceY: 0,
    },
    // Fierce storm headwind across the central relay bridge
    {
      id: "ch4-wind-head1",
      x: 1290,
      y: 150,
      width: 610,
      height: 245,
      forceX: -595,
      forceY: 0,
    },
    // Storm updraft gorge lifting light Mino up to Sora's Lantern Tower
    {
      id: "ch4-wind-up1",
      x: 2795,
      y: 140,
      width: 315,
      height: 340,
      forceX: 75,
      forceY: -2950,
    },
    // Final ridge crosswind over the canopy gauntlet
    {
      id: "ch4-wind-head2",
      x: 3745,
      y: 130,
      width: 390,
      height: 250,
      forceX: -450,
      forceY: 0,
    },
  ];

  const collectibles: Collectible[] = [
    // Opening antenna climb
    { id: "ch4-k1", x: 240, y: 365, kind: "kibble", collected: false, bobOffset: 0.2 },
    { id: "ch4-k2", x: 465, y: 318, kind: "kibble", collected: false, bobOffset: 0.7 },
    { id: "ch4-k3", x: 705, y: 268, kind: "kibble", collected: false, bobOffset: 1.3 },
    { id: "ch4-k4", x: 830, y: 258, kind: "kibble", collected: false, bobOffset: 1.8 },
    // Supply tower cans before fierce headwind
    { id: "ch4-can1", x: 1030, y: 308, kind: "can", collected: false, bobOffset: 0.4 },
    { id: "ch4-can2", x: 1110, y: 308, kind: "can", collected: false, bobOffset: 1.1 },
    { id: "ch4-k5", x: 1180, y: 298, kind: "kibble", collected: false, bobOffset: 1.6 },
    { id: "ch4-k6", x: 1225, y: 298, kind: "kibble", collected: false, bobOffset: 2.2 },
    // Mid-headwind rewards & safety can
    { id: "ch4-k7", x: 1425, y: 304, kind: "kibble", collected: false, bobOffset: 0.9 },
    { id: "ch4-can3", x: 1665, y: 323, kind: "can", collected: false, bobOffset: 1.5 },
    { id: "ch4-k8", x: 1810, y: 308, kind: "kibble", collected: false, bobOffset: 2.0 },
    // Upper antenna route vs lower secret skylight cellar
    { id: "ch4-k9", x: 2540, y: 222, kind: "kibble", collected: false, bobOffset: 0.5 },
    { id: "ch4-k-s1", x: 2595, y: 468, kind: "kibble", collected: false, bobOffset: 1.0 },
    { id: "ch4-can-s1", x: 2640, y: 466, kind: "can", collected: false, bobOffset: 1.6 },
    { id: "ch4-k-s2", x: 2685, y: 468, kind: "kibble", collected: false, bobOffset: 2.1 },
    // Updraft gorge sky trail
    { id: "ch4-k10", x: 2945, y: 330, kind: "kibble", collected: false, bobOffset: 0.6 },
    { id: "ch4-k11", x: 2990, y: 250, kind: "kibble", collected: false, bobOffset: 1.2 },
    { id: "ch4-k12", x: 3060, y: 215, kind: "kibble", collected: false, bobOffset: 1.8 },
    // Optional can on Sora's Lantern Tower before final ridge
    { id: "ch4-can4", x: 3440, y: 248, kind: "can", collected: false, bobOffset: 0.8 },
    // Final storm gauntlet treats
    { id: "ch4-k13", x: 3675, y: 232, kind: "kibble", collected: false, bobOffset: 1.4 },
    { id: "ch4-k14", x: 3890, y: 270, kind: "kibble", collected: false, bobOffset: 2.0 },
    { id: "ch4-k15", x: 4108, y: 232, kind: "kibble", collected: false, bobOffset: 2.6 },
    { id: "ch4-k16", x: 4318, y: 262, kind: "kibble", collected: false, bobOffset: 3.1 },
  ];

  return {
    id: "ch4-antenna-ridge",
    index: 4,
    code: "BÖLÜM 04 · ANTEN SIRTI",
    title: "Anten Sırtı",
    subtitle: "Fırtına şiddetlense de tepedeki ışık sönmez.",
    spawnX: 40,
    spawnY: 410,
    goalX: 4695,
    goalY: 265,
    platforms,
    windZones,
    collectibles,
    checkpoints: [
      { id: "ch4-cp-1", x: 2070, y: 335, activated: false, label: "Radyo Rölesi" },
      { id: "ch4-cp-2", x: 3200, y: 275, activated: false, label: "Sora'nın Feneri" },
    ],
    storyBeats: [
      {
        id: "ch4-beat-1",
        triggerX: 60,
        text: "Fırtına anten tellerinde ıslık çalıyor — bulutların üstünde her adım önemli.",
        durationSec: 4.8,
        triggered: false,
      },
      {
        id: "ch4-beat-2",
        triggerX: 920,
        text: "Karşı rüzgâr tüm gücüyle vuruyor. Konservelerle ağırlaşıp fırtınaya kök sal.",
        durationSec: 5.2,
        triggered: false,
      },
      {
        id: "ch4-beat-3",
        triggerX: 2030,
        text: "Uzakta parlayan sıcak pencere bir an titredi... Fırtına dinmeden tepeye ulaşmalıyız.",
        durationSec: 5.2,
        triggered: false,
      },
      {
        id: "ch4-beat-4",
        triggerX: 3165,
        text: "Sora fenerini rüzgâra siper etti; titrek ışığı son anten sırtını gösteriyor.",
        durationSec: 5.0,
        triggered: false,
      },
      {
        id: "ch4-beat-5",
        triggerX: 4435,
        text: "Fırtına arkada kaldı. Bir sonraki çatı artık evin kıyısı.",
        durationSec: 4.8,
        triggered: false,
      },
    ],
  };
}
