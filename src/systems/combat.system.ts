import Phaser from "phaser";
import {
  BaseEnemy,
  Knight,
  Pickup,
  Projectile,
  type PickupType,
  type ProjectileType,
} from "../classes";
import { PICKUP_GROUND_Y } from "../constants";
import type { SoundManager } from "./sound.manager";
import type { VfxManager } from "./vfx.manager";

export interface CombatSystemCallbacks {
  getComboMultiplier: () => number;
  incrementCombo: () => void;
  addScore: (amount: number, x?: number, y?: number, suffix?: string) => void;
  onAddGold: (baseAmount: number, x?: number, y?: number) => number;
  getBonusGoldDropChance: () => number;
  onPerfectParry: (x: number, y: number) => void;
}

export class CombatSystem {
  public projectiles: Projectile[] = [];
  public pickups: Pickup[] = [];

  private scene: Phaser.Scene;
  private sound: SoundManager;
  private vfx: VfxManager;
  private callbacks: CombatSystemCallbacks;

  constructor(
    scene: Phaser.Scene,
    sound: SoundManager,
    vfx: VfxManager,
    callbacks: CombatSystemCallbacks
  ) {
    this.scene = scene;
    this.sound = sound;
    this.vfx = vfx;
    this.callbacks = callbacks;
  }

  public reset() {
    this.projectiles = [];
    this.pickups = [];
  }

  public shiftEntities(dx: number) {
    if (dx === 0) return;
    for (const proj of this.projectiles) {
      proj.shiftX(dx);
    }
    for (const pickup of this.pickups) {
      pickup.shiftX(dx);
    }
  }

  public spawnProjectile(
    x: number,
    y: number,
    goingLeft: boolean,
    type: ProjectileType,
    speedMultiplier: number = 1
  ) {
    const proj = new Projectile(
      this.scene,
      this.vfx,
      x,
      y,
      goingLeft,
      type,
      speedMultiplier
    );
    this.projectiles.push(proj);
  }

  public maybeSpawnPickup(x: number, isBoss: boolean, knight: Knight) {
    if (isBoss) {
      const powerups: PickupType[] = ["fire", "aegis", "haste", "bomb"];
      const bonusPowerup = Phaser.Utils.Array.GetRandom(powerups);
      this.pickups.push(
        new Pickup(this.scene, x, PICKUP_GROUND_Y, "heart", -3.4)
      );
      this.pickups.push(
        new Pickup(this.scene, x, PICKUP_GROUND_Y, bonusPowerup, 0)
      );
      this.pickups.push(
        new Pickup(this.scene, x, PICKUP_GROUND_Y, "gold", 3.4)
      );
      return;
    }

    const bonusGoldChance = this.callbacks.getBonusGoldDropChance?.() ?? 0;
    if (Math.random() > 0.28 + bonusGoldChance) return;

    let type: PickupType;
    const r = Math.random();
    if (knight.lives <= 2 && r < 0.34) {
      type = "heart";
    } else if (r < 0.13 && knight.lives < knight.maxLives) {
      type = "heart";
    } else if (r < 0.3) {
      type = "fire";
    } else if (r < 0.46) {
      type = "aegis";
    } else if (r < 0.62) {
      type = "haste";
    } else if (r < 0.74) {
      type = "bomb";
    } else {
      type = "gold";
    }

    this.pickups.push(new Pickup(this.scene, x, PICKUP_GROUND_Y, type));
  }

  public triggerNovaBomb(x: number, y: number, enemies: BaseEnemy[]) {
    this.sound.bombExplosion();
    this.vfx.spawnNovaRing(x, y, 0xff5533);
    this.vfx.floatingText(x, y - 65, "NOVA BLAST!", "#ff6b35", 40);

    for (const proj of this.projectiles) {
      if (!proj.friendly && !proj.destroyed) {
        this.vfx.spawnHitSparks(proj.sprite.x, proj.sprite.y, 0xffaa44, 6);
        proj.destroy();
      }
    }

    const snapshot = [...enemies];
    for (const enemy of snapshot) {
      if (enemy.dead || !enemy.sprite) continue;
      enemy.takeHit(2, x);
      if (!enemy.dead) {
        enemy.applyStun(1250, x);
      }
    }
  }

  public getAdjustedWorldSpeed(
    requestedSpeed: number,
    knight: Knight,
    enemies: BaseEnemy[]
  ): number {
    if (requestedSpeed === 0 || !knight.hitbox || knight.isDashing) {
      return requestedSpeed;
    }

    const knightBounds = knight.hitbox;

    for (const enemy of enemies) {
      if (enemy.dead || !enemy.hitbox) continue;
      if (
        Phaser.Geom.Intersects.RectangleToRectangle(knightBounds, enemy.hitbox)
      ) {
        const enemyIsLeft = enemy.hitbox.centerX < knightBounds.centerX;
        if (requestedSpeed > 0 && enemyIsLeft) return 0;
        if (requestedSpeed < 0 && !enemyIsLeft) return 0;
      }
    }

    return requestedSpeed;
  }

  public updateProjectiles(
    dt: number,
    worldDeltaX: number,
    knight: Knight,
    enemies: BaseEnemy[]
  ) {
    for (const proj of this.projectiles) {
      proj.update(dt, worldDeltaX);
      if (proj.destroyed) continue;

      const projBounds = proj.getBounds();

      if (proj.friendly) {
        for (const enemy of enemies) {
          if (enemy.dead || !enemy.hitbox) continue;
          if (proj.hitEnemyIds.has(enemy.id)) continue;
          if (
            Phaser.Geom.Intersects.RectangleToRectangle(
              projBounds,
              enemy.hitbox
            )
          ) {
            proj.hitEnemyIds.add(enemy.id);
            if (proj.reflected) {
              this.vfx.floatingText(
                proj.sprite.x,
                proj.sprite.y - 35,
                "REFLECT!",
                "#ffe066",
                28
              );
            } else {
              this.vfx.spawnHitSparks(
                proj.sprite.x,
                proj.sprite.y,
                0xff7b00,
                10
              );
            }
            enemy.takeHit(proj.damage, proj.sprite.x, undefined, proj.reflected);
            if (!proj.piercing) {
              proj.destroy();
              break;
            }
          }
        }
        continue;
      }

      if (
        knight.shieldHitbox &&
        Phaser.Geom.Intersects.RectangleToRectangle(
          projBounds,
          knight.shieldHitbox
        )
      ) {
        const isParry = knight.isParryActive();
        knight.onBlockedHit(isParry);
        this.vfx.spawnShieldBlock(proj.sprite.x, proj.sprite.y, isParry);
        if (isParry) {
          proj.reflect();
          this.callbacks.onPerfectParry(proj.sprite.x, proj.sprite.y);
        } else {
          proj.destroy();
        }
        continue;
      }

      if (
        knight.hitbox &&
        knight.isVulnerable() &&
        Phaser.Geom.Intersects.RectangleToRectangle(projBounds, knight.hitbox)
      ) {
        proj.destroy();
        knight.takeDamage();
      }
    }

    this.projectiles = this.projectiles.filter((p) => !p.destroyed);
  }

  public updatePickups(
    deltaMs: number,
    dt: number,
    worldDeltaX: number,
    knight: Knight,
    enemies: BaseEnemy[]
  ) {
    const knightBounds = knight.hitbox;
    const kx = knight.knight?.x;
    const ky = knight.knight?.y;

    for (const pickup of this.pickups) {
      pickup.update(deltaMs, dt, worldDeltaX, kx, ky);
      if (pickup.collected || !knightBounds || knight.dead) continue;

      if (
        Phaser.Geom.Intersects.RectangleToRectangle(
          knightBounds,
          pickup.getBounds()
        )
      ) {
        const px = pickup.sprite.x;
        const py = pickup.sprite.y - 35;

        if (pickup.type === "heart") {
          this.sound.pickup();
          const healed = knight.heal(1);
          if (healed) {
            this.vfx.floatingText(px, py, "+1 HP", "#ff5577", 34);
          } else {
            this.callbacks.addScore(
              50 * this.callbacks.getComboMultiplier(),
              px,
              py,
              " MAX HP!"
            );
          }
          this.vfx.spawnHitSparks(px, py + 25, 0xff3b5c, 12);
        } else if (pickup.type === "fire") {
          this.sound.pickup();
          knight.applyFireBuff(9000);
          this.vfx.floatingText(px, py, "FIRE BLADE!", "#ff8822", 34);
          this.vfx.spawnHitSparks(px, py + 25, 0xff7b00, 14);
        } else if (pickup.type === "aegis") {
          this.sound.pickup();
          knight.applyAegisBuff(9000);
          this.vfx.floatingText(px, py, "AEGIS SHIELD!", "#38bdf8", 34);
          this.vfx.spawnHitSparks(px, py + 25, 0x38bdf8, 14);
        } else if (pickup.type === "haste") {
          this.sound.pickup();
          knight.applyHasteBuff(9000);
          this.vfx.floatingText(px, py, "SWIFT HASTE!", "#34d399", 34);
          this.vfx.spawnHitSparks(px, py + 25, 0x10b981, 14);
        } else if (pickup.type === "bomb") {
          this.triggerNovaBomb(px, py + 25, enemies);
        } else if (pickup.type === "gold") {
          this.sound.coinPickup();
          this.callbacks.incrementCombo();
          const mult = this.callbacks.getComboMultiplier();
          this.callbacks.onAddGold?.(25 * mult, px, py);
          this.callbacks.addScore(50 * mult);
          this.vfx.spawnHitSparks(px, py + 25, 0xfde047, 16);
        }

        pickup.destroy();
      }
    }

    this.pickups = this.pickups.filter((p) => !p.collected);
  }
}
