import Phaser from "phaser";
import {
  Archer,
  BaseEnemy,
  Necromancer,
  Paladin,
  Ronin,
  type EnemySceneBridge,
} from "../classes";
import {
  GROUND_Y,
  STORAGE_KEYS,
  type BossKind,
  type GameMode,
} from "../constants";
import type { MusicMode } from "./sound.manager";

export interface WaveDirectorCallbacks {
  onEnemySpawned: (enemy: BaseEnemy) => void;
  onShowBanner: (text: string, color: string) => void;
  onBossSpawned: (
    boss: BaseEnemy,
    bannerColor: string,
    barColor: number,
    atmosphereTint: number
  ) => void;
  onBossCleared: () => void;
  onAtmosphereChange: (tint: number | null) => void;
  onMusicModeChange: (mode: MusicMode) => void;
  onOpenCampShop: (completedWave: number, wasBoss: boolean) => void;
}

export class WaveDirector {
  public wave: number = 0;
  public waveRemainingToSpawn: number = 0;
  public waveBreatherMs: number = 0;
  public activeBoss: BaseEnemy | null = null;
  public bossesDefeated: number = 0;
  public bestWave: number = 1;
  public bestBosses: number = 0;
  public gameMode: GameMode = "classic";

  private scene: EnemySceneBridge;
  private callbacks: WaveDirectorCallbacks;
  private waveSpawnTimerMs: number = 0;
  private waveSpawnDelayMs: number = 2200;
  private unlockedTypes: Set<string> = new Set(["Ronin"]);
  private bossTypeCounts: Record<BossKind, number> = {
    ronin: 0,
    archer: 0,
    necromancer: 0,
    paladin: 0,
  };
  private bossBag: BossKind[] = [];
  private lastBossKind: BossKind | null = null;
  private lastWaveWasBoss: boolean = false;
  private shopOpenedForWave: number = 0;

  constructor(scene: EnemySceneBridge, callbacks: WaveDirectorCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.bestWave = parseInt(
      localStorage.getItem(STORAGE_KEYS.BEST_WAVE) || "1",
      10
    );
    this.bestBosses = parseInt(
      localStorage.getItem(STORAGE_KEYS.BEST_BOSSES) || "0",
      10
    );
  }

  public reset(mode: GameMode) {
    this.gameMode = mode;
    this.wave = 0;
    this.waveRemainingToSpawn = 0;
    this.waveSpawnTimerMs = 0;
    this.waveSpawnDelayMs = 2200;
    this.waveBreatherMs = 0;
    this.activeBoss = null;
    this.bossesDefeated = 0;
    this.unlockedTypes = new Set(["Ronin"]);
    this.bossTypeCounts = {
      ronin: 0,
      archer: 0,
      necromancer: 0,
      paladin: 0,
    };
    this.bossBag = [];
    this.lastBossKind = null;
    this.lastWaveWasBoss = false;
    this.shopOpenedForWave = 0;
  }

  private drawNextRandomBossKind(): BossKind {
    if (this.bossBag.length === 0) {
      this.bossBag = Phaser.Utils.Array.Shuffle([
        "ronin",
        "archer",
        "necromancer",
        "paladin",
      ]);
      if (this.lastBossKind && this.bossBag[0] === this.lastBossKind) {
        const swapIdx = Phaser.Math.Between(1, this.bossBag.length - 1);
        const tmp = this.bossBag[0];
        this.bossBag[0] = this.bossBag[swapIdx];
        this.bossBag[swapIdx] = tmp;
      }
    }
    const kind = this.bossBag.shift()!;
    this.lastBossKind = kind;
    return kind;
  }

  private spawnBoss(kind: BossKind, tier: number, labelPrefix: string) {
    let boss: BaseEnemy;
    let bannerColor = "#ff5555";
    let barColor = 0xef4444;
    let atmosphereTint = 0xfca5a5;

    if (kind === "ronin") {
      boss = new Ronin(this.scene, true, tier);
      bannerColor = "#e879f9";
      barColor = 0xc084fc;
      atmosphereTint = 0xd8b4fe;
    } else if (kind === "archer") {
      boss = new Archer(this.scene, true, tier);
      bannerColor = "#34d399";
      barColor = 0x10b981;
      atmosphereTint = 0xa7f3d0;
    } else if (kind === "necromancer") {
      boss = new Necromancer(this.scene, true, tier);
      bannerColor = "#c084fc";
      barColor = 0xa855f7;
      atmosphereTint = 0xc4b5fd;
    } else {
      boss = new Paladin(this.scene, true, tier);
      bannerColor = "#ff5555";
      barColor = 0xef4444;
      atmosphereTint = 0xfca5a5;
    }

    this.callbacks.onShowBanner(`${labelPrefix}  вЂ”  ${boss.bossName}!`, bannerColor);
    this.scene.soundManager.bossWarning();
    this.callbacks.onMusicModeChange("boss");

    const spawnSide = Math.random() < 0.5 ? "left" : "right";
    boss.init(spawnSide);
    this.activeBoss = boss;
    this.callbacks.onEnemySpawned(boss);
    this.callbacks.onBossSpawned(boss, bannerColor, barColor, atmosphereTint);
  }

  public startNextWave() {
    this.wave++;

    if (this.gameMode === "boss_rush") {
      this.lastWaveWasBoss = true;
      const kind = this.drawNextRandomBossKind();
      this.bossTypeCounts[kind]++;
      const tier = this.bossTypeCounts[kind];

      this.spawnBoss(kind, tier, `BOSS FIGHT ${this.wave}`);
      this.waveRemainingToSpawn = 0;
      return;
    }

    if (this.wave > this.bestWave) {
      this.bestWave = this.wave;
      localStorage.setItem(STORAGE_KEYS.BEST_WAVE, String(this.bestWave));
    }

    const isBossWave = this.wave % 5 === 0;
    this.lastWaveWasBoss = isBossWave;
    const bossCycle = Math.floor(this.wave / 5);

    if (isBossWave) {
      const order: BossKind[] = ["ronin", "archer", "necromancer", "paladin"];
      const kind = order[(bossCycle - 1) % 4];
      this.bossTypeCounts[kind]++;
      const bossTier = this.bossTypeCounts[kind];

      this.spawnBoss(kind, bossTier, `BOSS WAVE ${this.wave}`);

      this.waveRemainingToSpawn = 2 + bossTier;
      this.waveSpawnDelayMs = Math.max(1500, 2700 - this.wave * 55);
      this.waveSpawnTimerMs = 2400;
    } else {
      this.callbacks.onAtmosphereChange(null);
      this.callbacks.onMusicModeChange("combat");

      if (this.wave === 2 && !this.unlockedTypes.has("Archer")) {
        this.unlockedTypes.add("Archer");
        this.callbacks.onShowBanner("WAVE 2  вЂ”  ARCHER UNLEASHED!", "#ffaa33");
      } else if (this.wave === 3 && !this.unlockedTypes.has("Necromancer")) {
        this.unlockedTypes.add("Necromancer");
        this.callbacks.onShowBanner(
          "WAVE 3  вЂ”  NECROMANCER UNLEASHED!",
          "#c084fc"
        );
      } else if (this.wave === 4 && !this.unlockedTypes.has("Paladin")) {
        this.unlockedTypes.add("Paladin");
        this.callbacks.onShowBanner("WAVE 4  вЂ”  PALADIN UNLEASHED!", "#f97316");
      } else {
        this.callbacks.onShowBanner(`WAVE ${this.wave}`, "#fde047");
      }

      this.scene.soundManager.waveStart();
      this.waveRemainingToSpawn = Math.min(20, 3 + this.wave * 2);
      this.waveSpawnDelayMs = Math.max(950, 2350 - this.wave * 115);
      this.waveSpawnTimerMs = 650;
    }
  }

  private spawnWaveEnemy(knightDead: boolean) {
    if (knightDead || this.waveRemainingToSpawn <= 0) return;

    const pool: Array<() => BaseEnemy> = [() => new Ronin(this.scene)];
    if (this.wave >= 2) pool.push(() => new Archer(this.scene));
    if (this.wave >= 3) pool.push(() => new Necromancer(this.scene));
    if (this.wave >= 4) pool.push(() => new Paladin(this.scene, false));

    const factory = Phaser.Utils.Array.GetRandom(pool);
    const enemy = factory();
    enemy.init();
    this.callbacks.onEnemySpawned(enemy);
    this.waveRemainingToSpawn--;
  }

  public spawnMinion(
    x: number,
    type: "ronin" | "archer",
    enemies: BaseEnemy[],
    knightDead: boolean
  ) {
    const aliveEnemies = enemies.filter((e) => !e.dead).length;
    if (aliveEnemies >= 9 || knightDead) return;

    const minion =
      type === "archer" ? new Archer(this.scene) : new Ronin(this.scene);
    minion.init();
    if (minion.sprite) {
      minion.sprite.x = x;
      this.scene.vfx.spawnArcaneBurst(x, GROUND_Y, 0xc084fc);
    }
    this.callbacks.onEnemySpawned(minion);
  }

  public onEnemyKilled(enemy: BaseEnemy, x: number, y: number) {
    if (enemy !== this.activeBoss) return;

    this.activeBoss = null;
    this.bossesDefeated++;
    if (
      this.gameMode === "boss_rush" &&
      this.bossesDefeated > this.bestBosses
    ) {
      this.bestBosses = this.bossesDefeated;
      localStorage.setItem(STORAGE_KEYS.BEST_BOSSES, String(this.bestBosses));
    }

    this.scene.vfx.spawnNovaRing(x, y - 20, 0xfde047);
    this.callbacks.onShowBanner("BOSS DEFEATED!", "#fde047");
    this.callbacks.onBossCleared();
    if (this.gameMode === "classic") {
      this.callbacks.onMusicModeChange("combat");
    }
  }

  public update(deltaMs: number, enemies: BaseEnemy[], knightDead: boolean) {
    if (knightDead) return;

    if (this.waveBreatherMs > 0) {
      this.waveBreatherMs -= deltaMs;
      if (this.waveBreatherMs <= 0) {
        const shouldOpenShop =
          this.shopOpenedForWave !== this.wave &&
          (this.gameMode === "boss_rush" ||
            this.lastWaveWasBoss ||
            this.wave % 2 === 0);

        if (shouldOpenShop) {
          this.shopOpenedForWave = this.wave;
          this.callbacks.onOpenCampShop(this.wave, this.lastWaveWasBoss);
        } else {
          this.startNextWave();
        }
      }
    } else if (this.waveRemainingToSpawn > 0) {
      this.waveSpawnTimerMs -= deltaMs;
      if (this.waveSpawnTimerMs <= 0) {
        this.spawnWaveEnemy(knightDead);
        this.waveSpawnTimerMs = this.waveSpawnDelayMs;
      }
    } else {
      const anyAlive = enemies.some((e) => !e.dead);
      if (!anyAlive) {
        this.waveBreatherMs = this.lastWaveWasBoss ? 2600 : 1850;
      }
    }
  }
}
