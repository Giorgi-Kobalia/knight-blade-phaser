import Phaser from "phaser";
import { BaseEnemy, Knight, Projectile } from "../classes";
import {
  COMBO_DURATION_MS,
  DEPTH,
  EDGE_WARNING_Y,
  type GameMode,
} from "../constants";
import type { SoundManager } from "../systems/sound.manager";
import { createText, uiFont } from "../utils/text.helper";
import { getViewCenterX, getViewWidth } from "../utils/viewport.helper";

const MAX_DISPLAY_HEARTS = 10;

export interface HudCallbacks {
  onToggleSfx: () => void;
  onToggleBgm: () => void;
  onToggleFullscreen: () => void;
  onTogglePause: () => void;
}

export interface HudUpdateData {
  knight: Knight;
  enemies: BaseEnemy[];
  projectiles: Projectile[];
  score: number;
  highScore: number;
  gold: number;
  wave: number;
  waveRemainingToSpawn: number;
  waveBreatherMs: number;
  bossesDefeated: number;
  gameMode: GameMode;
  combo: number;
  comboTimerMs: number;
  comboMultiplier: number;
  activeBoss: BaseEnemy | null;
}

export class HudManager {
  private scene: Phaser.Scene;
  private sound: SoundManager;
  private callbacks: HudCallbacks;

  private hudContainer!: Phaser.GameObjects.Container;
  private centerHud!: Phaser.GameObjects.Container;
  private rightHud!: Phaser.GameObjects.Container;
  private heartIcons: Phaser.GameObjects.Image[] = [];

  private staminaBarFill!: Phaser.GameObjects.Rectangle;
  private staminaLabel!: Phaser.GameObjects.Text;
  private dashBarFill!: Phaser.GameObjects.Rectangle;
  private dashLabel!: Phaser.GameObjects.Text;
  private goldText!: Phaser.GameObjects.Text;
  private riposteBadge!: Phaser.GameObjects.Text;

  private fireBuffBadge!: Phaser.GameObjects.Container;
  private fireBuffText!: Phaser.GameObjects.Text;
  private aegisBuffBadge!: Phaser.GameObjects.Container;
  private aegisBuffText!: Phaser.GameObjects.Text;
  private hasteBuffBadge!: Phaser.GameObjects.Container;
  private hasteBuffText!: Phaser.GameObjects.Text;

  private scoreText!: Phaser.GameObjects.Text;
  private highScoreText!: Phaser.GameObjects.Text;
  private waveText!: Phaser.GameObjects.Text;
  private comboText!: Phaser.GameObjects.Text;
  private comboBarBg!: Phaser.GameObjects.Rectangle;
  private comboBarFill!: Phaser.GameObjects.Rectangle;

  private sfxBtnText!: Phaser.GameObjects.Text;
  private bgmBtnText!: Phaser.GameObjects.Text;
  private fsBtnText!: Phaser.GameObjects.Text;

  private bossBarContainer!: Phaser.GameObjects.Container;
  private bossBarTitle!: Phaser.GameObjects.Text;
  private bossBarFill!: Phaser.GameObjects.Rectangle;

  private leftWarning!: Phaser.GameObjects.Text;
  private rightWarning!: Phaser.GameObjects.Text;
  private leftProjWarning!: Phaser.GameObjects.Text;
  private rightProjWarning!: Phaser.GameObjects.Text;

  constructor(
    scene: Phaser.Scene,
    sound: SoundManager,
    callbacks: HudCallbacks
  ) {
    this.scene = scene;
    this.sound = sound;
    this.callbacks = callbacks;
  }

  public init(highScore: number) {
    this.createHud(highScore);
    this.createBossBar();
    this.createEdgeWarnings();
  }

  public setVisible(visible: boolean) {
    this.hudContainer.setVisible(visible);
    if (!visible) {
      this.hideCombatIndicators();
    }
  }

  public hideCombatIndicators() {
    this.leftWarning.setVisible(false);
    this.rightWarning.setVisible(false);
    this.leftProjWarning.setVisible(false);
    this.rightProjWarning.setVisible(false);
    this.bossBarContainer.setVisible(false);
  }

  public configureBossBar(title: string, titleColor: string, barColor: number) {
    this.bossBarTitle.setText(title).setColor(titleColor);
    this.bossBarFill.setFillStyle(barColor);
    this.bossBarContainer.setVisible(true);
  }

  public hideBossBar() {
    this.bossBarContainer.setVisible(false);
  }

  public triggerComboPop() {
    this.scene.tweens.killTweensOf(this.comboText);
    this.comboText.setScale(1.28);
    this.scene.tweens.add({
      targets: this.comboText,
      scale: 1,
      duration: 180,
      ease: "Back.easeOut",
    });
  }

  public triggerGoldPop() {
    this.scene.tweens.killTweensOf(this.goldText);
    this.goldText.setScale(1.22);
    this.scene.tweens.add({
      targets: this.goldText,
      scale: 1,
      duration: 160,
      ease: "Back.easeOut",
    });
  }

  public showBanner(text: string, color: string) {
    const cx = getViewCenterX(this.scene);
    const banner = createText(this.scene, cx, 200, text, {
      font: "normal 38px custom",
      color,
      stroke: "#000000",
      strokeThickness: 6,
    })
      .setOrigin(0.5, 0.5)
      .setDepth(DEPTH.BANNER)
      .setAlpha(0)
      .setScale(0.85);

    this.scene.tweens.add({
      targets: banner,
      alpha: 1,
      scale: 1,
      duration: 240,
      ease: "Back.easeOut",
      onComplete: () => {
        this.scene.time.delayedCall(1400, () => {
          this.scene.tweens.add({
            targets: banner,
            alpha: 0,
            y: 175,
            duration: 300,
            onComplete: () => banner.destroy(),
          });
        });
      },
    });
  }

  public syncAudioLabels() {
    this.sfxBtnText?.setText(this.sound.isMuted() ? "SFX: OFF" : "SFX: ON");
    this.bgmBtnText?.setText(this.sound.isBgmMuted() ? "BGM: OFF" : "BGM: ON");
  }

  public syncFullscreenLabel() {
    this.fsBtnText?.setText(this.scene.scale.isFullscreen ? "EXIT FS" : "FULL");
  }

  public resize(width: number) {
    const cx = width / 2;
    this.centerHud?.setX(cx);
    this.rightHud?.setX(width);
    this.bossBarContainer?.setX(cx);
    this.rightWarning?.setX(width - 28);
    this.rightProjWarning?.setX(width - 28);
  }

  public update(data: HudUpdateData) {
    const { knight } = data;

    const compactHearts = knight.maxLives > 6;
    const heartSpacing = compactHearts ? 31 : 38;
    const heartScale = compactHearts ? 0.85 : 1;
    for (let i = 0; i < this.heartIcons.length; i++) {
      const visible = i < knight.maxLives;
      this.heartIcons[i].setVisible(visible);
      if (visible) {
        this.heartIcons[i]
          .setPosition(34 + i * heartSpacing, 32)
          .setScale(heartScale)
          .setTexture(i < knight.lives ? "vfx_heart_full" : "vfx_heart_empty");
      }
    }

    const stamRatio = Phaser.Math.Clamp(
      knight.stamina / knight.maxStamina,
      0,
      1
    );
    this.staminaBarFill.width = 200 * stamRatio;
    if (knight.guardBroken) {
      this.staminaBarFill.setFillStyle(0xef4444);
      this.staminaLabel.setText("GUARD BROKEN").setColor("#f87171");
    } else if (knight.aegisBuffRemaining > 0) {
      this.staminaBarFill.setFillStyle(0x7dd3fc);
      this.staminaLabel.setText("AEGIS INF").setColor("#7dd3fc");
    } else {
      this.staminaBarFill.setFillStyle(
        knight.isParryActive() ? 0xfde047 : 0x38bdf8
      );
      this.staminaLabel.setText("SHIELD").setColor("#93c5fd");
    }

    const dashRatio = knight.getDashCooldownRatio();
    this.dashBarFill.width = 200 * dashRatio;
    this.dashBarFill.setFillStyle(dashRatio >= 1 ? 0xfbbf24 : 0x92400e);
    this.dashLabel.setColor(dashRatio >= 1 ? "#fde68a" : "#94a3b8");

    this.goldText.setText(`GOLD : ${data.gold}`);

    this.riposteBadge.setVisible(knight.isRiposteReady());

    this.updateBuffBadge(
      this.fireBuffBadge,
      this.fireBuffText,
      knight.fireBuffRemaining
    );
    this.updateBuffBadge(
      this.aegisBuffBadge,
      this.aegisBuffText,
      knight.aegisBuffRemaining
    );
    this.updateBuffBadge(
      this.hasteBuffBadge,
      this.hasteBuffText,
      knight.hasteBuffRemaining
    );

    this.scoreText.setText(`SCORE : ${data.score}`);
    this.highScoreText.setText(`BEST : ${data.highScore}`);

    const aliveCount =
      data.enemies.filter((e) => !e.dead).length + data.waveRemainingToSpawn;
    if (data.gameMode === "boss_rush") {
      this.waveText.setText(
        data.waveBreatherMs > 0
          ? `BOSS #${data.wave} DEFEATED!`
          : `BOSS FIGHT #${data.wave}  |  SLAIN: ${data.bossesDefeated}`
      );
    } else {
      this.waveText.setText(
        data.waveBreatherMs > 0
          ? `WAVE ${data.wave} CLEAR!`
          : `WAVE ${data.wave}  |  FOES: ${aliveCount}`
      );
    }

    if (data.combo >= 2) {
      this.comboText
        .setText(`${data.combo} HIT  x${data.comboMultiplier}`)
        .setVisible(true);
      this.comboBarBg.setVisible(true);
      this.comboBarFill.setVisible(true);
      this.comboBarFill.width =
        130 * Phaser.Math.Clamp(data.comboTimerMs / COMBO_DURATION_MS, 0, 1);
    } else {
      this.comboText.setVisible(false);
      this.comboBarBg.setVisible(false);
      this.comboBarFill.setVisible(false);
    }

    if (data.activeBoss && !data.activeBoss.dead) {
      const ratio = Phaser.Math.Clamp(
        data.activeBoss.hp / data.activeBoss.maxHp,
        0,
        1
      );
      this.bossBarFill.width = 440 * ratio;
      this.bossBarContainer.setVisible(true);
    } else {
      this.bossBarContainer.setVisible(false);
    }

    const screenW = getViewWidth(this.scene);
    let leftCount = 0;
    let rightCount = 0;
    for (const enemy of data.enemies) {
      if (enemy.dead || !enemy.sprite) continue;
      if (enemy.sprite.x < 10) leftCount++;
      else if (enemy.sprite.x > screenW - 10) rightCount++;
    }

    let projFromLeft = false;
    let projFromRight = false;
    for (const proj of data.projectiles) {
      if (proj.destroyed || proj.friendly) continue;
      if (proj.sprite.x < 16 && proj.velocity > 0) projFromLeft = true;
      else if (proj.sprite.x > screenW - 16 && proj.velocity < 0)
        projFromRight = true;
    }

    const pulse = 0.55 + Math.sin(this.scene.time.now * 0.012) * 0.45;
    const fastPulse = 0.4 + Math.sin(this.scene.time.now * 0.024) * 0.6;

    this.leftWarning
      .setText(leftCount > 1 ? `< ! x${leftCount}` : "< !")
      .setVisible(leftCount > 0)
      .setAlpha(pulse);
    this.rightWarning
      .setText(rightCount > 1 ? `x${rightCount} ! >` : "! >")
      .setVisible(rightCount > 0)
      .setAlpha(pulse);

    this.leftProjWarning.setVisible(projFromLeft).setAlpha(fastPulse);
    this.rightProjWarning.setVisible(projFromRight).setAlpha(fastPulse);
  }

  private updateBuffBadge(
    badge: Phaser.GameObjects.Container,
    text: Phaser.GameObjects.Text,
    remainingMs: number
  ) {
    if (remainingMs > 0) {
      badge.setVisible(true);
      text.setText(`${(remainingMs / 1000).toFixed(1)}s`);
    } else {
      badge.setVisible(false);
    }
  }

  private createHud(highScore: number) {
    const w = getViewWidth(this.scene);
    const cx = getViewCenterX(this.scene);

    this.hudContainer = this.scene.add.container(0, 0).setDepth(DEPTH.HUD);
    this.heartIcons = [];

    for (let i = 0; i < MAX_DISPLAY_HEARTS; i++) {
      const heart = this.scene.add
        .image(34 + i * 38, 32, "vfx_heart_full")
        .setOrigin(0.5, 0.5)
        .setVisible(i < 5);
      this.heartIcons.push(heart);
      this.hudContainer.add(heart);
    }

    const barX = 20;
    const staminaY = 66;
    const barW = 200;

    const staminaBg = this.scene.add
      .rectangle(barX, staminaY, barW + 4, 16, 0x0b0f19, 0.85)
      .setOrigin(0, 0.5)
      .setStrokeStyle(2, 0x3b4d70);
    this.staminaBarFill = this.scene.add
      .rectangle(barX + 2, staminaY, barW, 12, 0x38bdf8, 1)
      .setOrigin(0, 0.5);
    this.staminaLabel = createText(
      this.scene,
      barX + barW + 12,
      staminaY,
      "SHIELD",
      {
        font: uiFont(15, "800"),
        color: "#93c5fd",
        stroke: "#000000",
        strokeThickness: 3,
      }
    ).setOrigin(0, 0.5);

    const dashY = 94;
    const dashBg = this.scene.add
      .rectangle(barX, dashY, barW + 4, 14, 0x0b0f19, 0.85)
      .setOrigin(0, 0.5)
      .setStrokeStyle(2, 0x5c4a26);
    this.dashBarFill = this.scene.add
      .rectangle(barX + 2, dashY, barW, 10, 0xfbbf24, 1)
      .setOrigin(0, 0.5);
    this.dashLabel = createText(
      this.scene,
      barX + barW + 12,
      dashY,
      "DASH [E / Q]",
      {
        font: uiFont(15, "800"),
        color: "#fde68a",
        stroke: "#000000",
        strokeThickness: 3,
      }
    ).setOrigin(0, 0.5);

    const goldIcon = this.scene.add
      .image(30, 122, "vfx_gold_icon")
      .setScale(1.35);
    this.goldText = createText(this.scene, 48, 122, "GOLD : 0", {
      font: uiFont(16, "800"),
      color: "#fde047",
      stroke: "#000000",
      strokeThickness: 4,
    }).setOrigin(0, 0.5);

    this.riposteBadge = createText(
      this.scene,
      barX,
      148,
      "в… RIPOSTE READY! (ATTACK)",
      {
        font: uiFont(14, "800"),
        color: "#fde047",
        stroke: "#000000",
        strokeThickness: 4,
      }
    )
      .setOrigin(0, 0.5)
      .setVisible(false);

    this.fireBuffBadge = this.scene.add.container(28, 174).setVisible(false);
    const fireIcon = this.scene.add.image(0, 0, "vfx_fire_icon").setScale(1.6);
    this.fireBuffText = createText(this.scene, 20, 0, "9.0s", {
      font: uiFont(18, "800"),
      color: "#ff9933",
      stroke: "#000000",
      strokeThickness: 4,
    }).setOrigin(0, 0.5);
    this.fireBuffBadge.add([fireIcon, this.fireBuffText]);

    this.aegisBuffBadge = this.scene.add.container(132, 174).setVisible(false);
    const aegisIcon = this.scene.add
      .image(0, 0, "vfx_aegis_icon")
      .setScale(1.6);
    this.aegisBuffText = createText(this.scene, 20, 0, "9.0s", {
      font: uiFont(18, "800"),
      color: "#38bdf8",
      stroke: "#000000",
      strokeThickness: 4,
    }).setOrigin(0, 0.5);
    this.aegisBuffBadge.add([aegisIcon, this.aegisBuffText]);

    this.hasteBuffBadge = this.scene.add.container(236, 174).setVisible(false);
    const hasteIcon = this.scene.add
      .image(0, 0, "vfx_haste_icon")
      .setScale(1.6);
    this.hasteBuffText = createText(this.scene, 20, 0, "9.0s", {
      font: uiFont(18, "800"),
      color: "#34d399",
      stroke: "#000000",
      strokeThickness: 4,
    }).setOrigin(0, 0.5);
    this.hasteBuffBadge.add([hasteIcon, this.hasteBuffText]);

    this.centerHud = this.scene.add.container(cx, 0);

    this.scoreText = createText(this.scene, 0, 14, "SCORE : 0", {
      font: "normal 36px custom",
      color: "#ffffff",
      stroke: "#000000",
      strokeThickness: 5,
    }).setOrigin(0.5, 0);

    this.highScoreText = createText(this.scene, 0, 56, `BEST : ${highScore}`, {
      font: uiFont(17, "700"),
      color: "#cbd5e1",
      stroke: "#000000",
      strokeThickness: 4,
    }).setOrigin(0.5, 0);

    this.waveText = createText(this.scene, 0, 82, "WAVE 1", {
      font: uiFont(19, "800"),
      color: "#fbbf24",
      stroke: "#000000",
      strokeThickness: 4,
    }).setOrigin(0.5, 0);

    this.comboText = createText(this.scene, 0, 112, "", {
      font: "normal 26px custom",
      color: "#fde047",
      stroke: "#000000",
      strokeThickness: 5,
    })
      .setOrigin(0.5, 0)
      .setVisible(false);

    this.comboBarBg = this.scene.add
      .rectangle(0, 148, 130, 8, 0x0b0f19, 0.85)
      .setOrigin(0.5, 0.5)
      .setVisible(false);
    this.comboBarFill = this.scene.add
      .rectangle(-65, 148, 130, 6, 0xfacc15, 1)
      .setOrigin(0, 0.5)
      .setVisible(false);

    this.centerHud.add([
      this.scoreText,
      this.highScoreText,
      this.waveText,
      this.comboText,
      this.comboBarBg,
      this.comboBarFill,
    ]);

    this.rightHud = this.scene.add.container(w, 0);

    const makeHudBtn = (
      x: number,
      width: number,
      label: string,
      onClick: () => void
    ) => {
      const bg = this.scene.add
        .rectangle(x, 34, width, 34, 0x0f172a, 0.86)
        .setStrokeStyle(2, 0x475569)
        .setInteractive({ useHandCursor: true });
      const txt = createText(this.scene, x, 34, label, {
        font: uiFont(13, "700"),
        color: "#e2e8f0",
      }).setOrigin(0.5, 0.5);
      bg.on("pointerover", () => bg.setStrokeStyle(2, 0xfbbf24));
      bg.on("pointerout", () => bg.setStrokeStyle(2, 0x475569));
      bg.on("pointerdown", onClick);
      this.rightHud.add([bg, txt]);
      return txt;
    };

    this.sfxBtnText = makeHudBtn(-356, 94, "", () =>
      this.callbacks.onToggleSfx()
    );
    this.bgmBtnText = makeHudBtn(-254, 98, "", () =>
      this.callbacks.onToggleBgm()
    );
    this.fsBtnText = makeHudBtn(-154, 90, "", () =>
      this.callbacks.onToggleFullscreen()
    );
    makeHudBtn(-60, 86, "PAUSE", () => this.callbacks.onTogglePause());

    this.syncAudioLabels();
    this.syncFullscreenLabel();

    this.hudContainer.add([
      staminaBg,
      this.staminaBarFill,
      this.staminaLabel,
      dashBg,
      this.dashBarFill,
      this.dashLabel,
      goldIcon,
      this.goldText,
      this.riposteBadge,
      this.fireBuffBadge,
      this.aegisBuffBadge,
      this.hasteBuffBadge,
      this.centerHud,
      this.rightHud,
    ]);
  }

  private createBossBar() {
    const cx = getViewCenterX(this.scene);
    this.bossBarContainer = this.scene.add
      .container(cx, 186)
      .setDepth(DEPTH.BOSS_BAR)
      .setVisible(false);

    this.bossBarTitle = createText(this.scene, 0, -24, "IRON PALADIN", {
      font: uiFont(20, "800"),
      color: "#ff6b6b",
      stroke: "#000000",
      strokeThickness: 4,
    }).setOrigin(0.5, 0.5);

    const bg = this.scene.add
      .rectangle(0, 0, 448, 22, 0x11111a, 0.92)
      .setStrokeStyle(3, 0xfbbf24);
    this.bossBarFill = this.scene.add
      .rectangle(-220, 0, 440, 16, 0xef4444, 1)
      .setOrigin(0, 0.5);

    this.bossBarContainer.add([this.bossBarTitle, bg, this.bossBarFill]);
  }

  private createEdgeWarnings() {
    const w = getViewWidth(this.scene);

    this.leftWarning = createText(this.scene, 28, EDGE_WARNING_Y, "< !", {
      font: "normal 36px custom",
      color: "#ff4444",
      stroke: "#000000",
      strokeThickness: 6,
    })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.EDGE_WARNING)
      .setVisible(false);

    this.rightWarning = createText(this.scene, w - 28, EDGE_WARNING_Y, "! >", {
      font: "normal 36px custom",
      color: "#ff4444",
      stroke: "#000000",
      strokeThickness: 6,
    })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.EDGE_WARNING)
      .setVisible(false);

    this.leftProjWarning = createText(
      this.scene,
      28,
      EDGE_WARNING_Y - 52,
      "<< SHOT!",
      {
        font: uiFont(18, "900"),
        color: "#fde047",
        stroke: "#000000",
        strokeThickness: 5,
      }
    )
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.EDGE_WARNING)
      .setVisible(false);

    this.rightProjWarning = createText(
      this.scene,
      w - 28,
      EDGE_WARNING_Y - 52,
      "SHOT! >>",
      {
        font: uiFont(18, "900"),
        color: "#fde047",
        stroke: "#000000",
        strokeThickness: 5,
      }
    )
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.EDGE_WARNING)
      .setVisible(false);
  }
}
