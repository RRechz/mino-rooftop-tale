import "./style.css";
import { MinoGameEngine } from "./engine/gameLoop";
import { InputManager } from "./engine/input";
import { getWeightTier, getWeightTierLabel } from "./engine/physics";
import { buildCoopInviteLink, isPlayGamesBridgeAvailable, readInviteCodeFromUrl } from "./net/playGamesBridge";
import { LocalSimulatedTransport, type MultiplayerTransport } from "./net/transport";
import { FirebaseCloudSaveProvider } from "./save/firebaseSave";
import { SaveManager } from "./save/saveManager";

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing DOM element: #${id}`);
  return el as T;
}

const canvas = byId<HTMLCanvasElement>("game-canvas");
const hudEl = byId<HTMLElement>("hud");
const weightFill = byId<HTMLElement>("weight-fill");
const weightPct = byId<HTMLElement>("weight-pct");
const weightTierEl = byId<HTMLElement>("weight-tier");
const chapterBadge = byId<HTMLElement>("chapter-badge");
const gamepadPill = byId<HTMLElement>("gamepad-pill");
const coopPill = byId<HTMLElement>("coop-pill");
const savePill = byId<HTMLElement>("save-pill");
const treatCountEl = byId<HTMLElement>("treat-count");
const scoreReadout = byId<HTMLElement>("score-readout");
const muteBtn = byId<HTMLButtonElement>("mute-btn");
const muteIcon = byId<HTMLElement>("mute-icon");
const pauseBtn = byId<HTMLButtonElement>("pause-btn");
const storyCaptionEl = byId<HTMLElement>("story-caption");
const storyCaptionText = byId<HTMLElement>("story-caption-text");
const touchControlsEl = byId<HTMLElement>("touch-controls");

const overlayEl = byId<HTMLElement>("overlay");
const overlayTitle = byId<HTMLElement>("overlay-title");
const overlaySubtitle = byId<HTMLElement>("overlay-subtitle");
const resumeBanner = byId<HTMLElement>("resume-banner");
const resumeLabel = byId<HTMLElement>("resume-label");
const resumeDetail = byId<HTMLElement>("resume-detail");
const resumeBtn = byId<HTMLButtonElement>("resume-btn");
const startStoryBtn = byId<HTMLButtonElement>("start-story-btn");
const startEndlessBtn = byId<HTMLButtonElement>("start-endless-btn");
const startLocalCoopBtn = byId<HTMLButtonElement>("start-local-coop-btn");
const openOnlineBtn = byId<HTMLButtonElement>("open-online-btn");

const onlinePanel = byId<HTMLElement>("online-panel");
const closeOnlineBtn = byId<HTMLButtonElement>("close-online-btn");
const roomCodeInput = byId<HTMLInputElement>("room-code-input");
const hostRoomBtn = byId<HTMLButtonElement>("host-room-btn");
const joinRoomBtn = byId<HTMLButtonElement>("join-room-btn");
const netStatus = byId<HTMLElement>("net-status");
const saveSyncStatus = byId<HTMLElement>("save-sync-status");
const exportSaveBtn = byId<HTMLButtonElement>("export-save-btn");
const resetSaveBtn = byId<HTMLButtonElement>("reset-save-btn");

const saveManager = new SaveManager(new FirebaseCloudSaveProvider());
let activeTransport: MultiplayerTransport | null = null;
let saveFlashTimer: number | null = null;

function flashSavedPill(): void {
  savePill.classList.remove("hidden");
  if (saveFlashTimer !== null) window.clearTimeout(saveFlashTimer);
  saveFlashTimer = window.setTimeout(() => savePill.classList.add("hidden"), 2000);
}

const input = new InputManager({
  onGamepadChange: (count) => {
    if (count > 0) {
      gamepadPill.textContent = count > 1 ? `GAMEPAD ×${count}` : "GAMEPAD";
      gamepadPill.classList.remove("hidden");
    } else {
      gamepadPill.classList.add("hidden");
    }
  },
  onTouchDetected: () => {
    touchControlsEl.classList.remove("hidden");
  },
});

const engine = new MinoGameEngine(canvas, input, {
  onHudUpdate: (hud) => {
    weightFill.style.width = `${hud.weight}%`;
    weightPct.textContent = `${hud.weight}%`;
    const tier = getWeightTier(hud.weight);
    weightTierEl.textContent = getWeightTierLabel(tier);
    chapterBadge.textContent = hud.chapterLabel;
    treatCountEl.textContent = `× ${hud.treats}`;
    scoreReadout.textContent = `${hud.score}`;
    coopPill.classList.toggle("hidden", !hud.coopActive);
  },
  onCaption: (text) => {
    if (!text) {
      storyCaptionEl.classList.add("hidden");
      return;
    }
    storyCaptionText.textContent = text;
    storyCaptionEl.classList.remove("hidden");
  },
  onPauseRequest: () => {
    if (!engine.isRunning()) return;
    if (engine.isPaused()) {
      resumeActiveGame();
    } else {
      pauseActiveGame();
    }
  },
  onCheckpointReached: (stats, cats) => {
    const p1 = cats[0];
    saveManager.updateState((draft) => {
      draft.story.chapterId = stats.chapterId;
      draft.story.checkpointId = stats.checkpointId;
      draft.story.weight = Math.round(p1?.weight ?? draft.story.weight);
      draft.story.treats = stats.treats;
      draft.story.score = stats.score;
      return draft;
    });
    flashSavedPill();
    refreshResumeUi();
  },
  onChapterCompleted: (stats) => {
    saveManager.updateState((draft) => {
      draft.story.chapterId = stats.chapterId;
      draft.story.checkpointId = null;
      draft.story.treats = stats.treats;
      draft.story.score = stats.score;
      if (!draft.story.completedChapters.includes(stats.chapterId)) {
        draft.story.completedChapters.push(stats.chapterId);
      }
      return draft;
    });
    overlayTitle.textContent = "BÖLÜM 01 TAMAMLANDI";
    overlaySubtitle.textContent = `Mino sıcak pencereye ulaştı · Skor: ${stats.score} · Mama: ${stats.treats}`;
    overlayEl.classList.remove("hidden");
    refreshResumeUi();
  },
});

engine.setBestScore(saveManager.getEnvelope().state.endlessBestScore);

function persistCurrentSession(): void {
  if (!engine.isRunning()) return;
  const stats = engine.getStats();
  const p1 = engine.getCats()[0];
  saveManager.updateState((draft) => {
    if (engine.getMode() === "story") {
      draft.story.chapterId = stats.chapterId;
      draft.story.checkpointId = stats.checkpointId;
      draft.story.weight = Math.round(p1?.weight ?? draft.story.weight);
      draft.story.treats = stats.treats;
      draft.story.score = stats.score;
    } else {
      draft.endlessBestScore = Math.max(draft.endlessBestScore, stats.bestScore);
    }
    draft.muted = engine.sound.isMuted();
    return draft;
  });
}

function refreshResumeUi(): void {
  const env = saveManager.getEnvelope();
  const pgText = isPlayGamesBridgeAvailable() ? "Play Games bağlı" : "Play Games köprüsü hazır (Android)";
  const cloudText = saveManager.isCloudConfigured()
    ? "Firebase Bulut Kayıt aktif"
    : "Yerel kayıt aktif · Firebase Bulut Kayıt .env ile açılır";
  saveSyncStatus.textContent = `${cloudText} · ${pgText} · Revizyon #${env.revision} (${env.lastPlatform})`;

  if (engine.isRunning() && engine.isPaused()) {
    resumeBanner.classList.remove("hidden");
    resumeLabel.textContent = "Oyun duraklatıldı";
    resumeDetail.textContent = `Aktif oturum · Skor ${engine.getStats().score}`;
    resumeBtn.textContent = "Oyuna Dön";
    return;
  }

  if (saveManager.hasResumableStory()) {
    const s = env.state.story;
    resumeBanner.classList.remove("hidden");
    resumeLabel.textContent = "Kaldığın yerden devam et";
    resumeDetail.textContent = `Bölüm 1 · ${s.checkpointId ? "Kontrol Noktası" : "Başlangıç"} · Ağırlık ${s.weight}% · Skor ${s.score} · Son cihaz: ${env.lastPlatform.toUpperCase()}`;
    resumeBtn.textContent = "Devam Et";
  } else {
    resumeBanner.classList.add("hidden");
  }
}

function showGameplay(): void {
  overlayEl.classList.add("hidden");
  hudEl.classList.remove("hidden");
}

function pauseActiveGame(): void {
  persistCurrentSession();
  engine.setPaused(true);
  overlayTitle.textContent = "DURAKLATILDI";
  overlaySubtitle.textContent = "İlerleme otomatik kaydedildi — başka cihazda devam etmeye hazır.";
  overlayEl.classList.remove("hidden");
  refreshResumeUi();
}

function resumeActiveGame(): void {
  if (engine.isRunning() && engine.isPaused()) {
    engine.setPaused(false);
    showGameplay();
    return;
  }
  const s = saveManager.getEnvelope().state.story;
  engine.attachTransport(null);
  engine.startNew("story", {
    coop: false,
    resumeFrom: {
      checkpointId: s.checkpointId,
      weight: s.weight,
      treats: s.treats,
      score: s.score,
    },
  });
  showGameplay();
}

// Button handlers
resumeBtn.addEventListener("click", () => resumeActiveGame());

startStoryBtn.addEventListener("click", () => {
  activeTransport?.disconnect();
  activeTransport = null;
  engine.attachTransport(null);
  engine.startNew("story", { coop: false });
  showGameplay();
});

startEndlessBtn.addEventListener("click", () => {
  activeTransport?.disconnect();
  activeTransport = null;
  engine.attachTransport(null);
  engine.startNew("endless", { coop: false });
  showGameplay();
});

startLocalCoopBtn.addEventListener("click", () => {
  activeTransport?.disconnect();
  activeTransport = null;
  engine.attachTransport(null);
  engine.startNew("story", { coop: true });
  showGameplay();
});

openOnlineBtn.addEventListener("click", () => {
  onlinePanel.classList.toggle("hidden");
  refreshResumeUi();
});

closeOnlineBtn.addEventListener("click", () => {
  onlinePanel.classList.add("hidden");
});

hostRoomBtn.addEventListener("click", async () => {
  activeTransport?.disconnect();
  activeTransport = new LocalSimulatedTransport();
  const info = await activeTransport.hostRoom(roomCodeInput.value);
  roomCodeInput.value = info.roomCode;
  netStatus.textContent = `${info.note} · Davet linki: ${buildCoopInviteLink(info.roomCode)}`;
  engine.attachTransport(activeTransport);
  engine.startNew("story", { coop: true });
  showGameplay();
});

joinRoomBtn.addEventListener("click", async () => {
  activeTransport?.disconnect();
  activeTransport = new LocalSimulatedTransport();
  const info = await activeTransport.joinRoom(roomCodeInput.value || "MINO01");
  roomCodeInput.value = info.roomCode;
  netStatus.textContent = info.note;
  engine.attachTransport(activeTransport);
  engine.startNew("story", { coop: true });
  showGameplay();
});

exportSaveBtn.addEventListener("click", async () => {
  persistCurrentSession();
  const json = saveManager.exportJson();
  try {
    await navigator.clipboard.writeText(json);
    saveSyncStatus.textContent = "Kayıt JSON panoya kopyalandı.";
  } catch {
    saveSyncStatus.textContent = `Kayıt hazır (${json.length} bayt).`;
  }
});

resetSaveBtn.addEventListener("click", () => {
  saveManager.reset();
  refreshResumeUi();
});

pauseBtn.addEventListener("click", () => pauseActiveGame());

muteBtn.addEventListener("click", () => {
  const muted = engine.sound.toggleMute();
  muteIcon.textContent = muted ? "×" : "♪";
});

// Wire touch control buttons
function bindTouchButton(id: string, key: "left" | "right" | "jump" | "burn"): void {
  const el = byId<HTMLButtonElement>(id);
  const down = (e: Event) => {
    e.preventDefault();
    input.setTouchButton(key, true);
  };
  const up = (e: Event) => {
    e.preventDefault();
    input.setTouchButton(key, false);
  };
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  el.addEventListener("pointerleave", up);
}

bindTouchButton("touch-left-btn", "left");
bindTouchButton("touch-right-btn", "right");
bindTouchButton("touch-jump-btn", "jump");
bindTouchButton("touch-burn-btn", "burn");

// Seamless cross-device auto-save when closing tab, switching apps, or locking phone
window.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    persistCurrentSession();
  }
});
window.addEventListener("pagehide", () => persistCurrentSession());

// Auto-fill invite code if opened via Play Games / share link (?room=XXXXXX)
const pendingInvite = readInviteCodeFromUrl();
if (pendingInvite) {
  roomCodeInput.value = pendingInvite;
  onlinePanel.classList.remove("hidden");
  netStatus.textContent = `Davet kodu algılandı: ${pendingInvite}. Katıl'a dokunarak hikayeye başla.`;
}

refreshResumeUi();
