import Phaser from "phaser";
import {
  Background,
  BaseEnemy,
  Knight,
  type EnemySceneBridge,
  type ProjectileType,
} from "../classes";
import {
  COMBO_DURATION_MS,
  DEPTH,
  GROUND_Y,
  STORAGE_KEYS,
  type GameMode,
  type GameState,
  type SceneRestartData,
} from "../constants";
import { CombatSystem } from "../systems/combat.system";
import {
  ProgressionManager,
  type CampItemId,
} from "../systems/progression.manager";
import { SoundManager } from "../systems/sound.manager";
import { VfxManager } from "../systems/vfx.manager";
import { WaveDirector } from "../systems/wave.director";
import { HudManager } from "../ui/hud.manager";
import { OverlaysManager } from "../ui/overlays.manager";
import { ShopOverlay } from "../ui/shop.overlay";
import {
  configureHdCamera,
  getViewCenterX,
  getViewHeight,
  getViewWidth,
  RENDER_SCALE,
} from "../utils/viewport.helper";

interface Firefly {
  dot: Phaser.GameObjects.Arc;
  vx: number;
  vy: number;
  phase: number;
  speed: number;
}

export class MainScene extends Phaser.Scene implements EnemySceneBridge {
  public knight!: Knight;
  public soundManager!: SoundManager;
  public vfx!: VfxManager;

  private background!: Background;
  private progression!: ProgressionManager;
  private waveDirector!: WaveDirector;
  private combat!: CombatSystem;
  private hud!: HudManager;
  private overlays!: OverlaysManager;
  private shopOverlay!: ShopOverlay;

  private state: GameState = "menu";
  private gameMode: GameMode = "classic";
  private autoStart: boolean = false;
  private hitstopFrozen: boolean = false;
  private pendingElixirBuff: boolean = false;
  private lastViewCenterX: number = 0;

  private enemies: BaseEnemy[] = [];
  private fireflies: Firefly[] = [];

  private score: number = 0;
  private highScore: number = 0;
  private isNewRecord: boolean = false;
  private combo: number = 0;
  private maxCombo: number = 0;
  private comboTimerMs: number = 0;
  private kills: number = 0;
  private parryCount: number = 0;
  private elapsedRunMs: number = 0;

  private keyEsc!: Phaser.Input.Keyboard.Key;
  private keyP!: Phaser.Input.Keyboard.Key;
  private keyM!: Phaser.Input.Keyboard.Key;
  private keyN!: Phaser.Input.Keyboard.Key;
  private keyR!: Phaser.Input.Keyboard.Key;
  private keyEnter!: Phaser.Input.Keyboard.Key;
  private prevPadStart: boolean = false;

  constructor() {
    super("MainScene");
  }

  public init(data?: SceneRestartData) {
    this.autoStart = Boolean(data?.autoStart);
    this.gameMode = data?.mode ?? "classic";
    this.state = "menu";
    this.hitstopFrozen = false;
    this.pendingElixirBuff = false;
    this.enemies = [];
    this.fireflies = [];

    this.score = 0;
    this.isNewRecord = false;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimerMs = 0;
    this.kills = 0;
    this.parryCount = 0;
    this.elapsedRunMs = 0;
    this.prevPadStart = false;
  }

  public create() {
    this.anims.resumeAll();
    this.tweens.resumeAll();
    this.time.paused = false;

    configureHdCamera(this, this.scale.width, this.scale.height);
    this.lastViewCenterX = getViewCenterX(this);

    this.soundManager = SoundManager.getInstance();
    this.soundManager.setMusicPaused(false);
    this.progression = ProgressionManager.getInstance();

    this.vfx = new VfxManager(this);
    this.vfx.init();

    this.highScore = parseInt(
      localStorage.getItem(STORAGE_KEYS.HIGH_SCORE) || "0",
      10
    );

    this.background = new Background(this);
    this.background.init();

    this.combat = new CombatSystem(this, this.soundManager, this.vfx, {
      getComboMultiplier: () => this.getComboMultiplier(),
      incrementCombo: () => this.incrementCombo(),
      addScore: (amount, x, y, suffix) => this.addScore(amount, x, y, suffix),
      onAddGold: (baseAmount, x, y) => this.addGold(baseAmount, x, y, true),
      getBonusGoldDropChance: () =>
        this.progression.getStats().bonusGoldDropChance,
      onPerfectParry: (x, y) => this.onPerfectParry(x, y),
    });

    this.knight = new Knight(
      this,
      this.soundManager,
      this.vfx,
      () => this.resetCombo(),
      (x, y, goingLeft) => this.spawnProjectile(x, y, goingLeft, "flame")
    );
    this.knight.init();
    this.knight.applyStats(this.progression.getStats(), true);

    this.createFireflies();

    this.hud = new HudManager(this, this.soundManager, {
      onToggleSfx: () => this.toggleSound(),
      onToggleBgm: () => this.toggleMusic(),
      onToggleFullscreen: () => this.toggleFullscreen(),
      onTogglePause: () => {
        if (this.state === "playing" || this.state === "paused") {
          this.togglePause();
        }
      },
    });
    this.hud.init(this.highScore);

    this.waveDirector = new WaveDirector(this, {
      onEnemySpawned: (enemy) => this.enemies.push(enemy),
      onShowBanner: (text, color) => this.hud.showBanner(text, color),
      onBossSpawned: (boss, bannerColor, barColor, atmosphereTint) => {
        this.background.setAtmosphereTint(atmosphereTint);
        this.hud.configureBossBar(boss.bossName, bannerColor, barColor);
      },
      onBossCleared: () => {
        this.hud.hideBossBar();
        this.background.setAtmosphereTint(null);
      },
      onAtmosphereChange: (tint) => this.background.setAtmosphereTint(tint),
      onMusicModeChange: (mode) => this.soundManager.setMusicMode(mode),
      onOpenCampShop: (completedWave, wasBoss) =>
        this.openCampShop(completedWave, wasBoss),
    });
    this.waveDirector.reset(this.gameMode);

    this.shopOverlay = new ShopOverlay(
      this,
      this.progression,
      this.soundManager,
      {
        getKnightLives: () => this.knight.lives,
        onBuyCampItem: (id) => this.handleBuyCampItem(id),
        onCampContinue: () => this.closeCampShopAndContinue(),
        onPermUpgradesChanged: () => {
          this.overlays.syncGoldLabels(this.progression.getGold());
          if (this.state === "menu") {
            this.knight.applyStats(this.progression.getStats(), true);
          }
        },
      }
    );

    this.overlays = new OverlaysManager(this, this.soundManager, {
      onStartGame: (mode) => this.startGame(mode),
      onResume: () => this.togglePause(),
      onRestart: (autoStart, mode) => this.restartRun(autoStart, mode),
      onToggleSfx: () => this.toggleSound(),
      onToggleBgm: () => this.toggleMusic(),
      onToggleFullscreen: () => this.toggleFullscreen(),
      onOpenArmory: () => this.shopOverlay.openArmory(),
    });
    this.overlays.init(
      this.highScore,
      this.waveDirector.bestWave,
      this.waveDirector.bestBosses,
      this.progression.getGold(),
      this.gameMode
    );

    const kb = this.input.keyboard!;
    this.keyEsc = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.keyP = kb.addKey(Phaser.Input.Keyboard.KeyCodes.P);
    this.keyM = kb.addKey(Phaser.Input.Keyboard.KeyCodes.M);
    this.keyN = kb.addKey(Phaser.Input.Keyboard.KeyCodes.N);
    this.keyR = kb.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    this.keyEnter = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);

    this.input.on(
      "pointerdown",
      (
        pointer: Phaser.Input.Pointer,
        currentlyOver: Phaser.GameObjects.GameObject[]
      ) => {
        this.soundManager.unlock();
        if (this.state !== "playing") return;
        if (pointer.leftButtonDown() && currentlyOver.length === 0) {
          this.knight.queueMouseAttack();
        }
      }
    );

    this.registerLifecycleListeners();

    if (this.autoStart) {
      this.startGame(this.gameMode);
    } else {
      this.hud.setVisible(false);
      this.soundManager.setMusicMode("menu");
    }
  }

  private registerLifecycleListeners() {
    const onScaleResize = (gameSize: Phaser.Structs.Size) => {
      this.handleResize(gameSize.width, gameSize.height);
    };
    const onFullscreenSync = () => {
      this.hud.syncFullscreenLabel();
      this.overlays.syncFullscreenLabels();
    };
    const onWindowBlur = () => {
      this.input.keyboard?.resetKeys();
      if (this.state === "playing") {
        this.togglePause(true);
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        this.input.keyboard?.resetKeys();
        if (this.state === "playing") {
          this.togglePause(true);
        }
        this.soundManager.setMusicPaused(true);
      } else if (this.state !== "paused") {
        this.soundManager.setMusicPaused(false);
      }
    };

    this.scale.on(Phaser.Scale.Events.RESIZE, onScaleResize);
    this.scale.on(Phaser.Scale.Events.ENTER_FULLSCREEN, onFullscreenSync);
    this.scale.on(Phaser.Scale.Events.LEAVE_FULLSCREEN, onFullscreenSync);
    window.addEventListener("blur", onWindowBlur);
    document.addEventListener("visibilitychange", onVisibilityChange);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, onScaleResize);
      this.scale.off(Phaser.Scale.Events.ENTER_FULLSCREEN, onFullscreenSync);
      this.scale.off(Phaser.Scale.Events.LEAVE_FULLSCREEN, onFullscreenSync);
      window.removeEventListener("blur", onWindowBlur);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      this.time.paused = false;
      this.anims.resumeAll();
      this.tweens.resumeAll();
    });
  }

  private createFireflies() {
    const w = getViewWidth(this);
    const h = getViewHeight(this);

    for (let i = 0; i < 24; i++) {
      const color = i % 3 === 0 ? 0x7dd3fc : 0xfde047;
      const radius = Phaser.Math.FloatBetween(1.6, 3.2);
      const dot = this.add.circle(
        Phaser.Math.Between(0, w),
        Phaser.Math.Between(70, h - 110),
        radius,
        color,
        0.5
      );
      dot.setDepth(DEPTH.FIREFLIES);
      this.fireflies.push({
        dot,
        vx: Phaser.Math.FloatBetween(-0.22, 0.22),
        vy: Phaser.Math.FloatBetween(-0.14, 0.14),
        phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
        speed: Phaser.Math.FloatBetween(0.002, 0.0045),
      });
    }
  }

  private updateFireflies(deltaMs: number, dt: number, worldDeltaX: number) {
    const w = getViewWidth(this);
    const h = getViewHeight(this);

    for (const f of this.fireflies) {
      f.phase += deltaMs * f.speed;
      f.dot.x += f.vx * dt + worldDeltaX * 0.22;
      f.dot.y += (f.vy + Math.sin(f.phase) * 0.18) * dt;
      f.dot.setAlpha(0.18 + (Math.sin(f.phase * 1.4) * 0.5 + 0.5) * 0.58);

      if (f.dot.x < -12) f.dot.x = w + 12;
      else if (f.dot.x > w + 12) f.dot.x = -12;

      if (f.dot.y < 50) f.dot.y = h - 100;
      else if (f.dot.y > h - 90) f.dot.y = 60;
    }
  }

  private handleResize(canvasWidth: number, canvasHeight: number) {
    configureHdCamera(this, canvasWidth, canvasHeight);
    const width = canvasWidth / RENDER_SCALE;
    const height = canvasHeight / RENDER_SCALE;
    const cx = width / 2;
    const dx = cx - this.lastViewCenterX;
    this.lastViewCenterX = cx;

    this.background?.resize(width, height);
    this.vfx?.resize(width, height);
    this.knight?.recenter(cx);

    if (dx !== 0) {
      for (const enemy of this.enemies) {
        enemy.shiftX(dx);
      }
      this.combat?.shiftEntities(dx);
      for (const f of this.fireflies) {
        f.dot.x += dx;
      }
    }

    this.hud?.resize(width);
    this.overlays?.resize(width, height);
    this.shopOverlay?.resize(width, height);
  }

  private toggleFullscreen() {
    this.soundManager.unlock();
    this.soundManager.uiClick();
    if (this.scale.isFullscreen) {
      this.scale.stopFullscreen();
    } else {
      this.scale.startFullscreen();
    }
    this.hud.syncFullscreenLabel();
    this.overlays.syncFullscreenLabels();
  }

  private toggleSound() {
    this.soundManager.toggleMute();
    this.hud.syncAudioLabels();
    this.overlays.syncAudioLabels();
  }

  private toggleMusic() {
    this.soundManager.toggleBgmMute();
    this.hud.syncAudioLabels();
    this.overlays.syncAudioLabels();
  }

  private startGame(mode: GameMode = "classic") {
    this.shopOverlay.closeArmory();
    this.shopOverlay.closeCampShop();
    this.gameMode = mode;
    this.pendingElixirBuff = false;
    this.progression.startNewRun();
    this.knight.applyStats(this.progression.getStats(), true);
    this.waveDirector.reset(mode);
    this.state = "playing";
    this.overlays.setMenuVisible(false);
    this.hud.setVisible(true);
    this.soundManager.unlock();
    this.soundManager.setMusicPaused(false);
    this.waveDirector.startNextWave();
  }

  private openCampShop(completedWave: number, wasBoss: boolean) {
    this.state = "shop";
    this.hitstopFrozen = false;
    this.vfx.clearHitstop();
    this.input.keyboard?.resetKeys();
    this.progression.beginCampVisit();
    this.soundManager.setMusicMode("menu");
    this.shopOverlay.openCampShop(completedWave, wasBoss);
    this.refreshHudSnapshot();
  }

  private handleBuyCampItem(id: CampItemId): boolean {
    if (!this.progression.buyCampItem(id, this.knight.lives)) return false;

    if (id === "heal") {
      this.knight.heal(1);
    } else if (id === "max_hp") {
      this.knight.applyStats(this.progression.getStats(), false);
      this.knight.heal(1);
    } else if (id === "elixir") {
      this.pendingElixirBuff = true;
    } else {
      this.knight.applyStats(this.progression.getStats(), false);
    }

    this.refreshHudSnapshot();
    return true;
  }

  private closeCampShopAndContinue() {
    if (this.state !== "shop") return;
    this.shopOverlay.closeCampShop();
    this.state = "playing";

    if (this.pendingElixirBuff) {
      this.pendingElixirBuff = false;
      this.knight.applyFireBuff(12000);
      this.knight.applyAegisBuff(12000);
      if (this.knight.knight) {
        this.vfx.floatingText(
          this.knight.knight.x,
          this.knight.knight.y - 75,
          "WAR ELIXIR!",
          "#fde047",
          36
        );
        this.vfx.spawnHitSparks(
          this.knight.knight.x,
          this.knight.knight.y,
          0xfde047,
          18
        );
      }
    }

    this.waveDirector.startNextWave();
  }

  private refreshHudSnapshot() {
    this.hud.update({
      knight: this.knight,
      enemies: this.enemies,
      projectiles: this.combat.projectiles,
      score: this.score,
      highScore: this.highScore,
      gold: this.progression.getGold(),
      wave: this.waveDirector.wave,
      waveRemainingToSpawn: this.waveDirector.waveRemainingToSpawn,
      waveBreatherMs: this.waveDirector.waveBreatherMs,
      bossesDefeated: this.waveDirector.bossesDefeated,
      gameMode: this.gameMode,
      combo: this.combo,
      comboTimerMs: this.comboTimerMs,
      comboMultiplier: this.getComboMultiplier(),
      activeBoss: this.waveDirector.activeBoss,
    });
  }

  private togglePause(silent: boolean = false) {
    if (this.state === "playing") {
      this.state = "paused";
      this.hitstopFrozen = false;
      this.vfx.clearHitstop();
      this.overlays.setPauseVisible(true, this.gameMode);
      this.anims.pauseAll();
      this.tweens.pauseAll();
      this.time.paused = true;
      this.soundManager.setMusicPaused(true);
      this.input.keyboard?.resetKeys();
      if (!silent) this.soundManager.uiClick();
    } else if (this.state === "paused") {
      this.state = "playing";
      this.overlays.setPauseVisible(false, this.gameMode);
      this.anims.resumeAll();
      this.tweens.resumeAll();
      this.time.paused = false;
      this.soundManager.setMusicPaused(false);
      if (!silent) this.soundManager.uiClick();
    }
  }

  private restartRun(autoStart: boolean, nextMode?: GameMode) {
    this.hitstopFrozen = false;
    this.vfx.clearHitstop();
    this.anims.resumeAll();
    this.tweens.resumeAll();
    this.time.paused = false;
    this.soundManager.setMusicPaused(false);
    this.scene.restart({ autoStart, mode: nextMode ?? this.gameMode });
  }

  public spawnProjectile(
    x: number,
    y: number,
    goingLeft: boolean,
    type: ProjectileType,
    speedMultiplier: number = 1
  ) {
    this.combat.spawnProjectile(x, y, goingLeft, type, speedMultiplier);
  }

  public spawnMinion(x: number, type: "ronin" | "archer") {
    this.waveDirector.spawnMinion(x, type, this.enemies, this.knight.dead);
  }

  public onPerfectParry(x: number, y: number) {
    this.parryCount++;
    this.incrementCombo();
    this.addScore(15 * this.getComboMultiplier(), x, y - 20);
  }

  public onEnemyKilled(enemy: BaseEnemy) {
    this.kills++;
    this.incrementCombo();

    const mult = this.getComboMultiplier();
    const earned = enemy.scoreValue * mult;
    const x = enemy.sprite?.x ?? getViewCenterX(this);
    const y = enemy.sprite?.y ?? GROUND_Y;

    this.addScore(earned, x, y - 30, mult > 1 ? ` (x${mult})` : "");

    const baseGold = enemy.isBoss
      ? 45 + Math.floor(enemy.scoreValue / 5)
      : Math.max(2, Math.round(enemy.scoreValue / 5));
    this.addGold(baseGold, enemy.isBoss ? x : undefined, enemy.isBoss ? y - 70 : undefined, enemy.isBoss);

    this.waveDirector.onEnemyKilled(enemy, x, y);
    this.combat.maybeSpawnPickup(x, enemy.isBoss, this.knight);
  }

  private getComboMultiplier(): number {
    if (this.combo >= 15) return 5;
    if (this.combo >= 10) return 4;
    if (this.combo >= 6) return 3;
    if (this.combo >= 3) return 2;
    return 1;
  }

  private incrementCombo() {
    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.comboTimerMs = COMBO_DURATION_MS;
    this.hud.triggerComboPop();
  }

  private resetCombo() {
    this.combo = 0;
    this.comboTimerMs = 0;
  }

  private addGold(
    baseAmount: number,
    x?: number,
    y?: number,
    showPopup: boolean = true
  ): number {
    const earned = this.progression.addGold(baseAmount, true);
    this.hud.triggerGoldPop();
    if (showPopup && x !== undefined && y !== undefined) {
      this.vfx.floatingText(x, y, `+${earned} GOLD!`, "#fde047", 30);
    }
    return earned;
  }

  private addScore(
    amount: number,
    x?: number,
    y?: number,
    suffix: string = ""
  ) {
    this.score += amount;

    if (x !== undefined && y !== undefined) {
      this.vfx.floatingText(x, y, `+${amount}${suffix}`, "#ffff55", 34);
    }

    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.isNewRecord = true;
      localStorage.setItem(STORAGE_KEYS.HIGH_SCORE, String(this.highScore));
    }
  }

  private pollGamepadStart(): boolean {
    const pad = this.input.gamepad?.pad1;
    const pressed = Boolean(pad?.connected && pad.buttons[9]?.pressed);
    const justPressed = pressed && !this.prevPadStart;
    this.prevPadStart = pressed;
    return justPressed;
  }

  public update(_time: number, delta: number) {
    const deltaMs = Math.min(delta, 50);
    const dt = deltaMs / 16.6667;
    const padStartJustPressed = this.pollGamepadStart();

    if (Phaser.Input.Keyboard.JustDown(this.keyM)) {
      this.toggleSound();
    }
    if (Phaser.Input.Keyboard.JustDown(this.keyN)) {
      this.toggleMusic();
    }

    if (this.shopOverlay.isArmoryOpen()) {
      if (Phaser.Input.Keyboard.JustDown(this.keyEsc) || padStartJustPressed) {
        this.soundManager.uiClick();
        this.shopOverlay.closeArmory();
      }
      if (this.state === "menu") {
        this.background.update(0.22 * dt);
        this.updateFireflies(deltaMs, dt, -0.8 * dt);
        this.knight.update(deltaMs, false);
      }
      return;
    }

    if (this.state === "menu") {
      this.background.update(0.22 * dt);
      this.updateFireflies(deltaMs, dt, -0.8 * dt);
      this.knight.update(deltaMs, false);
      if (Phaser.Input.Keyboard.JustDown(this.keyEnter) || padStartJustPressed) {
        this.soundManager.unlock();
        this.soundManager.uiClick();
        this.startGame("classic");
      }
      return;
    }

    if (this.state === "shop") {
      this.background.update(0.14 * dt);
      this.updateFireflies(deltaMs, dt, -0.4 * dt);
      this.knight.update(0, false);
      if (
        Phaser.Input.Keyboard.JustDown(this.keyEnter) ||
        Phaser.Input.Keyboard.JustDown(this.keyEsc) ||
        padStartJustPressed
      ) {
        this.soundManager.uiClick();
        this.closeCampShopAndContinue();
      }
      return;
    }

    if (
      (this.state === "playing" || this.state === "paused") &&
      (Phaser.Input.Keyboard.JustDown(this.keyEsc) ||
        Phaser.Input.Keyboard.JustDown(this.keyP) ||
        padStartJustPressed)
    ) {
      this.togglePause();
      return;
    }

    if (this.state === "paused") {
      return;
    }

    if (this.state === "gameover") {
      if (
        Phaser.Input.Keyboard.JustDown(this.keyR) ||
        Phaser.Input.Keyboard.JustDown(this.keyEnter) ||
        padStartJustPressed
      ) {
        this.soundManager.uiClick();
        this.restartRun(true);
      }
      return;
    }

    if (this.vfx.consumeHitstop(deltaMs)) {
      if (!this.hitstopFrozen) {
        this.hitstopFrozen = true;
        this.anims.pauseAll();
        this.time.paused = true;
      }
      return;
    } else if (this.hitstopFrozen) {
      this.hitstopFrozen = false;
      this.anims.resumeAll();
      this.time.paused = false;
    }

    if (!this.knight.dead) {
      this.elapsedRunMs += deltaMs;
    }

    if (this.combo > 0) {
      this.comboTimerMs -= deltaMs;
      if (this.comboTimerMs <= 0) {
        this.resetCombo();
      }
    }

    this.waveDirector.update(deltaMs, this.enemies, this.knight.dead);

    let worldSpeed = this.knight.update(deltaMs, !this.knight.dead);
    worldSpeed = this.combat.getAdjustedWorldSpeed(
      worldSpeed,
      this.knight,
      this.enemies
    );
    const worldDeltaX = worldSpeed * dt;

    for (const enemy of this.enemies) {
      enemy.update(deltaMs, dt, worldDeltaX);
    }
    this.enemies = this.enemies.filter((e) => !e.isFullyDead);

    this.combat.updateProjectiles(dt, worldDeltaX, this.knight, this.enemies);
    this.combat.updatePickups(
      deltaMs,
      dt,
      worldDeltaX,
      this.knight,
      this.enemies
    );

    this.background.update(worldDeltaX * -0.085);
    this.updateFireflies(deltaMs, dt, worldDeltaX);

    this.refreshHudSnapshot();

    if (this.knight.dead && this.state === "playing") {
      this.state = "gameover";
      this.soundManager.setMusicMode("menu");
      this.hud.hideCombatIndicators();
      this.time.delayedCall(650, () => {
        this.overlays.showGameOverOverlay({
          score: this.score,
          highScore: this.highScore,
          isNewRecord: this.isNewRecord,
          gameMode: this.gameMode,
          wave: this.waveDirector.wave,
          bossesDefeated: this.waveDirector.bossesDefeated,
          bestBosses: this.waveDirector.bestBosses,
          kills: this.kills,
          maxCombo: this.maxCombo,
          parryCount: this.parryCount,
          elapsedRunMs: this.elapsedRunMs,
          runGoldEarned: this.progression.getRunGoldEarned(),
          totalGold: this.progression.getGold(),
        });
      });
    }
  }
}
