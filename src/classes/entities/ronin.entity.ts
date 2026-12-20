import Phaser from "phaser";
import { DEPTH, ENTITY_Y, GROUND_Y, ronin_constants } from "../../constants";
import { centerHitbox, createHitbox } from "../../utils/hitbox.helper";
import { getViewWidth } from "../../utils/viewport.helper";
import { BaseEnemy, type EnemySceneBridge } from "./base-enemy.entity";
import type { Knight } from "./knight.entity";

const RONIN = ronin_constants;

export class Ronin extends BaseEnemy {
  private bossTier: number = 1;
  private enraged: boolean = false;
  private comboHitsRemaining: number = 0;
  private comboDelayRemaining: number = 0;
  private shadowDashCooldown: number = 0;
  private shadowDashRemaining: number = 0;
  private shadowDashDir: number = -1;
  private afterimageTimer: number = 0;

  constructor(
    scene: EnemySceneBridge,
    isBoss: boolean = false,
    bossTier: number = 1
  ) {
    super(scene);
    this.isBoss = isBoss;
    this.bossTier = Math.max(1, bossTier);
    this.maxHp = isBoss ? 6 + (this.bossTier - 1) * 3 : 1;
    this.hp = this.maxHp;
    this.scoreValue = isBoss ? 150 + (this.bossTier - 1) * 75 : 10;
    this.bossName = isBoss
      ? this.bossTier > 1
        ? `SHADOW RONIN MK.${this.bossTier}`
        : "SHADOW RONIN"
      : "";
  }

  public init(spawnSide?: "left" | "right") {
    const { x, facingLeft } = this.getSpawnX(spawnSide);
    const y = this.isBoss ? ENTITY_Y.RONIN_BOSS : ENTITY_Y.RONIN;
    this.sprite = this.scene.add.sprite(x, y, RONIN[0].spriteKey);
    this.sprite.setScale(this.isBoss ? 3.9 : 3);
    this.sprite.setFlipX(facingLeft);
    this.sprite.setDepth(this.isBoss ? DEPTH.BOSS : DEPTH.ENEMY);

    this.ensureAnimations(RONIN);
    this.createHpBar();

    this.hitbox = createHitbox(
      x,
      GROUND_Y,
      this.isBoss ? 56 : 44,
      this.isBoss ? 136 : 120
    );
    this.range = createHitbox(x, GROUND_Y, this.isBoss ? 135 : 95, 10);

    this.sprite.on(
      "animationupdate",
      (
        anim: Phaser.Animations.Animation,
        frame: Phaser.Animations.AnimationFrame
      ) => {
        if (!this.sprite || this.dead || anim.key !== "ronin_attack") return;

        if (frame.index === 6) {
          this.emitAttackTelegraph(
            this.isBoss ? 54 : 38,
            this.isBoss ? -22 : -14,
            this.isBoss ? 0xe879f9 : 0xff5555
          );
        }

        if (frame.index === 10 && !this.attackHitbox) {
          const reach = this.isBoss ? 86 : 62;
          this.attackHitbox = createHitbox(
            this.sprite.flipX ? this.sprite.x - reach : this.sprite.x + reach,
            GROUND_Y,
            this.isBoss ? 84 : 68,
            110
          );
        }

        if (frame.index >= 17 && this.attackHitbox) {
          this.destroyAttackHitbox();
        }
      }
    );

    this.sprite.on("animationcomplete", (anim: Phaser.Animations.Animation) => {
      if (anim.key === "ronin_attack") {
        this.destroyAttackHitbox();
        this.isAttacking = false;
        this.canIdle = true;

        if (
          this.isBoss &&
          !this.dead &&
          this.stunnedRemaining <= 0 &&
          this.comboHitsRemaining > 0
        ) {
          this.comboHitsRemaining--;
          this.comboDelayRemaining = Math.max(
            240,
            340 - (this.bossTier - 1) * 20
          );
          return;
        }

        if (this.sprite) {
          const tierBoost = Math.min(0.16, (this.bossTier - 1) * 0.04);
          this.sprite.anims.timeScale = (this.enraged ? 1.05 : 0.95) + tierBoost;
        }
        this.attackReloadRemaining = this.getAttackReloadMs();

        const blinkChance = this.enraged
          ? Math.min(0.7, 0.45 + (this.bossTier - 1) * 0.1)
          : this.bossTier >= 2
          ? 0.25
          : 0;
        if (
          this.isBoss &&
          blinkChance > 0 &&
          !this.dead &&
          this.stunnedRemaining <= 0 &&
          Math.random() < blinkChance
        ) {
          this.performShadowBlink();
        }
      }
      this.handleDeathFade(anim.key);
    });
  }

  private launchComboFollowUp() {
    if (!this.sprite || this.dead || this.stunnedRemaining > 0) return;
    const knight = this.scene.knight;
    if (!knight.knight || knight.dead) {
      this.comboHitsRemaining = 0;
      this.attackReloadRemaining = this.getAttackReloadMs();
      return;
    }

    this.sprite.setFlipX(knight.knight.x < this.sprite.x);
    this.isAttacking = true;
    this.canIdle = false;
    this.attackHitConsumed = false;
    const tierBoost = Math.min(0.18, (this.bossTier - 1) * 0.05);
    this.sprite.anims.timeScale = (this.enraged ? 1.08 : 0.96) + tierBoost;
    this.playAnim("ronin_attack", false);
    this.scene.soundManager.swordSwing(false);
  }

  private performShadowBlink() {
    const knight = this.scene.knight;
    if (!this.sprite || !knight.knight || knight.dead) return;

    this.scene.vfx.spawnArcaneBurst(this.sprite.x, this.sprite.y, 0xa855f7);
    this.scene.soundManager.bossBlink();

    const behindOffset = knight.knight.flipX ? 145 : -145;
    const screenW = getViewWidth(this.scene);
    this.sprite.x = Phaser.Math.Clamp(
      knight.knight.x + behindOffset,
      70,
      screenW - 70
    );
    this.sprite.setFlipX(knight.knight.x < this.sprite.x);
    this.scene.vfx.spawnArcaneBurst(this.sprite.x, this.sprite.y, 0xe879f9);
    this.scene.vfx.floatingText(
      this.sprite.x,
      this.sprite.y - 95,
      "BLINK!",
      "#e879f9",
      28
    );
    this.attackReloadRemaining = 1150;
  }

  public applyStun(durationMs: number, pushFromX: number) {
    this.comboHitsRemaining = 0;
    this.comboDelayRemaining = 0;
    this.shadowDashRemaining = 0;
    super.applyStun(durationMs, pushFromX);
  }

  protected onDamagedButAlive() {
    if (!this.sprite || !this.isBoss) return;
    if (!this.enraged && this.hp <= Math.ceil(this.maxHp / 2)) {
      this.enraged = true;
      this.sprite.anims.timeScale = 1.05;
      this.scene.soundManager.bossWarning();
      this.scene.vfx.spawnArcaneBurst(this.sprite.x, this.sprite.y, 0xe879f9);
      this.scene.vfx.shake(200, 0.009);
      this.scene.vfx.floatingText(
        this.sprite.x,
        this.sprite.y - 105,
        "SHADOW RAGE!",
        "#e879f9",
        34
      );
    }
  }

  public attack() {
    if (
      !this.sprite ||
      this.dead ||
      this.isAttacking ||
      this.comboDelayRemaining > 0 ||
      this.attackReloadRemaining > 0 ||
      this.stunnedRemaining > 0
    ) {
      return;
    }
    if (this.isBoss) {
      this.comboHitsRemaining = this.enraged && this.bossTier >= 2 ? 2 : 1;
      const tierBoost = Math.min(0.18, (this.bossTier - 1) * 0.05);
      this.sprite.anims.timeScale = (this.enraged ? 1.06 : 0.94) + tierBoost;
    }
    super.attack();
  }

  protected updateBehavior(dt: number, knight: Knight) {
    if (!this.sprite || !knight.knight) return;
    if (knight.dead) {
      this.idle();
      return;
    }

    if (this.comboDelayRemaining > 0) {
      this.sprite.setFlipX(knight.knight.x < this.sprite.x);
      this.canIdle = true;
      return;
    }

    if (this.isBoss && this.shadowDashRemaining > 0) {
      this.sprite.x += this.shadowDashDir * (this.enraged ? 10.2 : 8.8) * dt;
      this.afterimageTimer += dt * 16.6667;
      if (this.afterimageTimer >= 45) {
        this.afterimageTimer = 0;
        this.scene.vfx.spawnDashAfterimage(
          this.sprite,
          this.enraged ? 0xf43f5e : 0xa855f7
        );
      }
      if (Math.abs(knight.knight.x - this.sprite.x) < 130) {
        this.shadowDashRemaining = 0;
      }
      return;
    }

    const dx = knight.knight.x - this.sprite.x;
    const dist = Math.abs(dx);

    if (
      this.isBoss &&
      !this.isAttacking &&
      this.shadowDashCooldown <= 0 &&
      dist > 270 &&
      dist < 650
    ) {
      this.shadowDashDir = dx < 0 ? -1 : 1;
      this.sprite.setFlipX(dx < 0);
      this.shadowDashRemaining = 260;
      this.shadowDashCooldown = this.enraged ? 3800 : 5000;
      this.scene.soundManager.bossBlink();
      this.playAnim("ronin_walk", true);
      return;
    }

    super.updateBehavior(dt, knight);
  }

  public update(deltaMs: number, dt: number, worldDeltaX: number) {
    if (this.shadowDashCooldown > 0) {
      this.shadowDashCooldown = Math.max(0, this.shadowDashCooldown - deltaMs);
    }
    if (this.shadowDashRemaining > 0) {
      this.shadowDashRemaining = Math.max(0, this.shadowDashRemaining - deltaMs);
    }
    if (this.comboDelayRemaining > 0) {
      if (this.dead || this.stunnedRemaining > 0) {
        this.comboDelayRemaining = 0;
        this.comboHitsRemaining = 0;
      } else {
        this.comboDelayRemaining -= deltaMs;
        if (this.comboDelayRemaining <= 0) {
          this.comboDelayRemaining = 0;
          this.launchComboFollowUp();
        }
      }
    }
    super.update(deltaMs, dt, worldDeltaX);
  }

  protected applyIdleTint() {
    if (!this.sprite) return;
    if (this.enraged) {
      this.sprite.setTint(0xf43f5e);
    } else if (this.isBoss) {
      this.sprite.setTint(0xc084fc);
    } else {
      this.sprite.clearTint();
    }
  }

  protected getIdleAnim(): string {
    return "ronin_idle";
  }
  protected getWalkAnim(): string {
    return "ronin_walk";
  }
  protected getAttackAnim(): string {
    return "ronin_attack";
  }
  protected getDeathAnim(): string {
    return "ronin_death";
  }
  protected getWalkSpeed(): number {
    const tierAdd = this.isBoss ? Math.min(1.0, (this.bossTier - 1) * 0.25) : 0;
    if (this.enraged) return 4.9 + tierAdd;
    return (this.isBoss ? 4.4 : 4.1) + tierAdd;
  }
  protected getAttackReloadMs(): number {
    if (!this.isBoss) return 2100;
    const base = this.enraged ? 1900 : 2350;
    return Math.max(1450, base - (this.bossTier - 1) * 140);
  }
  protected getHpBarOffsetY(): number {
    return this.isBoss ? -96 : -70;
  }

  protected updateHitboxPositions() {
    if (!this.sprite) return;
    centerHitbox(this.hitbox, this.sprite.x, GROUND_Y);
    centerHitbox(this.range, this.sprite.x, GROUND_Y);
    if (this.attackHitbox) {
      const reach = this.isBoss ? 86 : 62;
      centerHitbox(
        this.attackHitbox,
        this.sprite.flipX ? this.sprite.x - reach : this.sprite.x + reach,
        GROUND_Y
      );
    }
  }
}
