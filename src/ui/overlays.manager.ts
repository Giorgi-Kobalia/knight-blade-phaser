import Phaser from "phaser";
import { DEPTH, type GameMode } from "../constants";
import type { SoundManager } from "../systems/sound.manager";
import { createText, uiFont } from "../utils/text.helper";
import {
  getViewCenterX,
  getViewHeight,
  getViewWidth,
} from "../utils/viewport.helper";

export interface OverlaysCallbacks {
  onStartGame: (mode: GameMode) => void;
  onResume: () => void;
  onRestart: (autoStart: boolean, mode?: GameMode) => void;
  onToggleSfx: () => void;
  onToggleBgm: () => void;
  onToggleFullscreen: () => void;
  onOpenArmory: () => void;
}

export interface GameOverStats {
  score: number;
  highScore: number;
  isNewRecord: boolean;
  gameMode: GameMode;
  wave: number;
  bossesDefeated: number;
  bestBosses: number;
  kills: number;
  maxCombo: number;
  parryCount: number;
  elapsedRunMs: number;
  runGoldEarned: number;
  totalGold: number;
}

export class OverlaysManager {
  private scene: Phaser.Scene;
  private sound: SoundManager;
  private callbacks: OverlaysCallbacks;

  private menuOverlay!: Phaser.GameObjects.Container;
  private menuBackdrop!: Phaser.GameObjects.Rectangle;
  private menuCenter!: Phaser.GameObjects.Container;
  private menuFsContainer!: Phaser.GameObjects.Container;
  private menuFsBtnText!: Phaser.GameObjects.Text;
  private menuArmoryBtnText!: Phaser.GameObjects.Text;
  private gameOverArmoryBtnText?: Phaser.GameObjects.Text;

  private pauseOverlay!: Phaser.GameObjects.Container;
  private pauseBackdrop!: Phaser.GameObjects.Rectangle;
  private pauseCenter!: Phaser.GameObjects.Container;
  private pauseSfxBtn!: Phaser.GameObjects.Text;
  private pauseBgmBtn!: Phaser.GameObjects.Text;
  private pauseFsBtn!: Phaser.GameObjects.Text;
  private pauseSwitchModeBtn!: Phaser.GameObjects.Text;

  private gameOverOverlay?: Phaser.GameObjects.Container;
  private gameOverBackdrop?: Phaser.GameObjects.Rectangle;
  private gameOverCenter?: Phaser.GameObjects.Container;

  constructor(
    scene: Phaser.Scene,
    sound: SoundManager,
    callbacks: OverlaysCallbacks
  ) {
    this.scene = scene;
    this.sound = sound;
    this.callbacks = callbacks;
  }

  public init(
    highScore: number,
    bestWave: number,
    bestBosses: number,
    gold: number,
    currentMode: GameMode
  ) {
    this.createMenuOverlay(highScore, bestWave, bestBosses, gold);
    this.createPauseOverlay(currentMode);
  }

  public syncGoldLabels(gold: number) {
    this.menuArmoryBtnText?.setText(`UPGRADES (${gold} G)`);
    this.gameOverArmoryBtnText?.setText(`UPGRADES (${gold} G)`);
  }

  public setMenuVisible(visible: boolean) {
    this.menuOverlay.setVisible(visible);
  }

  public setPauseVisible(visible: boolean, currentMode: GameMode) {
    this.pauseOverlay.setVisible(visible);
    if (visible) {
      this.syncAudioLabels();
      this.syncFullscreenLabels();
      this.pauseSwitchModeBtn.setText(
        currentMode === "boss_rush"
          ? "SWITCH TO CLASSIC MODE"
          : "SWITCH TO BOSS FIGHTS"
      );
    }
  }

  public syncAudioLabels() {
    this.pauseSfxBtn?.setText(
      `SFX: ${this.sound.isMuted() ? "OFF" : "ON"}`
    );
    this.pauseBgmBtn?.setText(
      `MUSIC: ${this.sound.isBgmMuted() ? "OFF" : "ON"}`
    );
  }

  public syncFullscreenLabels() {
    this.menuFsBtnText?.setText(
      this.scene.scale.isFullscreen ? "EXIT FULL" : "FULLSCREEN"
    );
    this.pauseFsBtn?.setText(
      `FULLSCREEN: ${this.scene.scale.isFullscreen ? "ON" : "OFF"}`
    );
  }

  public resize(width: number, height: number) {
    const cx = width / 2;

    this.menuBackdrop?.setPosition(cx, height / 2).setSize(width, height);
    this.menuCenter?.setX(cx);
    this.menuFsContainer?.setX(width);

    this.pauseBackdrop?.setPosition(cx, height / 2).setSize(width, height);
    this.pauseCenter?.setX(cx);

    this.gameOverBackdrop?.setPosition(cx, height / 2).setSize(width, height);
    this.gameOverCenter?.setX(cx);
  }

  private createMenuOverlay(
    highScore: number,
    bestWave: number,
    bestBosses: number,
    gold: number
  ) {
    const w = getViewWidth(this.scene);
    const h = getViewHeight(this.scene);
    const cx = getViewCenterX(this.scene);

    this.menuOverlay = this.scene.add
      .container(0, 0)
      .setDepth(DEPTH.MENU_OVERLAY);
    this.menuBackdrop = this.scene.add.rectangle(
      cx,
      h / 2,
      w,
      h,
      0x060913,
      0.62
    );
    this.menuCenter = this.scene.add.container(cx, 0);

    this.menuFsContainer = this.scene.add.container(w, 0);
    const menuFsBg = this.scene.add
      .rectangle(-96, 34, 160, 38, 0x0f172a, 0.88)
      .setStrokeStyle(2, 0x475569)
      .setInteractive({ useHandCursor: true });
    this.menuFsBtnText = createText(
      this.scene,
      -96,
      34,
      this.scene.scale.isFullscreen ? "EXIT FULL" : "FULLSCREEN",
      {
        font: uiFont(15, "700"),
        color: "#e2e8f0",
      }
    ).setOrigin(0.5, 0.5);
    menuFsBg.on("pointerover", () => menuFsBg.setStrokeStyle(2, 0xfbbf24));
    menuFsBg.on("pointerout", () => menuFsBg.setStrokeStyle(2, 0x475569));
    menuFsBg.on("pointerdown", () => this.callbacks.onToggleFullscreen());
    this.menuFsContainer.add([menuFsBg, this.menuFsBtnText]);

    const panel = this.scene.add
      .rectangle(0, h / 2, 920, 524, 0x0f172a, 0.9)
      .setStrokeStyle(3, 0xfbbf24);

    const title = createText(this.scene, 0, 74, "KNIGHT BLADE", {
      font: "normal 66px custom",
      color: "#fde047",
      stroke: "#000000",
      strokeThickness: 8,
    }).setOrigin(0.5, 0.5);

    const subtitle = createText(
      this.scene,
      0,
      128,
      `BEST SCORE: ${highScore}   |   BEST WAVE: ${bestWave}   |   BOSS FIGHTS: ${bestBosses}`,
      {
        font: uiFont(17, "700"),
        color: "#cbd5e1",
        stroke: "#000000",
        strokeThickness: 3,
      }
    ).setOrigin(0.5, 0.5);

    const playBtnBg = this.scene.add
      .rectangle(0, 186, 290, 54, 0xb45309, 1)
      .setStrokeStyle(3, 0xfde047)
      .setInteractive({ useHandCursor: true });

    const playBtnText = createText(this.scene, 0, 186, "PLAY", {
      font: "normal 36px custom",
      color: "#ffffff",
      stroke: "#000000",
      strokeThickness: 5,
    }).setOrigin(0.5, 0.5);

    playBtnBg.on("pointerover", () => {
      playBtnBg.setFillStyle(0xd97706);
      playBtnText.setColor("#fef08a");
    });
    playBtnBg.on("pointerout", () => {
      playBtnBg.setFillStyle(0xb45309);
      playBtnText.setColor("#ffffff");
    });
    playBtnBg.on("pointerdown", () => {
      this.sound.unlock();
      this.sound.uiClick();
      this.callbacks.onStartGame("classic");
    });

    const controlsBox = this.scene.add
      .rectangle(0, 336, 840, 198, 0x020617, 0.78)
      .setStrokeStyle(2, 0x334155);

    const controlsTitle = createText(
      this.scene,
      0,
      258,
      "CONTROLS  (KEYBOARD + GAMEPAD)",
      {
        font: uiFont(17, "800"),
        color: "#38bdf8",
      }
    ).setOrigin(0.5, 0.5);

    const leftRows: [string, string][] = [
      ["A / D,  в†ђ / в†’", "Move"],
      ["E  /  Q  /  L", "Dash (i-frames)"],
      ["ESC  /  P", "Pause"],
    ];
    const rightRows: [string, string][] = [
      ["SPACE  /  LMB", "Attack & Riposte"],
      ["SHIFT  /  RMB", "Shield & Parry"],
      ["M  /  N", "Toggle SFX / Music"],
    ];

    const controlItems: Phaser.GameObjects.GameObject[] = [];
    const rowStartY = 294;
    const rowStepY = 31;

    leftRows.forEach(([keyLabel, desc], idx) => {
      const y = rowStartY + idx * rowStepY;
      controlItems.push(
        createText(this.scene, -380, y, keyLabel, {
          font: uiFont(16, "700"),
          color: "#fde047",
        }).setOrigin(0, 0.5),
        createText(this.scene, -205, y, `:   ${desc}`, {
          font: uiFont(16, "600"),
          color: "#e2e8f0",
        }).setOrigin(0, 0.5)
      );
    });

    rightRows.forEach(([keyLabel, desc], idx) => {
      const y = rowStartY + idx * rowStepY;
      controlItems.push(
        createText(this.scene, 40, y, keyLabel, {
          font: uiFont(16, "700"),
          color: "#fde047",
        }).setOrigin(0, 0.5),
        createText(this.scene, 210, y, `:   ${desc}`, {
          font: uiFont(16, "600"),
          color: "#e2e8f0",
        }).setOrigin(0, 0.5)
      );
    });

    const tipText = createText(
      this.scene,
      0,
      406,
      "TIP: Parry on the enemy glint to reflect shots & unlock a golden RIPOSTE slash!",
      {
        font: uiFont(14, "600"),
        color: "#93c5fd",
      }
    ).setOrigin(0.5, 0.5);

    const bossBtnBg = this.scene.add
      .rectangle(-195, 488, 340, 54, 0x7f1d1d, 1)
      .setStrokeStyle(3, 0xf87171)
      .setInteractive({ useHandCursor: true });

    const bossBtnText = createText(this.scene, -195, 488, "BOSS FIGHTS", {
      font: "normal 28px custom",
      color: "#fecaca",
      stroke: "#000000",
      strokeThickness: 5,
    }).setOrigin(0.5, 0.5);

    bossBtnBg.on("pointerover", () => {
      bossBtnBg.setFillStyle(0xb91c1c);
      bossBtnBg.setStrokeStyle(3, 0xfde047);
      bossBtnText.setColor("#fde047");
    });
    bossBtnBg.on("pointerout", () => {
      bossBtnBg.setFillStyle(0x7f1d1d);
      bossBtnBg.setStrokeStyle(3, 0xf87171);
      bossBtnText.setColor("#fecaca");
    });
    bossBtnBg.on("pointerdown", () => {
      this.sound.unlock();
      this.sound.bossWarning();
      this.callbacks.onStartGame("boss_rush");
    });

    const armoryBtnBg = this.scene.add
      .rectangle(195, 488, 340, 54, 0x1e1b4b, 1)
      .setStrokeStyle(3, 0xfbbf24)
      .setInteractive({ useHandCursor: true });

    this.menuArmoryBtnText = createText(
      this.scene,
      195,
      488,
      `UPGRADES (${gold} G)`,
      {
        font: uiFont(20, "800"),
        color: "#fde047",
        stroke: "#000000",
        strokeThickness: 4,
      }
    ).setOrigin(0.5, 0.5);

    armoryBtnBg.on("pointerover", () => {
      armoryBtnBg.setFillStyle(0x312e81);
      armoryBtnBg.setStrokeStyle(3, 0xfef08a);
    });
    armoryBtnBg.on("pointerout", () => {
      armoryBtnBg.setFillStyle(0x1e1b4b);
      armoryBtnBg.setStrokeStyle(3, 0xfbbf24);
    });
    armoryBtnBg.on("pointerdown", () => {
      this.sound.unlock();
      this.sound.uiClick();
      this.callbacks.onOpenArmory();
    });

    this.menuCenter.add([
      panel,
      title,
      subtitle,
      playBtnBg,
      playBtnText,
      controlsBox,
      controlsTitle,
      ...controlItems,
      tipText,
      bossBtnBg,
      bossBtnText,
      armoryBtnBg,
      this.menuArmoryBtnText,
    ]);

    this.menuOverlay.add([
      this.menuBackdrop,
      this.menuCenter,
      this.menuFsContainer,
    ]);
  }

  private createPauseOverlay(currentMode: GameMode) {
    const w = getViewWidth(this.scene);
    const h = getViewHeight(this.scene);
    const cx = getViewCenterX(this.scene);

    this.pauseOverlay = this.scene.add
      .container(0, 0)
      .setDepth(DEPTH.PAUSE_OVERLAY)
      .setVisible(false);

    this.pauseBackdrop = this.scene.add.rectangle(
      cx,
      h / 2,
      w,
      h,
      0x020617,
      0.72
    );
    this.pauseCenter = this.scene.add.container(cx, 0);

    const panel = this.scene.add
      .rectangle(0, h / 2, 520, 480, 0x0f172a, 0.95)
      .setStrokeStyle(3, 0x38bdf8);

    const title = createText(this.scene, 0, h / 2 - 186, "PAUSED", {
      font: "normal 48px custom",
      color: "#ffffff",
      stroke: "#000000",
      strokeThickness: 6,
    }).setOrigin(0.5, 0.5);

    const makeBtn = (
      y: number,
      label: string,
      onClick: () => void,
      width: number = 380,
      x: number = 0
    ): Phaser.GameObjects.Text => {
      const bg = this.scene.add
        .rectangle(x, y, width, 44, 0x1e293b, 1)
        .setStrokeStyle(2, 0x64748b)
        .setInteractive({ useHandCursor: true });
      const txt = createText(this.scene, x, y, label, {
        font: uiFont(18, "800"),
        color: "#f8fafc",
      }).setOrigin(0.5, 0.5);
      bg.on("pointerover", () => {
        bg.setFillStyle(0x334155);
        bg.setStrokeStyle(2, 0xfbbf24);
      });
      bg.on("pointerout", () => {
        bg.setFillStyle(0x1e293b);
        bg.setStrokeStyle(2, 0x64748b);
      });
      bg.on("pointerdown", onClick);
      this.pauseCenter.add([bg, txt]);
      return txt;
    };

    this.pauseCenter.add([panel, title]);

    makeBtn(h / 2 - 110, "RESUME", () => this.callbacks.onResume());
    makeBtn(h / 2 - 54, "RESTART", () => this.callbacks.onRestart(true));
    this.pauseSwitchModeBtn = makeBtn(
      h / 2 + 2,
      currentMode === "boss_rush"
        ? "SWITCH TO CLASSIC MODE"
        : "SWITCH TO BOSS FIGHTS",
      () => {
        const nextMode: GameMode =
          this.pauseSwitchModeBtn.text.includes("CLASSIC")
            ? "classic"
            : "boss_rush";
        this.callbacks.onRestart(true, nextMode);
      }
    );

    this.pauseSfxBtn = makeBtn(
      h / 2 + 58,
      `SFX: ${this.sound.isMuted() ? "OFF" : "ON"}`,
      () => this.callbacks.onToggleSfx(),
      184,
      -98
    );
    this.pauseBgmBtn = makeBtn(
      h / 2 + 58,
      `MUSIC: ${this.sound.isBgmMuted() ? "OFF" : "ON"}`,
      () => this.callbacks.onToggleBgm(),
      184,
      98
    );

    this.pauseFsBtn = makeBtn(
      h / 2 + 114,
      `FULLSCREEN: ${this.scene.scale.isFullscreen ? "ON" : "OFF"}`,
      () => this.callbacks.onToggleFullscreen()
    );
    makeBtn(h / 2 + 170, "MAIN MENU", () => this.callbacks.onRestart(false));

    this.pauseOverlay.add([this.pauseBackdrop, this.pauseCenter]);
  }

  public showGameOverOverlay(stats: GameOverStats) {
    const w = getViewWidth(this.scene);
    const h = getViewHeight(this.scene);
    const cx = getViewCenterX(this.scene);

    this.gameOverOverlay = this.scene.add
      .container(0, 0)
      .setDepth(DEPTH.GAMEOVER_OVERLAY)
      .setAlpha(0);
    this.gameOverBackdrop = this.scene.add.rectangle(
      cx,
      h / 2,
      w,
      h,
      0x09040a,
      0.74
    );
    this.gameOverCenter = this.scene.add.container(cx, 0);

    const panel = this.scene.add
      .rectangle(0, h / 2, 780, 484, 0x111827, 0.95)
      .setStrokeStyle(3, 0xef4444);

    const title = createText(this.scene, 0, h / 2 - 186, "GAME OVER", {
      font: "normal 60px custom",
      color: "#ff4444",
      stroke: "#000000",
      strokeThickness: 7,
    }).setOrigin(0.5, 0.5);

    const recordBadge = createText(
      this.scene,
      0,
      h / 2 - 130,
      stats.isNewRecord
        ? "в…  NEW HIGH SCORE!  в…"
        : `BEST SCORE: ${stats.highScore}`,
      {
        font: uiFont(20, "800"),
        color: stats.isNewRecord ? "#fde047" : "#94a3b8",
        stroke: "#000000",
        strokeThickness: 3,
      }
    ).setOrigin(0.5, 0.5);

    const totalSec = Math.floor(stats.elapsedRunMs / 1000);
    const mm = String(Math.floor(totalSec / 60)).padStart(2, "0");
    const ss = String(totalSec % 60).padStart(2, "0");

    const statsBox = this.scene.add
      .rectangle(0, h / 2 + 8, 680, 212, 0x020617, 0.78)
      .setStrokeStyle(2, 0x334155);

    const statRows: [string, string][] = [
      ["FINAL SCORE", String(stats.score)],
      [
        stats.gameMode === "boss_rush" ? "BOSSES DEFEATED" : "WAVE REACHED",
        stats.gameMode === "boss_rush"
          ? `${stats.bossesDefeated}  (BEST: ${stats.bestBosses})`
          : String(stats.wave),
      ],
      ["ENEMIES SLAIN", String(stats.kills)],
      ["MAX COMBO / PARRIES", `${stats.maxCombo}  /  ${stats.parryCount}`],
      ["GOLD EARNED  (BANK)", `+${stats.runGoldEarned} G  (${stats.totalGold} G)`],
      ["TIME SURVIVED", `${mm}:${ss}`],
    ];

    const statItems: Phaser.GameObjects.GameObject[] = [];
    statRows.forEach(([label, value], idx) => {
      const y = h / 2 - 74 + idx * 32;
      statItems.push(
        createText(this.scene, -305, y, label, {
          font: uiFont(18, "700"),
          color: "#cbd5e1",
        }).setOrigin(0, 0.5),
        createText(this.scene, 305, y, value, {
          font: uiFont(19, "800"),
          color: "#fde047",
        }).setOrigin(1, 0.5)
      );
    });

    const retryBg = this.scene.add
      .rectangle(-234, h / 2 + 168, 224, 54, 0xb45309, 1)
      .setStrokeStyle(2, 0xfde047)
      .setInteractive({ useHandCursor: true });
    const retryText = createText(
      this.scene,
      -234,
      h / 2 + 168,
      "PLAY AGAIN [R]",
      {
        font: uiFont(17, "800"),
        color: "#ffffff",
      }
    ).setOrigin(0.5, 0.5);

    retryBg.on("pointerover", () => retryBg.setFillStyle(0xd97706));
    retryBg.on("pointerout", () => retryBg.setFillStyle(0xb45309));
    retryBg.on("pointerdown", () => {
      this.sound.uiClick();
      this.callbacks.onRestart(true);
    });

    const armoryBg = this.scene.add
      .rectangle(0, h / 2 + 168, 220, 54, 0x1e1b4b, 1)
      .setStrokeStyle(2, 0xfbbf24)
      .setInteractive({ useHandCursor: true });
    this.gameOverArmoryBtnText = createText(
      this.scene,
      0,
      h / 2 + 168,
      `UPGRADES (${stats.totalGold} G)`,
      {
        font: uiFont(16, "800"),
        color: "#fde047",
      }
    ).setOrigin(0.5, 0.5);

    armoryBg.on("pointerover", () => armoryBg.setFillStyle(0x312e81));
    armoryBg.on("pointerout", () => armoryBg.setFillStyle(0x1e1b4b));
    armoryBg.on("pointerdown", () => {
      this.sound.uiClick();
      this.callbacks.onOpenArmory();
    });

    const menuBg = this.scene.add
      .rectangle(234, h / 2 + 168, 224, 54, 0x1e293b, 1)
      .setStrokeStyle(2, 0x64748b)
      .setInteractive({ useHandCursor: true });
    const menuText = createText(this.scene, 234, h / 2 + 168, "MAIN MENU", {
      font: uiFont(17, "800"),
      color: "#e2e8f0",
    }).setOrigin(0.5, 0.5);

    menuBg.on("pointerover", () => menuBg.setFillStyle(0x334155));
    menuBg.on("pointerout", () => menuBg.setFillStyle(0x1e293b));
    menuBg.on("pointerdown", () => {
      this.sound.uiClick();
      this.callbacks.onRestart(false);
    });

    this.gameOverCenter.add([
      panel,
      title,
      recordBadge,
      statsBox,
      ...statItems,
      retryBg,
      retryText,
      armoryBg,
      this.gameOverArmoryBtnText,
      menuBg,
      menuText,
    ]);

    this.gameOverOverlay.add([this.gameOverBackdrop, this.gameOverCenter]);

    this.scene.tweens.add({
      targets: this.gameOverOverlay,
      alpha: 1,
      duration: 380,
      ease: "Power2",
    });
  }
}
