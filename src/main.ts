import "./style.css";
import { MinoGameEngine, type LoreEntry } from "./engine/gameLoop";
import { InputManager } from "./engine/input";
import { MenuFocusController } from "./engine/menuNav";
import { getCoatSwipeLabel, getWeightTier, getWeightTierLabel } from "./engine/physics";
import type { CoatStyle } from "./engine/types";
import { FirebaseRoomTransport } from "./net/firebaseRoom";
import { LanWebSocketTransport } from "./net/lanTransport";
import {
  buildCoopInviteLink,
  isPlayGamesBridgeAvailable,
  readInviteCodeFromUrl,
  shareRoomInvite,
} from "./net/playGamesBridge";
import { generateRoomCode } from "./net/protocol";
import {
  LocalSimulatedTransport,
  type MultiplayerTransport,
  type TransportKind,
} from "./net/transport";
import { FirebaseCloudSaveProvider } from "./save/firebaseSave";
import { SaveManager } from "./save/saveManager";
import { getChapterById, STORY_ARC, type ChapterOverview } from "./story/chapters";

interface TauriInvokeApi {
  invoke?: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

interface CoatOption {
  id: CoatStyle;
  label: string;
  unlockHint: string;
}

const COAT_CATALOG: readonly CoatOption[] = [
  { id: "tuxedo", label: "Smokin / Mino", unlockHint: "Başlangıç tüyü · Orta pati" },
  { id: "tabby", label: "Tekir", unlockHint: "Başlangıç tüyü · Güçlü pençe" },
  { id: "van", label: "Van (Cins)", unlockHint: "Başlangıç tüyü · Zarif pati" },
  { id: "calico-mono", label: "Alacalı / Sora", unlockHint: "Bölüm 01 tamamlanınca açılır" },
];

const VALID_COAT_IDS = new Set<CoatStyle>(["tuxedo", "calico-mono", "tabby", "van"]);

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing DOM element: #${id}`);
  return el as T;
}

function getTauriInvoke(): TauriInvokeApi["invoke"] | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    __TAURI_INTERNALS__?: TauriInvokeApi;
    __TAURI__?: { core?: TauriInvokeApi };
  };
  return win.__TAURI_INTERNALS__?.invoke ?? win.__TAURI__?.core?.invoke ?? null;
}

async function invokeTauri<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  const inv = getTauriInvoke();
  if (typeof inv !== "function") return null;
  try {
    return await inv<T>(cmd, args);
  } catch {
    return null;
  }
}

function isValidCoat(value: string | undefined): value is CoatStyle {
  return Boolean(value && VALID_COAT_IDS.has(value as CoatStyle));
}

function sanitizeRoomCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const clean = raw.trim().toUpperCase();
  return /^[A-Z0-9]{4,8}$/.test(clean) ? clean : null;
}

function registerPwaServiceWorker(): void {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  const win = window as unknown as {
    __TAURI__?: unknown;
    __TAURI_INTERNALS__?: unknown;
    MinoPlayGamesBridge?: unknown;
    MinoAndroidBridge?: unknown;
  };
  // Native Android WebView & Windows Tauri shells bundle offline assets natively
  if (
    win.__TAURI__ ||
    win.__TAURI_INTERNALS__ ||
    win.MinoPlayGamesBridge ||
    win.MinoAndroidBridge ||
    window.location.hostname === "appassets.androidplatform.net" ||
    window.location.hostname === "tauri.localhost"
  ) {
    return;
  }
  const { protocol, hostname } = window.location;
  const supportedOrigin =
    protocol === "https:" || hostname === "localhost" || hostname === "127.0.0.1";
  if (!supportedOrigin) return;

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // Ignore SW registration failures in private or restricted browser contexts
    });
  });
}

function resolveUnlockedCoats(
  completedChapters: readonly string[],
  endlessBestScore: number,
  existingUnlocked: readonly string[],
): CoatStyle[] {
  // Tuxedo, Tabby (strong Tekir claw) and Van (delicate pedigree paw) are selectable right away
  const unlocked = new Set<CoatStyle>(["tuxedo", "tabby", "van"]);
  for (const coat of existingUnlocked) {
    if (isValidCoat(coat)) unlocked.add(coat);
  }
  if (
    completedChapters.includes("ch1-silent-rooftops") ||
    completedChapters.length >= 1 ||
    endlessBestScore >= 250
  ) {
    unlocked.add("calico-mono");
  }
  for (const ch of STORY_ARC) {
    const reward = (ch as ChapterOverview & { chapterRewardCoat?: string }).chapterRewardCoat;
    if (completedChapters.includes(ch.id) && isValidCoat(reward)) {
      unlocked.add(reward);
    }
  }
  return Array.from(unlocked);
}

function getChapterOverview(chapterId: string): ChapterOverview {
  return STORY_ARC.find((c) => c.id === chapterId) ?? STORY_ARC[0];
}

function getNextPlayableChapter(currentChapterId: string): ChapterOverview | null {
  const idx = STORY_ARC.findIndex((c) => c.id === currentChapterId);
  if (idx < 0 || idx + 1 >= STORY_ARC.length) return null;
  const next = STORY_ARC[idx + 1];
  return next.playable ? next : null;
}

// DOM references
const canvas = byId<HTMLCanvasElement>("game-canvas");
const hudEl = byId<HTMLElement>("hud");
const weightFill = byId<HTMLElement>("weight-fill");
const weightPct = byId<HTMLElement>("weight-pct");
const weightTierEl = byId<HTMLElement>("weight-tier");
const livesPipsEl = byId<HTMLElement>("lives-pips");
const livesCountEl = byId<HTMLElement>("lives-count");
const healHintEl = byId<HTMLElement>("heal-hint");
const chapterBadge = byId<HTMLElement>("chapter-badge");
const chapterProgressWrap = byId<HTMLElement>("chapter-progress-wrap");
const chapterProgressFill = byId<HTMLElement>("chapter-progress-fill");
const chapterProgressPct = byId<HTMLElement>("chapter-progress-pct");
const comboPill = byId<HTMLElement>("combo-pill");
const gamepadPill = byId<HTMLElement>("gamepad-pill");
const coopPill = byId<HTMLElement>("coop-pill");
const savePill = byId<HTMLElement>("save-pill");
const treatCountEl = byId<HTMLElement>("treat-count");
const scoreReadout = byId<HTMLElement>("score-readout");
const ambientBtn = byId<HTMLButtonElement>("ambient-btn");
const muteBtn = byId<HTMLButtonElement>("mute-btn");
const muteIcon = byId<HTMLElement>("mute-icon");
const pauseBtn = byId<HTMLButtonElement>("pause-btn");
const storyCaptionEl = byId<HTMLElement>("story-caption");
const storyCaptionText = byId<HTMLElement>("story-caption-text");
const touchControlsEl = byId<HTMLElement>("touch-controls");
const touchDpadEl = byId<HTMLElement>("touch-dpad");
const touchLeftBtn = byId<HTMLButtonElement>("touch-left-btn");
const touchRightBtn = byId<HTMLButtonElement>("touch-right-btn");

const overlayEl = byId<HTMLElement>("overlay");
const overlayTitle = byId<HTMLElement>("overlay-title");
const overlaySubtitle = byId<HTMLElement>("overlay-subtitle");
const completionCardEl = byId<HTMLElement>("completion-card");
const completionRatingEl = byId<HTMLElement>("completion-rating");
const completionMetricsEl = byId<HTMLElement>("completion-metrics");
const resumeBanner = byId<HTMLElement>("resume-banner");
const resumeLabel = byId<HTMLElement>("resume-label");
const resumeDetail = byId<HTMLElement>("resume-detail");
const resumeBtn = byId<HTMLButtonElement>("resume-btn");
const chapterPickerEl = byId<HTMLElement>("chapter-picker");
const coatPickerEl = byId<HTMLElement>("coat-picker");
const startStoryBtn = byId<HTMLButtonElement>("start-story-btn");
const startStorySub = byId<HTMLElement>("start-story-sub");
const startEndlessBtn = byId<HTMLButtonElement>("start-endless-btn");
const startLocalCoopBtn = byId<HTMLButtonElement>("start-local-coop-btn");
const startCoopSub = byId<HTMLElement>("start-coop-sub");
const openOnlineBtn = byId<HTMLButtonElement>("open-online-btn");
const openJournalBtn = byId<HTMLButtonElement>("open-journal-btn");
const journalCountEl = byId<HTMLElement>("journal-count");
const journalPanel = byId<HTMLElement>("journal-panel");
const closeJournalBtn = byId<HTMLButtonElement>("close-journal-btn");
const journalListEl = byId<HTMLElement>("journal-list");

const LORE_STORAGE_KEY = "mino.loreJournal.v1";
const loreJournal: LoreEntry[] = loadLoreJournal();

function loadLoreJournal(): LoreEntry[] {
  try {
    const raw = localStorage.getItem(LORE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is LoreEntry =>
        Boolean(
          item &&
            typeof item.id === "string" &&
            typeof item.chapterId === "string" &&
            typeof item.title === "string" &&
            typeof item.text === "string",
        ),
    );
  } catch {
    return [];
  }
}

function recordLoreEntry(entry: LoreEntry): void {
  if (loreJournal.some((e) => e.id === entry.id)) return;
  loreJournal.push(entry);
  if (loreJournal.length > 80) {
    loreJournal.shift();
  }
  try {
    localStorage.setItem(LORE_STORAGE_KEY, JSON.stringify(loreJournal));
  } catch {
    // Ignore quota errors in private browsing
  }
  renderLoreJournal();
}

function renderLoreJournal(): void {
  journalCountEl.textContent = String(loreJournal.length);
  journalListEl.innerHTML = "";
  if (loreJournal.length === 0) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent =
      "Henüz not birikmedi. Çatılarda, bina içlerinde ve mahalle sohbetlerinde durup dinledikçe günlüğün dolacak.";
    journalListEl.appendChild(empty);
    return;
  }
  for (let i = loreJournal.length - 1; i >= 0; i--) {
    const entry = loreJournal[i];
    const item = document.createElement("article");
    item.className = "journal-item";
    const title = document.createElement("span");
    title.className = "journal-item-title";
    title.textContent = entry.title;
    const body = document.createElement("p");
    body.textContent = entry.text;
    item.append(title, body);
    journalListEl.appendChild(item);
  }
}

function renderCompletionReport(stats: {
  score: number;
  treats: number;
  comfortedHumans?: number;
  brokenObstacles?: number;
  lives?: number;
  maxLives?: number;
}): void {
  const lives = stats.lives ?? 9;
  const maxLives = stats.maxLives ?? 9;
  const comforted = stats.comfortedHumans ?? 0;
  const brokenObs = stats.brokenObstacles ?? 0;

  let stars = 1;
  if (stats.score >= 550 || stats.treats >= 12 || comforted >= 1) stars = 2;
  if (stats.score >= 950 && lives >= 7 && (comforted >= 1 || stats.treats >= 18)) stars = 3;

  completionRatingEl.textContent = `${"★".repeat(stars)}${"☆".repeat(3 - stars)}`;
  completionMetricsEl.innerHTML = "";

  const metrics: Array<[string, string]> = [
    ["Skor", String(stats.score)],
    ["Mama", `×${stats.treats}`],
    ["Can", `${lives}/${maxLives}`],
    ["Teselli", String(comforted)],
    ["Engel", String(brokenObs)],
  ];
  for (const [label, value] of metrics) {
    const chip = document.createElement("span");
    chip.className = "metric-chip tabular";
    const small = document.createElement("small");
    small.textContent = label;
    chip.append(small, document.createTextNode(value));
    completionMetricsEl.appendChild(chip);
  }
  completionCardEl.classList.remove("hidden");
}

const onlinePanel = byId<HTMLElement>("online-panel");
const closeOnlineBtn = byId<HTMLButtonElement>("close-online-btn");
const modeLocalBtn = byId<HTMLButtonElement>("mode-local-btn");
const modeLanBtn = byId<HTMLButtonElement>("mode-lan-btn");
const modeFirebaseBtn = byId<HTMLButtonElement>("mode-firebase-btn");
const lanConfigRow = byId<HTMLElement>("lan-config-row");
const lanUrlInput = byId<HTMLInputElement>("lan-url-input");
const lanIpHint = byId<HTMLElement>("lan-ip-hint");
const roomCodeInput = byId<HTMLInputElement>("room-code-input");
const hostRoomBtn = byId<HTMLButtonElement>("host-room-btn");
const joinRoomBtn = byId<HTMLButtonElement>("join-room-btn");
const shareInviteBtn = byId<HTMLButtonElement>("share-invite-btn");
const netStatus = byId<HTMLElement>("net-status");

const pendingSyncBadge = byId<HTMLElement>("pending-sync-badge");
const saveSyncStatus = byId<HTMLElement>("save-sync-status");
const exportSaveBtn = byId<HTMLButtonElement>("export-save-btn");
const importSaveBtn = byId<HTMLButtonElement>("import-save-btn");
const resetSaveBtn = byId<HTMLButtonElement>("reset-save-btn");
const importSaveDrawer = byId<HTMLElement>("import-save-drawer");
const importSaveInput = byId<HTMLTextAreaElement>("import-save-input");
const applyImportBtn = byId<HTMLButtonElement>("apply-import-btn");
const cancelImportBtn = byId<HTMLButtonElement>("cancel-import-btn");

const saveManager = new SaveManager(new FirebaseCloudSaveProvider());
let activeTransport: MultiplayerTransport | null = null;
let selectedTransportKind: TransportKind = "local-sim";
let saveFlashTimer: number | null = null;
let pendingNextChapterId: string | null = null;
let pendingGameOverRetry = false;
let lastRenderedLives = -1;
let lastBackTransitionAt = 0;
let tauriLanHintLoaded = false;
let touchDeviceDetected =
  typeof window !== "undefined" &&
  ((typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches) ||
    navigator.maxTouchPoints > 0);

function clearTouchInputs(): void {
  const keys: Array<"left" | "right" | "jump" | "burn" | "slam" | "meow" | "swipe"> = [
    "left",
    "right",
    "jump",
    "burn",
    "slam",
    "meow",
    "swipe",
  ];
  for (const key of keys) {
    input.setTouchButton(key, false);
  }
  touchLeftBtn.classList.remove("is-pressed");
  touchRightBtn.classList.remove("is-pressed");
  touchControlsEl.querySelectorAll(".is-pressed").forEach((el) => el.classList.remove("is-pressed"));
}

function syncTouchControlsVisibility(): void {
  const gameplayVisible =
    !hudEl.classList.contains("hidden") && overlayEl.classList.contains("hidden");
  const shouldShow = touchDeviceDetected && gameplayVisible;
  touchControlsEl.classList.toggle("hidden", !shouldShow);
  if (!shouldShow) {
    clearTouchInputs();
  }
}

const initialEnvelope = saveManager.getEnvelope();
const initialSavedChapter = getChapterOverview(initialEnvelope.state.story.chapterId);
let selectedChapterId = initialSavedChapter.playable ? initialSavedChapter.id : STORY_ARC[0].id;
const initialUnlocked = resolveUnlockedCoats(
  initialEnvelope.state.story.completedChapters,
  initialEnvelope.state.endlessBestScore,
  initialEnvelope.state.unlockedCoats,
);
let selectedCoat: CoatStyle =
  isValidCoat(initialEnvelope.state.selectedCoat) &&
  initialUnlocked.includes(initialEnvelope.state.selectedCoat)
    ? initialEnvelope.state.selectedCoat
    : "tuxedo";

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
    touchDeviceDetected = true;
    syncTouchControlsVisibility();
  },
});

const engine = new MinoGameEngine(
  canvas,
  input,
  {
    onHudUpdate: (hud) => {
      weightFill.style.transform = `scaleX(${Math.max(0.02, hud.weight / 100)})`;
      weightPct.textContent = `${hud.weight}%`;
      const tier = getWeightTier(hud.weight);
      weightTierEl.textContent = getWeightTierLabel(tier);
      chapterBadge.textContent = hud.chapterLabel;
      if (hud.chapterProgress !== null) {
        chapterProgressWrap.classList.remove("hidden");
        chapterProgressFill.style.transform = `scaleX(${hud.chapterProgress / 100})`;
        chapterProgressPct.textContent = `${hud.chapterProgress}%`;
      } else {
        chapterProgressWrap.classList.add("hidden");
      }
      if (hud.combo >= 2) {
        comboPill.textContent = `KOMBO ×${hud.combo}`;
        comboPill.classList.remove("hidden");
      } else {
        comboPill.classList.add("hidden");
      }
      treatCountEl.textContent = `× ${hud.treats}`;
      scoreReadout.textContent = `${hud.score}`;
      coopPill.classList.toggle("hidden", !hud.coopActive);

      // Update 9-lives pips only when count changes for zero DOM churn
      if (hud.lives !== lastRenderedLives) {
        lastRenderedLives = hud.lives;
        livesPipsEl.innerHTML = "";
        for (let i = 0; i < hud.maxLives; i++) {
          const pip = document.createElement("span");
          pip.className = i < hud.lives ? "life-pip" : "life-pip is-lost";
          livesPipsEl.appendChild(pip);
        }
        livesCountEl.textContent = `${hud.lives}/${hud.maxLives}`;
      }
      if (hud.lives < hud.maxLives && hud.healProgress > 0) {
        healHintEl.textContent = `+1 CAN %${hud.healProgress}`;
        healHintEl.classList.remove("hidden");
      } else {
        healHintEl.classList.add("hidden");
      }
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
      handleBackOrPauseAction();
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
      refreshAllMenuUi();
    },
    onChapterCompleted: (stats) => {
      const beforeUnlocked = new Set(
        resolveUnlockedCoats(
          saveManager.getEnvelope().state.story.completedChapters,
          saveManager.getEnvelope().state.endlessBestScore,
          saveManager.getEnvelope().state.unlockedCoats,
        ),
      );

      saveManager.updateState((draft) => {
        draft.story.chapterId = stats.chapterId;
        draft.story.checkpointId = null;
        draft.story.treats = stats.treats;
        draft.story.score = stats.score;
        if (!draft.story.completedChapters.includes(stats.chapterId)) {
          draft.story.completedChapters.push(stats.chapterId);
        }
        draft.unlockedCoats = resolveUnlockedCoats(
          draft.story.completedChapters,
          draft.endlessBestScore,
          draft.unlockedCoats,
        );
        return draft;
      });

      const afterUnlocked = saveManager.getEnvelope().state.unlockedCoats;
      const newlyUnlocked = COAT_CATALOG.filter(
        (c) => afterUnlocked.includes(c.id) && !beforeUnlocked.has(c.id),
      );
      const unlockText =
        newlyUnlocked.length > 0
          ? ` · Yeni tüy açıldı: ${newlyUnlocked.map((c) => c.label).join(", ")}`
          : "";

      const completedChapter = getChapterOverview(stats.chapterId);
      const nextPlayable = getNextPlayableChapter(stats.chapterId);
      const nextLabel = engine.getNextChapterLabel();

      if (nextPlayable) {
        pendingNextChapterId = nextPlayable.id;
        selectedChapterId = nextPlayable.id;
        overlayTitle.textContent = `${completedChapter.code} TAMAMLANDI`;
        overlaySubtitle.textContent = `Skor: ${stats.score} · Mama: ${stats.treats}${unlockText}`;
      } else if (nextLabel) {
        pendingNextChapterId = null;
        overlayTitle.textContent = `${completedChapter.code} TAMAMLANDI`;
        overlaySubtitle.textContent = `Mino sıcak ışığa ulaştı · Skor: ${stats.score} · Mama: ${stats.treats}${unlockText} · Sıradaki: ${nextLabel}`;
      } else {
        pendingNextChapterId = null;
        overlayTitle.textContent = "EVE HOŞ GELDİN, MİNO";
        overlaySubtitle.textContent = `Suskun şehirde son fener yandı · Skor: ${stats.score} · Mama: ${stats.treats}${unlockText}`;
      }

      renderCompletionReport(stats);
      overlayEl.classList.remove("hidden");
      syncTouchControlsVisibility();
      refreshAllMenuUi();
    },
    onLoreDiscovered: (entry) => {
      recordLoreEntry(entry);
    },
    onGameOver: (stats) => {
      pendingGameOverRetry = true;
      pendingNextChapterId = null;
      completionCardEl.classList.add("hidden");
      overlayTitle.textContent = "9 CAN BİTTİ";
      overlaySubtitle.textContent = `Skor: ${stats.score} · İpucu: Şişmanken kilo yakarak can yenileyebilirsin!`;
      overlayEl.classList.remove("hidden");
      syncTouchControlsVisibility();
      refreshAllMenuUi();
    },
  },
  {
    coatStyle: selectedCoat,
    chapterLoader: getChapterById,
  },
);

engine.setBestScore(initialEnvelope.state.endlessBestScore);

if (initialEnvelope.state.muted && !engine.sound.isMuted()) {
  engine.sound.toggleMute();
}
syncAudioButtons();

function syncAudioButtons(): void {
  const muted = engine.sound.isMuted();
  muteIcon.textContent = muted ? "×" : "♪";
  muteBtn.classList.toggle("is-active", muted);
  muteBtn.setAttribute("aria-pressed", String(muted));

  const ambientOn = engine.sound.isAmbientEnabled();
  ambientBtn.classList.toggle("is-active", ambientOn);
  ambientBtn.setAttribute("aria-pressed", String(ambientOn));
  ambientBtn.title = ambientOn ? "Ambiyans Açık" : "Ambiyans Kapalı";
}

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
    draft.selectedCoat = selectedCoat;
    draft.unlockedCoats = resolveUnlockedCoats(
      draft.story.completedChapters,
      draft.endlessBestScore,
      draft.unlockedCoats,
    );
    draft.muted = engine.sound.isMuted();
    return draft;
  });
}

function updateSelectedChapterLabels(): void {
  const ch = getChapterOverview(selectedChapterId);
  startStorySub.textContent = `${ch.code}: ${ch.title}`;
  startCoopSub.textContent = `Mino + Sora · ${ch.code}: ${ch.title}`;
}

function renderChapterPills(): void {
  const env = saveManager.getEnvelope();
  const completed = new Set(env.state.story.completedChapters);
  const currentOverview = getChapterOverview(selectedChapterId);
  if (!currentOverview.playable) {
    selectedChapterId = STORY_ARC.find((c) => c.playable)?.id ?? STORY_ARC[0].id;
  }

  chapterPickerEl.innerHTML = "";
  for (const ch of STORY_ARC) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "selector-pill";
    const isCompleted = completed.has(ch.id);
    const isSelected = ch.id === selectedChapterId;

    if (isSelected) btn.classList.add("is-selected");
    if (isCompleted) btn.classList.add("is-completed");
    btn.disabled = !ch.playable;
    btn.setAttribute("aria-pressed", String(isSelected));
    btn.title = ch.playable ? ch.premise : `Yakında — ${ch.premise}`;

    const num = String(ch.index).padStart(2, "0");
    const labelSpan = document.createElement("span");
    labelSpan.textContent = `${num} · ${ch.title}`;
    btn.appendChild(labelSpan);

    if (isCompleted) {
      const check = document.createElement("span");
      check.className = "pill-check";
      check.textContent = "✓";
      check.setAttribute("aria-hidden", "true");
      btn.appendChild(check);
    } else if (!ch.playable) {
      const lock = document.createElement("span");
      lock.className = "pill-lock";
      lock.textContent = "·";
      lock.setAttribute("aria-hidden", "true");
      btn.appendChild(lock);
    }

    btn.addEventListener("click", () => {
      if (!ch.playable) return;
      selectedChapterId = ch.id;
      pendingNextChapterId = null;
      updateSelectedChapterLabels();
      renderChapterPills();
      if (!engine.isRunning()) {
        engine.previewChapter(ch.id);
      }
    });

    chapterPickerEl.appendChild(btn);
  }

  updateSelectedChapterLabels();
}

function renderCoatPills(): void {
  const env = saveManager.getEnvelope();
  const unlocked = resolveUnlockedCoats(
    env.state.story.completedChapters,
    env.state.endlessBestScore,
    env.state.unlockedCoats,
  );
  if (!unlocked.includes(selectedCoat)) {
    selectedCoat = "tuxedo";
    engine.setCoatStyle(selectedCoat);
  }

  coatPickerEl.innerHTML = "";
  for (const coat of COAT_CATALOG) {
    const isUnlocked = unlocked.includes(coat.id);
    const isSelected = coat.id === selectedCoat;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "selector-pill";
    if (isSelected) btn.classList.add("is-selected");
    btn.disabled = !isUnlocked;
    btn.setAttribute("aria-pressed", String(isSelected));
    const swipeNote = getCoatSwipeLabel(coat.id);
    btn.title = isUnlocked
      ? `${coat.label} (${swipeNote}) — Seçili tüy stilini uygula`
      : `Kilitli: ${coat.unlockHint}`;

    const swatch = document.createElement("span");
    swatch.className = `coat-swatch swatch-${coat.id}`;
    swatch.setAttribute("aria-hidden", "true");
    btn.appendChild(swatch);

    const text = document.createElement("span");
    text.textContent = coat.label;
    btn.appendChild(text);

    if (!isUnlocked) {
      const lock = document.createElement("span");
      lock.className = "pill-lock";
      lock.textContent = "Kilitli";
      btn.appendChild(lock);
    }

    btn.addEventListener("click", () => {
      if (!isUnlocked) return;
      selectedCoat = coat.id;
      engine.setCoatStyle(coat.id);
      saveManager.updateState((draft) => {
        draft.selectedCoat = coat.id;
        draft.unlockedCoats = unlocked;
        return draft;
      });
      renderCoatPills();
      refreshResumeUi();
    });

    coatPickerEl.appendChild(btn);
  }
}

function refreshResumeUi(): void {
  const env = saveManager.getEnvelope();
  const pgText = isPlayGamesBridgeAvailable()
    ? "Play Games bağlı"
    : "Play Games köprüsü hazır (Android)";
  const cloudText = saveManager.isCloudConfigured()
    ? "Firebase Bulut Kayıt aktif"
    : "Yerel kayıt aktif · Firebase Bulut Kayıt .env ile açılır";
  saveSyncStatus.textContent = `${cloudText} · ${pgText} · Revizyon #${env.revision} (${env.lastPlatform})`;
  pendingSyncBadge.classList.toggle("hidden", !saveManager.hasPendingCloudSync());

  if (pendingGameOverRetry) {
    resumeBanner.classList.remove("hidden");
    resumeLabel.textContent = "9 canın tükendi";
    resumeDetail.textContent = "9 taze canla son kontrol noktasından tekrar dene.";
    resumeBtn.textContent = "Tekrar Dene";
    return;
  }

  if (pendingNextChapterId) {
    const nextCh = getChapterOverview(pendingNextChapterId);
    resumeBanner.classList.remove("hidden");
    resumeLabel.textContent = "Sıradaki bölüm hazır";
    resumeDetail.textContent = `${nextCh.code} · ${nextCh.title} — ${nextCh.premise}`;
    resumeBtn.textContent = "Sonraki Bölüm";
    return;
  }

  if (engine.isRunning() && engine.isPaused()) {
    resumeBanner.classList.remove("hidden");
    resumeLabel.textContent = "Oyun duraklatıldı";
    resumeDetail.textContent = `Aktif oturum · Skor ${engine.getStats().score}`;
    resumeBtn.textContent = "Oyuna Dön";
    return;
  }

  if (saveManager.hasResumableStory()) {
    const s = env.state.story;
    const savedChapter = getChapterOverview(s.chapterId);
    resumeBanner.classList.remove("hidden");
    resumeLabel.textContent = "Kaldığın yerden devam et";
    resumeDetail.textContent = `${savedChapter.code} (${savedChapter.title}) · ${s.checkpointId ? "Kontrol Noktası" : "Başlangıç"} · Ağırlık ${s.weight}% · Skor ${s.score} · Son cihaz: ${env.lastPlatform.toUpperCase()}`;
    resumeBtn.textContent = "Devam Et";
  } else {
    resumeBanner.classList.add("hidden");
  }
}

function refreshAllMenuUi(): void {
  renderChapterPills();
  renderCoatPills();
  refreshResumeUi();
}

function showGameplay(): void {
  pendingNextChapterId = null;
  pendingGameOverRetry = false;
  completionCardEl.classList.add("hidden");
  onlinePanel.classList.add("hidden");
  journalPanel.classList.add("hidden");
  importSaveDrawer.classList.add("hidden");
  overlayEl.classList.add("hidden");
  hudEl.classList.remove("hidden");
  menuFocus.reset();
  engine.sound.preload();
  syncTouchControlsVisibility();
}

function pauseActiveGame(): void {
  persistCurrentSession();
  pendingNextChapterId = null;
  completionCardEl.classList.add("hidden");
  engine.setPaused(true);
  overlayTitle.textContent = "DURAKLATILDI";
  overlaySubtitle.textContent = "İlerleme otomatik kaydedildi — başka cihazda devam etmeye hazır.";
  overlayEl.classList.remove("hidden");
  syncTouchControlsVisibility();
  refreshAllMenuUi();
}

function resumeActiveGame(): void {
  if (pendingGameOverRetry) {
    pendingGameOverRetry = false;
    const stats = engine.getStats();
    engine.startNew(engine.getMode(), {
      coop: engine.isCoopEnabled(),
      chapterId: engine.getMode() === "story" ? stats.chapterId : undefined,
      coatStyle: selectedCoat,
      resumeFrom:
        engine.getMode() === "story" && stats.checkpointId
          ? {
              checkpointId: stats.checkpointId,
              weight: 26,
              treats: stats.treats,
              score: stats.score,
            }
          : undefined,
    });
    showGameplay();
    return;
  }

  if (pendingNextChapterId) {
    const nextId = pendingNextChapterId;
    pendingNextChapterId = null;
    engine.startNew("story", {
      coop: engine.isCoopEnabled(),
      chapterId: nextId,
      coatStyle: selectedCoat,
    });
    showGameplay();
    return;
  }

  if (engine.isRunning() && engine.isPaused()) {
    engine.setPaused(false);
    showGameplay();
    return;
  }

  const s = saveManager.getEnvelope().state.story;
  const savedCh = getChapterOverview(s.chapterId);
  const targetId = savedCh.playable ? savedCh.id : STORY_ARC[0].id;
  activeTransport?.disconnect();
  activeTransport = null;
  engine.attachTransport(null);
  engine.startNew("story", {
    coop: false,
    chapterId: targetId,
    coatStyle: selectedCoat,
    resumeFrom: {
      checkpointId: s.checkpointId,
      weight: s.weight,
      treats: s.treats,
      score: s.score,
    },
  });
  showGameplay();
}

function handleBackOrPauseAction(): void {
  const now = performance.now();
  if (now - lastBackTransitionAt < 180) return;
  lastBackTransitionAt = now;

  if (!overlayEl.classList.contains("hidden")) {
    if (!importSaveDrawer.classList.contains("hidden")) {
      importSaveDrawer.classList.add("hidden");
      return;
    }
    if (!onlinePanel.classList.contains("hidden")) {
      onlinePanel.classList.add("hidden");
      menuFocus.reset();
      return;
    }
    if (!journalPanel.classList.contains("hidden")) {
      journalPanel.classList.add("hidden");
      menuFocus.reset();
      return;
    }
    if (engine.isRunning() && engine.isPaused()) {
      resumeActiveGame();
    }
    return;
  }

  if (engine.isRunning() && !engine.isPaused()) {
    pauseActiveGame();
  }
}

// Gamepad D-Pad + A/B and Keyboard overlay navigation
const MENU_FOCUS_SELECTOR =
  'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getMenuFocusItems(): HTMLElement[] {
  const scope = !onlinePanel.classList.contains("hidden") ? onlinePanel : overlayEl;
  return Array.from(scope.querySelectorAll<HTMLElement>(MENU_FOCUS_SELECTOR)).filter(
    (el) => !el.closest(".hidden"),
  );
}

const menuFocus = new MenuFocusController({
  getItems: () => getMenuFocusItems(),
  isActive: () => !overlayEl.classList.contains("hidden"),
  onBack: () => handleBackOrPauseAction(),
  focusClass: "gamepad-focus",
});

function processMenuNavigation(): void {
  const nav = input.sampleMenuNav();
  if (!overlayEl.classList.contains("hidden")) {
    const activeEl = document.activeElement as HTMLElement | null;
    const editingTextField =
      activeEl !== null &&
      (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA") &&
      input.getConnectedGamepadCount() === 0;

    if (editingTextField) {
      // Allow normal text editing (cursor arrows & Enter) while still supporting Escape to back out
      if (nav.back) {
        activeEl.blur();
        menuFocus.update({
          up: false,
          down: false,
          left: false,
          right: false,
          confirm: false,
          back: true,
        });
      }
    } else {
      menuFocus.update(nav);
    }
  } else {
    menuFocus.update({
      up: false,
      down: false,
      left: false,
      right: false,
      confirm: false,
      back: false,
    });
  }
}

function pollMenuNavigationLoop(): void {
  processMenuNavigation();
  requestAnimationFrame(pollMenuNavigationLoop);
}
requestAnimationFrame(pollMenuNavigationLoop);

// Online / LAN transport UI helpers
async function refreshTauriLanIpHint(): Promise<void> {
  if (tauriLanHintLoaded) return;
  const ips = await invokeTauri<string[]>("get_local_lan_ips");
  if (!ips || ips.length === 0) return;
  tauriLanHintLoaded = true;
  const primary = ips[0];
  lanIpHint.innerHTML = "";
  const prefix = document.createTextNode("Bu bilgisayarın LAN adresi: ");
  const code = document.createElement("code");
  code.textContent = `ws://${primary}:48910`;
  const suffix = document.createTextNode(" (sunucu: npm run lan-relay)");
  lanIpHint.append(prefix, code, suffix);
}

function setTransportMode(kind: TransportKind): void {
  selectedTransportKind = kind;
  modeLocalBtn.classList.toggle("is-selected", kind === "local-sim");
  modeLanBtn.classList.toggle("is-selected", kind === "lan");
  modeFirebaseBtn.classList.toggle("is-selected", kind === "firebase");
  lanConfigRow.classList.toggle("hidden", kind !== "lan");

  if (kind === "local-sim") {
    netStatus.textContent =
      "Durum: Yerel test odası hazır (sunucusuz çevrimdışı eş simülasyonu).";
  } else if (kind === "lan") {
    netStatus.textContent =
      "Durum: Aynı Wi-Fi LAN modu seçili. Relay adresini girip Oda Kur veya Katıl'a dokunun.";
    void refreshTauriLanIpHint();
  } else {
    const probe = new FirebaseRoomTransport();
    if (probe.isConfigured()) {
      netStatus.textContent =
        "Durum: Firebase WebRTC P2P hazır. Oda Kur veya arkadaşının koduyla Katıl'a dokun.";
    } else {
      netStatus.textContent =
        "Durum: Firebase RTDB yapılandırılmamış (.env içinde VITE_FIREBASE_API_KEY ve VITE_FIREBASE_DATABASE_URL gerekir). Yerel Test veya LAN modunu kullanabilirsiniz.";
    }
  }
}

function setRoomButtonsBusy(busy: boolean): void {
  hostRoomBtn.disabled = busy;
  joinRoomBtn.disabled = busy;
}

function createSelectedTransport(role: "host" | "guest"): MultiplayerTransport | null {
  if (selectedTransportKind === "local-sim") {
    return new LocalSimulatedTransport();
  }

  if (selectedTransportKind === "lan") {
    const relayUrl = lanUrlInput.value.trim() || "ws://localhost:48910";
    const transport = new LanWebSocketTransport(relayUrl, {
      onStatusChange: (connected, note) => {
        netStatus.textContent = note;
        if (connected && activeTransport === transport && role === "host" && engine.isRunning()) {
          engine.sendChapterSync();
        }
      },
    });
    return transport;
  }

  const fbTransport = new FirebaseRoomTransport(undefined, {
    onStateChange: (connected, note) => {
      netStatus.textContent = note;
      if (connected && activeTransport === fbTransport && role === "host" && engine.isRunning()) {
        engine.sendChapterSync();
      }
    },
  });
  if (!fbTransport.isConfigured()) {
    netStatus.textContent =
      "Firebase RTDB yapılandırılmamış (.env). Online WebRTC için VITE_FIREBASE_API_KEY ve VITE_FIREBASE_DATABASE_URL ekleyin veya LAN / Yerel Test seçin.";
    return null;
  }
  return fbTransport;
}

async function startMultiplayerSession(role: "host" | "guest"): Promise<void> {
  const transport = createSelectedTransport(role);
  if (!transport) return;

  setRoomButtonsBusy(true);
  activeTransport?.disconnect();
  activeTransport = transport;
  engine.attachTransport(transport);

  try {
    const rawCode = roomCodeInput.value.trim().toUpperCase();
    netStatus.textContent =
      role === "host" ? "Oda kuruluyor..." : `Odaya bağlanılıyor (${rawCode || "MINO01"})...`;

    const info =
      role === "host"
        ? await transport.hostRoom(rawCode || undefined)
        : await transport.joinRoom(rawCode || "MINO01");

    roomCodeInput.value = info.roomCode;
    netStatus.textContent =
      role === "host"
        ? `${info.note} · Davet linki: ${buildCoopInviteLink(info.roomCode)}`
        : info.note;

    engine.startNew("story", {
      coop: true,
      chapterId: selectedChapterId,
      coatStyle: selectedCoat,
    });
    showGameplay();
  } catch (err) {
    transport.disconnect();
    if (activeTransport === transport) {
      activeTransport = null;
      engine.attachTransport(null);
    }
    const msg = err instanceof Error ? err.message : "Oda bağlantısı kurulamadı.";
    netStatus.textContent = `Hata: ${msg}`;
  } finally {
    setRoomButtonsBusy(false);
  }
}

// Button handlers
resumeBtn.addEventListener("click", () => resumeActiveGame());

startStoryBtn.addEventListener("click", () => {
  activeTransport?.disconnect();
  activeTransport = null;
  engine.attachTransport(null);
  engine.startNew("story", {
    coop: false,
    chapterId: selectedChapterId,
    coatStyle: selectedCoat,
  });
  showGameplay();
});

startEndlessBtn.addEventListener("click", () => {
  activeTransport?.disconnect();
  activeTransport = null;
  engine.attachTransport(null);
  engine.startNew("endless", {
    coop: false,
    coatStyle: selectedCoat,
  });
  showGameplay();
});

startLocalCoopBtn.addEventListener("click", () => {
  activeTransport?.disconnect();
  activeTransport = null;
  engine.attachTransport(null);
  engine.startNew("story", {
    coop: true,
    chapterId: selectedChapterId,
    coatStyle: selectedCoat,
  });
  showGameplay();
});

openOnlineBtn.addEventListener("click", () => {
  journalPanel.classList.add("hidden");
  onlinePanel.classList.toggle("hidden");
  menuFocus.reset();
  if (!onlinePanel.classList.contains("hidden")) {
    openOnlineBtn.blur();
    refreshResumeUi();
    if (selectedTransportKind === "lan") {
      void refreshTauriLanIpHint();
    }
  }
});

closeOnlineBtn.addEventListener("click", () => {
  onlinePanel.classList.add("hidden");
  importSaveDrawer.classList.add("hidden");
  menuFocus.reset();
});

openJournalBtn.addEventListener("click", () => {
  onlinePanel.classList.add("hidden");
  journalPanel.classList.toggle("hidden");
  renderLoreJournal();
  menuFocus.reset();
});

closeJournalBtn.addEventListener("click", () => {
  journalPanel.classList.add("hidden");
  menuFocus.reset();
});
renderLoreJournal();

modeLocalBtn.addEventListener("click", () => setTransportMode("local-sim"));
modeLanBtn.addEventListener("click", () => setTransportMode("lan"));
modeFirebaseBtn.addEventListener("click", () => setTransportMode("firebase"));

hostRoomBtn.addEventListener("click", () => {
  void startMultiplayerSession("host");
});

joinRoomBtn.addEventListener("click", () => {
  void startMultiplayerSession("guest");
});

shareInviteBtn.addEventListener("click", async () => {
  const existing = sanitizeRoomCode(roomCodeInput.value);
  const code = existing ?? generateRoomCode();
  roomCodeInput.value = code;
  const result = await shareRoomInvite(code);
  netStatus.textContent = result.message;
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

importSaveBtn.addEventListener("click", () => {
  importSaveDrawer.classList.toggle("hidden");
  if (!importSaveDrawer.classList.contains("hidden")) {
    importSaveInput.focus();
  }
});

cancelImportBtn.addEventListener("click", () => {
  importSaveDrawer.classList.add("hidden");
  importSaveInput.value = "";
});

applyImportBtn.addEventListener("click", () => {
  const result = saveManager.importJson(importSaveInput.value);
  if (!result.ok) {
    saveSyncStatus.textContent = result.error ?? "Kayıt içe aktarılamadı.";
    return;
  }

  const state = result.envelope.state;
  engine.setBestScore(state.endlessBestScore);
  const unlocked = resolveUnlockedCoats(
    state.story.completedChapters,
    state.endlessBestScore,
    state.unlockedCoats,
  );
  if (isValidCoat(state.selectedCoat) && unlocked.includes(state.selectedCoat)) {
    selectedCoat = state.selectedCoat;
    engine.setCoatStyle(selectedCoat);
  }
  const importedChapter = getChapterOverview(state.story.chapterId);
  if (importedChapter.playable) {
    selectedChapterId = importedChapter.id;
  }
  if (state.muted !== engine.sound.isMuted()) {
    engine.sound.toggleMute();
    syncAudioButtons();
  }

  importSaveInput.value = "";
  importSaveDrawer.classList.add("hidden");
  flashSavedPill();
  refreshAllMenuUi();
  saveSyncStatus.textContent = `Kayıt içe aktarıldı ve birleştirildi (Revizyon #${result.envelope.revision}).`;
});

resetSaveBtn.addEventListener("click", () => {
  saveManager.reset();
  pendingNextChapterId = null;
  selectedChapterId = STORY_ARC[0].id;
  selectedCoat = "tuxedo";
  engine.setCoatStyle("tuxedo");
  if (!engine.isRunning()) {
    engine.previewChapter(selectedChapterId);
  }
  refreshAllMenuUi();
});

pauseBtn.addEventListener("click", () => pauseActiveGame());

ambientBtn.addEventListener("click", () => {
  engine.sound.toggleAmbient();
  syncAudioButtons();
});

muteBtn.addEventListener("click", () => {
  const muted = engine.sound.toggleMute();
  syncAudioButtons();
  saveManager.updateState((draft) => {
    draft.muted = muted;
    return draft;
  });
  refreshResumeUi();
});

function triggerLightHaptic(ms = 8): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(ms);
    }
  } catch {
    // Ignore haptic vibration errors on unsupported browsers
  }
}

// Slide-capable left D-pad: sliding your thumb left/right switches direction seamlessly without lifting!
let dpadPointerId: number | null = null;
function applyDpadFromClientX(clientX: number): void {
  const rect = touchDpadEl.getBoundingClientRect();
  const rel = clientX - rect.left;
  const goLeft = rel < rect.width * 0.5;
  input.setTouchButton("left", goLeft);
  input.setTouchButton("right", !goLeft);
  touchLeftBtn.classList.toggle("is-pressed", goLeft);
  touchRightBtn.classList.toggle("is-pressed", !goLeft);
}

function releaseDpad(): void {
  dpadPointerId = null;
  input.setTouchButton("left", false);
  input.setTouchButton("right", false);
  touchLeftBtn.classList.remove("is-pressed");
  touchRightBtn.classList.remove("is-pressed");
}

touchDpadEl.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  engine.sound.preload();
  dpadPointerId = e.pointerId;
  try {
    touchDpadEl.setPointerCapture(e.pointerId);
  } catch {
    // Ignore pointer capture errors
  }
  applyDpadFromClientX(e.clientX);
  triggerLightHaptic(6);
});

touchDpadEl.addEventListener("pointermove", (e) => {
  if (dpadPointerId !== e.pointerId) return;
  e.preventDefault();
  applyDpadFromClientX(e.clientX);
});

touchDpadEl.addEventListener("pointerup", (e) => {
  if (dpadPointerId !== e.pointerId) return;
  e.preventDefault();
  releaseDpad();
});

touchDpadEl.addEventListener("pointercancel", (e) => {
  if (dpadPointerId !== e.pointerId) return;
  e.preventDefault();
  releaseDpad();
});

touchDpadEl.addEventListener("lostpointercapture", () => {
  if (dpadPointerId !== null) releaseDpad();
});

// Wire multi-touch ergonomic right-arc action buttons (pointerId-safe + haptic feedback)
function bindTouchButton(
  id: string,
  key: "jump" | "burn" | "slam" | "meow" | "swipe",
  hapticMs = 8,
): void {
  const el = byId<HTMLButtonElement>(id);
  const activePointers = new Set<number>();

  const down = (e: PointerEvent) => {
    e.preventDefault();
    engine.sound.preload();
    activePointers.add(e.pointerId);
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors
    }
    el.classList.add("is-pressed");
    input.setTouchButton(key, true);
    triggerLightHaptic(hapticMs);
  };

  const release = (e: PointerEvent) => {
    e.preventDefault();
    activePointers.delete(e.pointerId);
    if (activePointers.size === 0) {
      el.classList.remove("is-pressed");
      input.setTouchButton(key, false);
    }
  };

  el.addEventListener("pointerdown", down);
  el.addEventListener("pointerup", release);
  el.addEventListener("pointercancel", release);
  el.addEventListener("lostpointercapture", () => {
    activePointers.clear();
    el.classList.remove("is-pressed");
    input.setTouchButton(key, false);
  });
}

bindTouchButton("touch-meow-btn", "meow", 7);
bindTouchButton("touch-swipe-btn", "swipe", 10);
bindTouchButton("touch-slam-btn", "slam", 10);
bindTouchButton("touch-burn-btn", "burn", 9);
bindTouchButton("touch-jump-btn", "jump", 10);

// Preload real audio samples on first user interaction anywhere in the window
window.addEventListener("pointerdown", () => engine.sound.preload(), { once: true, passive: true });
window.addEventListener("keydown", () => engine.sound.preload(), { once: true, passive: true });

// Seamless cross-device auto-save when closing tab, switching apps, or locking phone
window.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    persistCurrentSession();
  }
});
window.addEventListener("pagehide", () => persistCurrentSession());

// Native Android shell events (`MainActivity.kt` & `PlayGamesBridge.kt`)
window.addEventListener("mino:back", (ev) => {
  ev.preventDefault();
  handleBackOrPauseAction();
});

window.addEventListener("mino:invite", (ev) => {
  const detail = (ev as CustomEvent<{ roomCode?: string }>).detail;
  const code = sanitizeRoomCode(detail?.roomCode);
  if (!code) return;
  if (engine.isRunning() && !engine.isPaused()) {
    pauseActiveGame();
  }
  roomCodeInput.value = code;
  overlayEl.classList.remove("hidden");
  onlinePanel.classList.remove("hidden");
  netStatus.textContent = `Davet kodu algılandı: ${code}. Bağlantı modunu seçip Katıl'a dokunun.`;
  refreshResumeUi();
});

window.addEventListener("mino:playgames-auth", () => {
  refreshResumeUi();
});

// Native Windows Tauri v2 F11 borderless fullscreen shortcut &
// prevent double-activation between native button Enter click and MenuFocusController nav.confirm
window.addEventListener("keydown", (ev) => {
  if (ev.code === "F11" && getTauriInvoke()) {
    ev.preventDefault();
    void invokeTauri<boolean>("toggle_fullscreen");
    return;
  }

  if (ev.code === "Enter" && !overlayEl.classList.contains("hidden")) {
    const activeEl = document.activeElement as HTMLElement | null;
    if (activeEl && activeEl.tagName === "BUTTON" && overlayEl.contains(activeEl)) {
      ev.preventDefault();
      if (!ev.repeat) {
        const items = getMenuFocusItems();
        const activeIdx = items.indexOf(activeEl);
        if (activeIdx >= 0 && menuFocus.getFocusedItem() !== activeEl) {
          menuFocus.focusIndex(activeIdx);
        }
        processMenuNavigation();
      }
    }
  }
});

registerPwaServiceWorker();
setTransportMode("local-sim");
refreshAllMenuUi();

// Auto-fill invite code if opened via Play Games / share link (?room=XXXXXX)
const pendingInvite = readInviteCodeFromUrl();
if (pendingInvite) {
  roomCodeInput.value = pendingInvite;
  onlinePanel.classList.remove("hidden");
  netStatus.textContent = `Davet kodu algılandı: ${pendingInvite}. Modu seçip Katıl'a dokunarak hikayeye başla.`;
}
