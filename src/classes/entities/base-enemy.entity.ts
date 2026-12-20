import Phaser from "phaser";
import { DEPTH, MAX_OFFSCREEN_LEASH } from "../../constants";
import type { SoundManager } from "../../systems/sound.manager";
import type { VfxManager } from "../../systems/vfx.manager";
import { createText } from "../../utils/text.helper";
import { getViewWidth } from "../../utils/viewport.helper";
import type { Knight, KnightAttackTag } from "./knight.entity";
import type { ProjectileType } from "../projectile.class";

export interface EnemyAnimConfig {
  spriteKey: string;
  spritePath: string;
  spriteConfiguration: Phaser.Types.Textures.SpriteSheetConfig;
  animationKey: string;
  animConfiguration: Phaser.Types.Animations.GenerateFrameNumbers;
  frameRate: number;
  repeat: number;
}

export interface EnemySceneBridge extends Phaser.Scene {
  knight: Knight;
  soundManager: SoundManager;
  vfx: VfxManager;
  spawnProjectile(
    x: number,
    y: number,
    goingLeft: boolean,
    type: ProjectileType,
    speedMultiplier?: number
  ): void;
  spawnMinion(x: number, type: "ronin" | "archer"): void;
  onEnemyKilled(enemy: BaseEnemy): void;
  onPerfectParry(x: number, y: number): void;
}

const HP_BAR_WIDTH = 54;
let NEXT_ENEMY_ID = 1;

export abstract class BaseEnemy {
  public readonly id: number = NEXT_ENEMY_ID++;
  public scene: EnemySceneBridge;
  public sprite?: Phaser.GameObjects.Sprite;

  public canIdle: boolean = true;
  public dead: boolean = false;
  public isFullyDead: boolean = false;
  public isAttacking: boolean = false;
  public attackReloadRemaining: number = 0;

  public maxHp: number = 1;
  public hp: number = 1;
  public scoreValue: number = 1;
  public isBoss: boolean = false;
  public bossName: string = "";

  public stunnedRemaining: number = 0;
  protected knockbackVx: number = 0;
  protected hitFlashRemaining: number = 0;
  protected lastHitSwingId: number = -1;
  protected lastDashShockId: number = -1;
  protected attackHitConsumed: boolean = false;

  public hitbox?: Phaser.Geom.Rectangle;
  public range?: Phaser.Geom.Rectangle;
  public attackHitbox?: Phaser.Geom.Rectangle;

  protected hpBarBg?: Phaser.GameObjects.Rectangle;
  protected hpBarFill?: Phaser.GameObjects.Rectangle;
  protected statusText?: Phaser.GameObjects.Text;

  constructor(scene: EnemySceneBridge) {
    this.scene = scene;
  }

  public abstract init(spawnSide?: "left" | "right"): void;
  protected abstract getIdleAnim(): string;
  protected abstract getWalkAnim(): string;
  protected abstract getAttackAnim(): string;
  protected abstract getDeathAnim(): string;
  protected abstract getWalkSpeed(): number;
  protected abstract getAttackReloadMs(): number;
  protected abstract updateHitboxPositions(): void;
  protected abstract getHpBarOffsetY(): number;

  protected ensureAnimations(constants: EnemyAnimConfig[]) {
    constants.forEach((element) => {
      if (!this.scene.anims.exists(element.animationKey)) {
        this.scene.anims.create({
          key: element.animationKey,
          frames: this.scene.anims.generateFrameNumbers(
            element.spriteKey,
            element.animConfiguration
          ),
          frameRate: element.frameRate,
          repeat: element.repeat,
        });
      }
    });
  }

  protected getSpawnX(spawnSide?: "left" | "right"): {
    x: number;
    facingLeft: boolean;
  } {
    const side = spawnSide ?? (Math.random() < 0.5 ? "left" : "right");
    if (side === "left") {
      return { x: -45, facingLeft: false };
    }
    return { x: getViewWidth(this.scene) + 45, facingLeft: true };
  }

  protected emitAttackTelegraph(
    offsetX: number,
    offsetY: number,
    color: number = 0xff5555
  ) {
    if (!this.sprite || this.dead) return;
    const x = this.sprite.x + (this.sprite.flipX ? -offsetX : offsetX);
    const y = this.sprite.y + offsetY;
    this.scene.vfx.spawnAttackTelegraph(x, y, color);
    this.scene.soundManager.enemyTelegraph();
  }

  protected createHpBar() {
    if (!this.sprite || this.maxHp <= 1 || this.isBoss) return;
    const y = this.sprite.y + this.getHpBarOffsetY();

    this.hpBarBg = this.scene.add.rectangle(
      this.sprite.x,
      y,
      HP_BAR_WIDTH + 4,
      10,
      0x11111a,
      0.85
    );
    this.hpBarBg.setDepth(DEPTH.HP_BAR_BG);

    this.hpBarFill = this.scene.add.rectangle(
      this.sprite.x - HP_BAR_WIDTH / 2,
      y,
      HP_BAR_WIDTH,
      6,
      0xff6b35,
      1
    );
    this.hpBarFill.setOrigin(0, 0.5);
    this.hpBarFill.setDepth(DEPTH.HP_BAR_FILL);

    this.hpBarBg.setVisible(false);
    this.hpBarFill.setVisible(false);
  }

  protected updateHpBar() {
    if (!this.sprite || !this.hpBarBg || !this.hpBarFill) return;
    const y = this.sprite.y + this.getHpBarOffsetY();
    const ratio = Phaser.Math.Clamp(this.hp / this.maxHp, 0, 1);

    this.hpBarBg.setPosition(this.sprite.x, y);
    this.hpBarFill.setPosition(this.sprite.x - HP_BAR_WIDTH / 2, y);
    this.hpBarFill.width = Math.max(0, HP_BAR_WIDTH * ratio);

    if (this.hp < this.maxHp) {
      this.hpBarBg.setVisible(true);
      this.hpBarFill.setVisible(true);
    }
  }

  protected destroyHpBar() {
    this.hpBarBg?.destroy();
    this.hpBarBg = undefined;
    this.hpBarFill?.destroy();
    this.hpBarFill = undefined;
  }

  protected showStatusLabel(text: string, color: string) {
    if (!this.sprite) return;
    if (!this.statusText) {
      this.statusText = createText(
        this.scene,
        this.sprite.x,
        this.sprite.y + this.getHpBarOffsetY() - 22,
        text,
        {
          font: "normal 22px custom",
          color,
          stroke: "#000000",
          strokeThickness: 4,
        }
      );
      this.statusText.setOrigin(0.5, 0.5);
      this.statusText.setDepth(DEPTH.STATUS_TEXT);
    } else {
      this.statusText.setText(text);
      this.statusText.setColor(color);
      this.statusText.setVisible(true);
    }
  }

  protected hideStatusLabel() {
    this.statusText?.setVisible(false);
  }

  protected playAnim(key: string, ignoreIfPlaying: boolean = true) {
    if (!this.sprite) return;
    this.sprite.play(key, ignoreIfPlaying);
  }

  public idle() {
    this.playAnim(this.getIdleAnim(), true);
  }

  public attack() {
    if (
      !this.sprite ||
      this.dead ||
      this.isAttacking ||
      this.attackReloadRemaining > 0 ||
      this.stunnedRemaining > 0
    ) {
      return;
    }
    this.isAttacking = true;
    this.canIdle = false;
    this.attackHitConsumed = false;
    this.playAnim(this.getAttackAnim(), true);
  }

  public walk(dx: number) {
    if (
      !this.sprite ||
      this.dead ||
      this.isAttacking ||
      this.stunnedRemaining > 0
    ) {
      return;
    }
    this.canIdle = false;
    this.playAnim(this.getWalkAnim(), true);
    this.sprite.x += dx;
  }

  public applyStun(durationMs: number, pushFromX: number) {
    if (!this.sprite || this.dead) return;
    this.stunnedRemaining = Math.max(this.stunnedRemaining, durationMs);
    this.isAttacking = false;
    this.canIdle = true;
    this.destroyAttackHitbox();
    const dir = this.sprite.x >= pushFromX ? 1 : -1;
    this.knockbackVx = dir * (this.isBoss ? 7.5 : 11);
    this.showStatusLabel("STUNNED!", "#ffe066");
    this.idle();
  }

  public takeHit(
    damage: number,
    sourceX: number,
    swingId?: number,
    fromReflectedProjectile: boolean = false,
    knockbackMultiplier: number = 1,
    attackTag: KnightAttackTag = "normal"
  ) {
    if (!this.sprite || this.dead) return;
    if (swingId !== undefined && swingId === this.lastHitSwingId) return;
    if (swingId !== undefined) this.lastHitSwingId = swingId;

    const bonusDmg = this.stunnedRemaining > 0 ? 1 : 0;
    const totalDamage = damage + bonusDmg;
    this.hp -= totalDamage;

    const pushDir = this.sprite.x >= sourceX ? 1 : -1;
    this.knockbackVx = pushDir * (this.isBoss ? 5.5 : 9.5) * knockbackMultiplier;
    this.hitFlashRemaining = 110;

    if (attackTag === "riposte") {
      this.scene.vfx.floatingText(
        this.sprite.x,
        this.sprite.y - 72,
        "RIPOSTE!",
        "#fde047",
        34
      );
      this.scene.vfx.triggerHitstop(72);
      this.scene.vfx.shake(170, 0.0095);
    } else if (attackTag === "finisher") {
      this.scene.vfx.floatingText(
        this.sprite.x,
        this.sprite.y - 64,
        "CLEAVE!",
        "#7dd3fc",
        28
      );
      this.scene.vfx.triggerHitstop(52);
    }

    if (this.hp <= 0) {
      this.death(fromReflectedProjectile);
      return;
    }

    this.scene.soundManager.enemyHit();
    this.scene.vfx.triggerHitstop(42);
    this.scene.vfx.shake(100, 0.005);
    this.scene.vfx.spawnHitSparks(
      this.sprite.x,
      this.sprite.y - 10,
      attackTag === "riposte" || this.stunnedRemaining > 0
        ? 0xffe066
        : attackTag === "finisher"
        ? 0x7dd3fc
        : 0xffaa44,
      attackTag === "riposte" ? 20 : 12
    );

    if (bonusDmg > 0 && attackTag !== "riposte") {
      this.scene.vfx.floatingText(
        this.sprite.x,
        this.sprite.y - 60,
        "CRIT!",
        "#ffdd44",
        30
      );
      this.stunnedRemaining = 0;
      this.hideStatusLabel();
    } else if (bonusDmg > 0) {
      this.stunnedRemaining = 0;
      this.hideStatusLabel();
    }

    this.onDamagedButAlive();
    this.updateHpBar();
  }

  protected onDamagedButAlive() {
  }

  public death(fromReflectedProjectile: boolean = false) {
    if (!this.sprite || this.dead) return;
    this.canIdle = false;
    this.dead = true;
    this.isAttacking = false;
    this.stunnedRemaining = 0;

    this.hitbox = undefined;
    this.range = undefined;
    this.destroyAttackHitbox();
    this.destroyHpBar();
    this.statusText?.destroy();
    this.statusText = undefined;

    this.scene.soundManager.enemyKill();
    this.scene.vfx.triggerHitstop(this.isBoss ? 90 : 48);
    this.scene.vfx.shake(
      this.isBoss ? 260 : 100,
      this.isBoss ? 0.013 : 0.0055
    );
    this.scene.vfx.spawnBloodBurst(
      this.sprite.x,
      this.sprite.y - 10,
      fromReflectedProjectile ? 0xffe066 : 0xcc2233
    );

    this.scene.onEnemyKilled(this);

    this.sprite.anims.timeScale = 1;
    this.sprite.setTint(0xffffff);
    this.scene.time.delayedCall(75, () => {
      if (!this.sprite) return;
      this.sprite.clearTint();
      this.sprite.anims.timeScale = 1;
      this.playAnim(this.getDeathAnim(), true);
    });
  }

  protected destroyAttackHitbox() {
    this.attackHitbox = undefined;
  }

  protected handleDeathFade(animKey: string) {
    if (animKey !== this.getDeathAnim() || !this.sprite) return;
    this.scene.tweens.add({
      targets: this.sprite,
      alpha: 0,
      duration: 450,
      onComplete: () => {
        this.sprite?.destroy();
        this.sprite = undefined;
        this.isFullyDead = true;
      },
    });
  }

  protected checkKnightMeleeInteraction(knight: Knight) {
    if (!this.sprite || !knight.knight) return;

    if (
      knight.isDashing &&
      knight.hasteBuffRemaining > 0 &&
      this.hitbox &&
      knight.hitbox &&
      this.lastDashShockId !== knight.dashSwingId &&
      Phaser.Geom.Intersects.RectangleToRectangle(this.hitbox, knight.hitbox)
    ) {
      this.lastDashShockId = knight.dashSwingId;
      this.scene.vfx.spawnHitSparks(this.sprite.x, this.sprite.y, 0x34d399, 12);
      this.scene.vfx.floatingText(
        this.sprite.x,
        this.sprite.y - 55,
        "ZAP!",
        "#34d399",
        24
      );
      this.takeHit(1, knight.knight.x);
      if (this.dead) return;
    }

    if (
      this.hitbox &&
      knight.attackHitbox &&
      Phaser.Geom.Intersects.RectangleToRectangle(
        this.hitbox,
        knight.attackHitbox
      )
    ) {
      this.takeHit(
        knight.getAttackDamage(),
        knight.knight.x,
        knight.attackSwingId,
        false,
        knight.getAttackKnockbackMultiplier(),
        knight.getAttackTag()
      );
      if (this.dead) return;
    }

    if (this.attackHitbox && !this.attackHitConsumed) {
      const hitShield =
        knight.shieldHitbox &&
        Phaser.Geom.Intersects.RectangleToRectangle(
          this.attackHitbox,
          knight.shieldHitbox
        );

      if (hitShield && knight.shieldHitbox) {
        this.attackHitConsumed = true;
        const isParry = knight.isParryActive();
        knight.onBlockedHit(isParry);
        this.scene.vfx.spawnShieldBlock(
          knight.shieldHitbox.centerX,
          knight.shieldHitbox.centerY - 10,
          isParry
        );
        if (isParry) {
          this.applyStun(1900, knight.knight.x);
          this.scene.onPerfectParry(
            knight.shieldHitbox.centerX,
            knight.shieldHitbox.centerY
          );
        }
        return;
      }

      if (knight.hitbox && knight.isVulnerable()) {
        const hitKnight = Phaser.Geom.Intersects.RectangleToRectangle(
          this.attackHitbox,
          knight.hitbox
        );
        if (hitKnight) {
          this.attackHitConsumed = true;
          knight.takeDamage();
        }
      }
    }
  }

  protected updateBehavior(dt: number, knight: Knight) {
    if (!this.sprite || !knight.knight) return;
    if (knight.dead) {
      this.idle();
      return;
    }

    const dxToKnight = knight.knight.x - this.sprite.x;
    const inRange =
      this.range &&
      knight.range &&
      Phaser.Geom.Intersects.RectangleToRectangle(this.range, knight.range);

    if (inRange) {
      if (!this.isAttacking) {
        this.sprite.setFlipX(dxToKnight < 0);
      }
      this.canIdle = true;
      this.attack();
    } else if (!this.isAttacking) {
      this.sprite.setFlipX(dxToKnight < 0);
      const speed = this.getWalkSpeed() * dt;
      this.walk(dxToKnight < 0 ? -speed : speed);
    }
  }

  protected applyBaseTint() {
    if (!this.sprite || this.dead) return;
    if (this.hitFlashRemaining > 0) {
      this.sprite.setTint(0xff7777);
    } else if (this.stunnedRemaining > 0) {
      const blink = Math.floor(this.stunnedRemaining / 100) % 2 === 0;
      this.sprite.setTint(blink ? 0xffe066 : 0xffffff);
    } else {
      this.applyIdleTint();
    }
  }

  protected applyIdleTint() {
    this.sprite?.clearTint();
  }

  public shiftX(dx: number) {
    if (!this.sprite || dx === 0) return;
    this.sprite.x += dx;
    this.updateHitboxPositions();
    this.updateHpBar();
    if (this.statusText) {
      this.statusText.x += dx;
    }
  }

  public update(deltaMs: number, dt: number, worldDeltaX: number) {
    if (!this.sprite) return;

    this.sprite.x += worldDeltaX;

    if (Math.abs(this.knockbackVx) > 0.1) {
      this.sprite.x += this.knockbackVx * dt;
      this.knockbackVx *= Math.pow(0.84, dt);
    } else {
      this.knockbackVx = 0;
    }

    if (this.dead) {
      this.updateHitboxPositions();
      return;
    }

    const screenW = getViewWidth(this.scene);
    if (this.sprite.x < -MAX_OFFSCREEN_LEASH) {
      this.sprite.x = -MAX_OFFSCREEN_LEASH;
    } else if (this.sprite.x > screenW + MAX_OFFSCREEN_LEASH) {
      this.sprite.x = screenW + MAX_OFFSCREEN_LEASH;
    }

    if (this.attackReloadRemaining > 0) {
      this.attackReloadRemaining = Math.max(
        0,
        this.attackReloadRemaining - deltaMs
      );
    }
    if (this.hitFlashRemaining > 0) {
      this.hitFlashRemaining = Math.max(0, this.hitFlashRemaining - deltaMs);
    }

    if (this.stunnedRemaining > 0) {
      this.stunnedRemaining = Math.max(0, this.stunnedRemaining - deltaMs);
      if (this.stunnedRemaining <= 0) {
        this.hideStatusLabel();
      }
    }

    this.updateHitboxPositions();
    this.updateHpBar();
    if (this.statusText && this.statusText.visible) {
      this.statusText.setPosition(
        this.sprite.x,
        this.sprite.y + this.getHpBarOffsetY() - 22
      );
    }

    const knight = this.scene.knight;
    this.checkKnightMeleeInteraction(knight);
    if (this.dead) return;

    if (this.stunnedRemaining <= 0) {
      this.updateBehavior(dt, knight);
    }

    this.applyBaseTint();

    if (this.canIdle && !this.isAttacking) {
      this.idle();
    }
  }

  public cleanup() {
    this.destroyAttackHitbox();
    this.destroyHpBar();
    this.statusText?.destroy();
    this.statusText = undefined;
    this.hitbox = undefined;
    this.range = undefined;
    this.sprite?.destroy();
    this.sprite = undefined;
    this.isFullyDead = true;
    this.dead = true;
  }
}
