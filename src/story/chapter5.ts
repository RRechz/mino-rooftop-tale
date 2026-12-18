import type { ChapterDefinition, Collectible, Platform, WindZone } from "../engine/types";

/**
 * Chapter 5: "Sıcak Pencere" (The Warm Window)
 * Dawn calm final ascent blending awnings, a gentle counterweight lift pair,
 * a sunlit skylight attic secret, a morning thermal updraft, and the poetic climax:
 * an irresistible row of gleaming Cat Cans right before the final leap home,
 * where Mino pauses at the glowing attic window and invites Sora inside.
 */
export function createChapter5(): ChapterDefinition {
  const platforms: Platform[] = [
    // Dawn starting terrace
    {
      id: "ch5-r1",
      x: -120,
      y: 420,
      width: 450,
      height: 430,
      kind: "roof",
      hasRailing: true,
      signText: "ŞAFAK",
      windowCols: 5,
      windowRows: 5,
    },
    // Gentle awning hop onto dawn catwalk
    {
      id: "ch5-awn1",
      x: 415,
      y: 390,
      width: 130,
      height: 22,
      kind: "awning",
      bounceFactor: 1.05,
    },
    {
      id: "ch5-b1",
      x: 625,
      y: 330,
      width: 155,
      height: 18,
      kind: "bridge",
    },
    // Supply terrace before Dawn Counterweight Hoist
    {
      id: "ch5-r2",
      x: 865,
      y: 320,
      width: 350,
      height: 530,
      kind: "roof",
      hasWaterTower: true,
      windowCols: 4,
      windowRows: 5,
    },
    // Dawn Counterweight Lift Pair (solvable solo & 2P co-op)
    {
      id: "ch5-lift-a",
      x: 1275,
      y: 270,
      width: 140,
      height: 22,
      kind: "lift",
      liftConfig: {
        restY: 270,
        loweredY: 410,
        triggerWeight: 56,
        linkedPlatformId: "ch5-lift-b",
      },
    },
    {
      id: "ch5-b-ret",
      x: 1422,
      y: 392,
      width: 46,
      height: 14,
      kind: "bridge",
    },
    {
      id: "ch5-lift-b",
      x: 1475,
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
    // Checkpoint 1: Dawn Overlook Balcony
    {
      id: "ch5-r3",
      x: 1680,
      y: 300,
      width: 400,
      height: 550,
      kind: "roof",
      hasRailing: true,
      signText: "FENER",
      windowCols: 5,
      windowRows: 6,
    },
    // Sunlit attic skylight + hidden memory room with zero-softlock escape
    {
      id: "ch5-r4a",
      x: 2155,
      y: 345,
      width: 150,
      height: 505,
      kind: "roof",
      windowCols: 2,
      windowRows: 5,
    },
    {
      id: "ch5-frag1",
      x: 2305,
      y: 345,
      width: 150,
      height: 22,
      kind: "fragile",
    },
    {
      id: "ch5-r4-secret",
      x: 2295,
      y: 480,
      width: 265,
      height: 370,
      kind: "roof",
      windowCols: 3,
      windowRows: 2,
    },
    {
      id: "ch5-b-esc",
      x: 2420,
      y: 440,
      width: 62,
      height: 14,
      kind: "bridge",
    },
    {
      id: "ch5-awn-esc",
      x: 2486,
      y: 405,
      width: 78,
      height: 20,
      kind: "awning",
      bounceFactor: 1.18,
    },
    // Terrace before morning thermal updraft
    {
      id: "ch5-r5",
      x: 2580,
      y: 355,
      width: 310,
      height: 495,
      kind: "roof",
      windowCols: 4,
      windowRows: 5,
    },
    // Safety / boost awning beneath the morning breeze
    {
      id: "ch5-awn2",
      x: 2985,
      y: 425,
      width: 130,
      height: 22,
      kind: "awning",
      bounceFactor: 1.1,
    },
    // High dawn crest overlooking the final feast roof
    {
      id: "ch5-r6",
      x: 3220,
      y: 265,
      width: 280,
      height: 585,
      kind: "roof",
      signText: "CH05",
      windowCols: 4,
      windowRows: 6,
    },
    {
      id: "ch5-b2",
      x: 3555,
      y: 310,
      width: 100,
      height: 18,
      kind: "bridge",
    },
    // Checkpoint 2 + The Poetic Final Feast Terrace right before the final gap home!
    {
      id: "ch5-r7-feast",
      x: 3695,
      y: 350,
      width: 415,
      height: 500,
      kind: "roof",
      hasRailing: true,
      windowCols: 5,
      windowRows: 5,
    },
    // Final Home Attic Window Roof (155px gap, +75px climb — requires staying light or burning!)
    {
      id: "ch5-r8-goal",
      x: 4265,
      y: 275,
      width: 460,
      height: 575,
      kind: "roof",
      hasRailing: true,
      signText: "EV",
      windowCols: 5,
      windowRows: 6,
    },
  ];

  const windZones: WindZone[] = [
    // Calm morning thermal updraft lifting light Mino toward the final skyline
    {
      id: "ch5-wind-up1",
      x: 2925,
      y: 145,
      width: 290,
      height: 315,
      forceX: 65,
      forceY: -2950,
    },
  ];

  const collectibles: Collectible[] = [
    // Dawn opening treats
    { id: "ch5-k1", x: 240, y: 375, kind: "kibble", collected: false, bobOffset: 0.2 },
    { id: "ch5-k2", x: 480, y: 335, kind: "kibble", collected: false, bobOffset: 0.8 },
    { id: "ch5-k3", x: 700, y: 288, kind: "kibble", collected: false, bobOffset: 1.4 },
    // Supply cans for Dawn Counterweight Hoist
    { id: "ch5-can1", x: 985, y: 293, kind: "can", collected: false, bobOffset: 0.4 },
    { id: "ch5-can2", x: 1065, y: 293, kind: "can", collected: false, bobOffset: 1.0 },
    { id: "ch5-k4", x: 1135, y: 283, kind: "kibble", collected: false, bobOffset: 1.6 },
    { id: "ch5-k5", x: 1178, y: 283, kind: "kibble", collected: false, bobOffset: 2.1 },
    // Lift rise reward
    { id: "ch5-k6", x: 1550, y: 298, kind: "kibble", collected: false, bobOffset: 0.7 },
    // Secret sunlit attic stash under ch5-frag1
    { id: "ch5-k-s1", x: 2332, y: 452, kind: "kibble", collected: false, bobOffset: 1.1 },
    { id: "ch5-can-s1", x: 2374, y: 451, kind: "can", collected: false, bobOffset: 1.7 },
    { id: "ch5-k-s2", x: 2412, y: 452, kind: "kibble", collected: false, bobOffset: 2.3 },
    // Morning breeze upward trail
    { id: "ch5-k7", x: 3045, y: 335, kind: "kibble", collected: false, bobOffset: 0.5 },
    { id: "ch5-k8", x: 3075, y: 260, kind: "kibble", collected: false, bobOffset: 1.2 },
    { id: "ch5-k9", x: 3150, y: 215, kind: "kibble", collected: false, bobOffset: 1.8 },
    // Irresistible row of Cat Cans right before the final leap home!
    { id: "ch5-can-feast-1", x: 3855, y: 323, kind: "can", collected: false, bobOffset: 0.3 },
    { id: "ch5-can-feast-2", x: 3915, y: 323, kind: "can", collected: false, bobOffset: 0.9 },
    { id: "ch5-can-feast-3", x: 3975, y: 323, kind: "can", collected: false, bobOffset: 1.5 },
    { id: "ch5-can-feast-4", x: 4035, y: 323, kind: "can", collected: false, bobOffset: 2.1 },
    // Gentle guiding kibble arc over the final gap to Home
    { id: "ch5-k-home1", x: 4165, y: 262, kind: "kibble", collected: false, bobOffset: 2.6 },
    { id: "ch5-k-home2", x: 4220, y: 244, kind: "kibble", collected: false, bobOffset: 3.1 },
  ];

  return {
    id: "ch5-warm-window",
    index: 5,
    code: "BÖLÜM 05 · SICAK PENCERE",
    title: "Sıcak Pencere",
    subtitle: "Yemek istiyorum. Ama eve ulaşmak için zıplamam gerek.",
    spawnX: 40,
    spawnY: 420,
    goalX: 4530,
    goalY: 275,
    platforms,
    windZones,
    collectibles,
    checkpoints: [
      { id: "ch5-cp-1", x: 1765, y: 300, activated: false, label: "Şafak Balkonu" },
      { id: "ch5-cp-2", x: 3745, y: 350, activated: false, label: "Son Çatı" },
    ],
    storyBeats: [
      {
        id: "ch5-beat-1",
        triggerX: 60,
        text: "Fırtına dindi. İlk şafak ışığı sessiz şehrin çatılarını gümüşe boyuyor.",
        durationSec: 4.8,
        triggered: false,
      },
      {
        id: "ch5-beat-2",
        triggerX: 900,
        text: "Son bir makara, son birkaç çatı... Yukarıdaki o tek sıcak pencere hâlâ bizi bekliyor.",
        durationSec: 5.0,
        triggered: false,
      },
      {
        id: "ch5-beat-3",
        triggerX: 1740,
        text: "Sora şafak balkonunda durup aşağı baktı; bu kadar yükseğe ilk kez çıkıyor.",
        durationSec: 5.0,
        triggered: false,
      },
      {
        id: "ch5-beat-4",
        triggerX: 2905,
        text: "Sabah rüzgârı usulca yükseliyor — hafif ol ve kendini göğe bırak.",
        durationSec: 4.8,
        triggered: false,
      },
      {
        id: "ch5-beat-5",
        triggerX: 3730,
        text: "Yemek istiyorum. Ama eve ulaşmak için zıplamam gerek.",
        durationSec: 5.6,
        triggered: false,
      },
      {
        id: "ch5-beat-6",
        triggerX: 4255,
        text: "Sıcak pencere nihayet önünde. Mino eşikte durdu ve Sora'yı içeri davet etti.",
        durationSec: 5.8,
        triggered: false,
      },
    ],
  };
}
