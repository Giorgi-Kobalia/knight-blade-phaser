import Phaser from "phaser";
import { DEPTH, ENTITY_Y, knight_constants } from "../../constants";
import type { ComputedKnightStats } from "../../systems/progression.manager";
import type { SoundManager } from "../../systems/sound.manager";
import type { VfxManager } from "../../systems/vfx.manager";
import { centerHitbox, createHitbox } from "../../utils/hitbox.helper";
import { getViewCenterX } from "../../utils/viewport.helper";

const KNIGHT = knight_constants;

export const KNIGHT_MAX_LIVES = 5;
export const KNIGHT_START_LIVES = 3;
export const KNIGHT_MAX_STAMINA = 100;
export const KNIGHT_DASH_COOLDOWN_MS = 1100;
export const KNIGHT_DASH_DURATION_MS = 210;
export const KNIGHT_PARRY_WINDOW_MS = 210;
export const KNIGHT_RIPOSTE_WINDOW_MS = 750;
const INPUT_BUFFER_MS = 130;
const MELEE_COMBO_RESET_MS = 950;

export type KnightAttackTag = "normal" | "finisher" | "riposte";

export class Knight {
  public scene: Phaser.Scene;
  public knight?: Phaser.GameObjects.Sprite;

  public canIdle: boolean = true;
  public isShieldActivated: boolean = false;
  public dead: boolean = false;
  public isInvincible: boolean = false;
  public lives: number = KNIGHT_START_LIVES;
  public maxLives: number = KNIGHT_MAX_LIVES;
  public isFullyDead: boolean = false;
  public isAttacking: boolean = false;
  public attackSwingId: number = 0;

  public maxStamina: number = KNIGHT_MAX_STAMINA;
  private baseDamage: number = 1;
  private bonusRiposteDamage: number = 0;
  private attackSpeedMultiplier: number = 1;
  private bonusParryMs: number = 0;
  private dashCooldownMultiplier: number = 1;
  private moveSpeedMultiplier: number = 1;

  public stamina: number = KNIGHT_MAX_STAMINA;
  public guardBroken: boolean = false;
  public riposteWindowRemaining: number = 0;
  private guardBreakTimer: number = 0;
  private parryWindowRemaining: number = 0;

  public meleeComboStep: number = 0;
  private meleeComboResetTimer: number = 0;
  private currentAttackTag: KnightAttackTag = "normal";

  private attackBufferMs: number = 0;
  private dashBufferMs: number = 0;

  public isDashing: boolean = false;
  public dashDirection: number = 1;
  public dashCooldownRemaining: number = 0;
  public dashSwingId: number = 0;
  private dashRemaining: number = 0;
  private dashAfterimageTimer: number = 0;

  public fireBuffRemaining: number = 0;
  public aegisBuffRemaining: number = 0;
  public hasteBuffRemaining: number = 0;

  public hitbox?: Phaser.Geom.Rectangle;
  public attackHitbox?: Phaser.Geom.Rectangle;
  public shieldHitbox?: Phaser.Geom.Rectangle;
  public range?: Phaser.Geom.Rectangle;

  private dustTimer: number = 0;

  private prevPadAttack: boolean = false;
  private prevPadDash: boolean = false;

  public keys?: {
    A: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
    LEFT: Phaser.Input.Keyboard.Key;
    RIGHT: Phaser.Input.Keyboard.Key;
    SHIFT: Phaser.Input.Keyboard.Key;
    SPACE: Phaser.Input.Keyboard.Key;
    E: Phaser.Input.Keyboard.Key;
    Q: Phaser.Input.Keyboard.Key;
    L: Phaser.Input.Keyboard.Key;
    F: Phaser.Input.Keyboard.Key;
    J: Phaser.Input.Keyboard.Key;
  };

  private sound: SoundManager;
  private vfx: VfxManager;
  private onDamageCallback?: () => void;
  private onFireWaveCallback?: (x: number, y: number, goingLeft: boolean) => void;

  constructor(
    scene: Phaser.Scene,
    sound: SoundManager,
    vfx: VfxManager,
    onDamageCallback?: () => void,
    onFireWaveCallback?: (x: number, y: number, goingLeft: boolean) => void
  ) {
    this.scene = scene;
    this.sound = sound;
    this.vfx = vfx;
    this.onDamageCallback = onDamageCallback;
    this.onFireWaveCallback = onFireWaveCallback;
  }

  public init() {
    const cx = getViewCenterX(this.scene);
    this.knight = this.scene.add.sprite(cx, ENTITY_Y.KNIGHT, KNIGHT[0].spriteKey);
    this.knight.setScale(3);
    this.knight.setDepth(DEPTH.KNIGHT);

    const kb = this.scene.input.keyboard!;
    this.keys = {
      A: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      D: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      LEFT: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      RIGHT: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
      SHIFT: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
      SPACE: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      E: kb.addKey(Phaser.Input.Keyboard.KeyCodes.E),
      Q: kb.addKey(Phaser.Input.Keyboard.KeyCodes.Q),
      L: kb.addKey(Phaser.Input.Keyboard.KeyCodes.L),
      F: kb.addKey(Phaser.Input.Keyboard.KeyCodes.F),
      J: kb.addKey(Phaser.Input.Keyboard.KeyCodes.J),
    };

    this.addHitboxes();
    this.createAnimations();

    this.knight.on(
      "animationupdate",
      (
        anim: Phaser.Animations.Animation,
        frame: Phaser.Animations.AnimationFrame
      ) => {
        if (!this.knight || anim.key !== "knight_attack") return;

        if (frame.index >= 4 && frame.index <= 9) {
          if (!this.attackHitbox) {
            const reach =
              this.currentAttackTag === "riposte"
                ? 80
                : this.currentAttackTag === "finisher"
                ? 74
                : 68;
            const width =
              this.currentAttackTag === "riposte"
                ? 124
                : this.currentAttackTag === "finisher"
                ? 112
                : 92;
            const cxHit = this.knight.flipX
              ? this.knight.x - reach
              : this.knight.x + reach;
            this.attackHitbox = createHitbox(cxHit, this.knight.y, width, 108);
          }

          if (frame.index === 5) {
            const waveX = this.knight.flipX
              ? this.knight.x - 58
              : this.knight.x + 58;
            if (this.currentAttackTag === "riposte") {
              this.vfx.spawnRiposteSlash(
                waveX,
                this.knight.y - 6,
                this.knight.flipX
              );
            } else if (this.currentAttackTag === "finisher") {
              this.vfx.spawnComboFinisher(
                waveX,
                this.knight.y - 6,
                this.knight.flipX
              );
            }
            if (this.fireBuffRemaining > 0) {
              this.vfx.spawnHitSparks(waveX, this.knight.y, 0xff7b00, 9);
              this.onFireWaveCallback?.(
                waveX,
                this.knight.y - 6,
                this.knight.flipX
              );
            }
          }
        } else if (frame.index > 9 && this.attackHitbox) {
          this.attackHitbox = undefined;
        }
      }
    );

    this.knight.on("animationcomplete", (anim: Phaser.Animations.Animation) => {
      if (anim.key === "knight_attack") {
        this.canIdle = true;
        this.isAttacking = false;
        this.currentAttackTag = "normal";
        this.attackHitbox = undefined;
        if (this.knight) {
          this.knight.anims.timeScale = 1;
        }
      }

      if (anim.key === "knight_death") {
        this.scene.tweens.add({
          targets: this.knight,
          alpha: 0,
          duration: 500,
          onComplete: () => {
            this.knight?.destroy();
            this.knight = undefined;
            this.isFullyDead = true;
          },
        });
      }
    });
  }

  private addHitboxes() {
    if (!this.knight) return;
    this.hitbox = createHitbox(this.knight.x, this.knight.y, 58, 102);
    this.range = createHitbox(this.knight.x, this.knight.y, 150, 10);
  }

  private createAnimations() {
    KNIGHT.forEach((element) => {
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

  public isParryActive(): boolean {
    return this.isShieldActivated && this.parryWindowRemaining > 0;
  }

  public isRiposteReady(): boolean {
    return !this.dead && this.riposteWindowRemaining > 0;
  }

  public isVulnerable(): boolean {
    return !this.dead && !this.isInvincible && !this.isDashing;
  }

  public getAttackTag(): KnightAttackTag {
    return this.currentAttackTag;
  }

  public applyStats(stats: ComputedKnightStats, resetVitals: boolean = false) {
    const prevMaxStamina = this.maxStamina;
    this.maxLives = stats.maxLives;
    this.maxStamina = stats.maxStamina;
    this.baseDamage = stats.baseDamage;
    this.bonusRiposteDamage = stats.bonusRiposteDamage;
    this.attackSpeedMultiplier = stats.attackSpeedMultiplier;
    this.bonusParryMs = stats.bonusParryMs;
    this.dashCooldownMultiplier = stats.dashCooldownMultiplier;
    this.moveSpeedMultiplier = stats.moveSpeedMultiplier;

    if (resetVitals) {
      this.lives = Math.min(this.maxLives, stats.startLives);
      this.stamina = this.maxStamina;
    } else {
      this.lives = Math.min(this.maxLives, this.lives);
      if (this.maxStamina > prevMaxStamina) {
        this.stamina = Math.min(
          this.maxStamina,
          this.stamina + (this.maxStamina - prevMaxStamina)
        );
      }
    }
  }

  public getAttackDamage(): number {
    let dmg = this.baseDamage + (this.fireBuffRemaining > 0 ? 1 : 0);
    if (this.currentAttackTag === "riposte") {
      dmg += 2 + this.bonusRiposteDamage;
    } else if (this.currentAttackTag === "finisher") {
      dmg += 1 + (this.bonusRiposteDamage > 0 ? 1 : 0);
    }
    return dmg;
  }

  public getAttackKnockbackMultiplier(): number {
    if (this.currentAttackTag === "riposte") return 1.75;
    if (this.currentAttackTag === "finisher") return 1.35;
    return 1.0;
  }

  public getCurrentDashCooldownMs(): number {
    const base = KNIGHT_DASH_COOLDOWN_MS * this.dashCooldownMultiplier;
    return this.hasteBuffRemaining > 0 ? base * 0.5 : base;
  }

  public getDashCooldownRatio(): number {
    return Phaser.Math.Clamp(
      1 - this.dashCooldownRemaining / this.getCurrentDashCooldownMs(),
      0,
      1
    );
  }

  public heal(amount: number = 1): boolean {
    if (this.dead || this.lives >= this.maxLives) return false;
    this.lives = Math.min(this.maxLives, this.lives + amount);
    return true;
  }

  public applyFireBuff(durationMs: number = 9000) {
    this.fireBuffRemaining = Math.max(this.fireBuffRemaining, durationMs);
  }

  public applyAegisBuff(durationMs: number = 9000) {
    this.aegisBuffRemaining = Math.max(this.aegisBuffRemaining, durationMs);
    this.stamina = this.maxStamina;
    this.guardBroken = false;
  }

  public applyHasteBuff(durationMs: number = 9000) {
    this.hasteBuffRemaining = Math.max(this.hasteBuffRemaining, durationMs);
    this.dashCooldownRemaining = Math.min(
      this.dashCooldownRemaining,
      this.getCurrentDashCooldownMs()
    );
  }

  public onBlockedHit(isParry: boolean) {
    if (isParry) {
      this.stamina = Math.min(this.maxStamina, this.stamina + 25);
      this.riposteWindowRemaining = KNIGHT_RIPOSTE_WINDOW_MS;
      this.sound.perfectParry();
      return;
    }

    this.sound.shieldBlock();
    if (this.aegisBuffRemaining <= 0) {
      this.stamina = Math.max(0, this.stamina - 24);
      if (this.stamina <= 0) {
        this.triggerGuardBreak();
      }
    }
  }

  private triggerGuardBreak() {
    this.guardBroken = true;
    this.guardBreakTimer = 1350;
    this.riposteWindowRemaining = 0;
    this.deactivateShield();
    this.sound.guardBreak();
    if (this.knight) {
      this.vfx.floatingText(
        this.knight.x,
        this.knight.y - 75,
        "GUARD BREAK!",
        "#ff5555",
        30
      );
      this.vfx.shake(150, 0.008);
    }
  }

  public idle() {
    if (!this.knight) return;
    this.knight.play("knight_idle", true);
  }

  private walk() {
    if (!this.knight || this.isAttacking || this.isDashing) return;
    this.canIdle = true;
    this.deactivateShield();
    this.knight.play("knight_walk", true);
  }

  private activateShield() {
    if (
      !this.knight ||
      this.isAttacking ||
      this.isDashing ||
      this.guardBroken ||
      this.stamina < 6
    ) {
      return;
    }

    if (!this.isShieldActivated) {
      this.isShieldActivated = true;
      this.canIdle = false;
      this.parryWindowRemaining =
        (this.aegisBuffRemaining > 0
          ? KNIGHT_PARRY_WINDOW_MS + 130
          : KNIGHT_PARRY_WINDOW_MS) + this.bonusParryMs;
      this.knight.play("knight_shield", true);

      if (!this.shieldHitbox) {
        const sx = this.knight.flipX
          ? this.knight.x - 46
          : this.knight.x + 46;
        this.shieldHitbox = createHitbox(sx, this.knight.y, 72, 122);
      }
    }
  }

  private deactivateShield() {
    if (!this.isShieldActivated && !this.shieldHitbox) return;
    this.isShieldActivated = false;
    this.parryWindowRemaining = 0;
    this.shieldHitbox = undefined;
  }

  public queueMouseAttack() {
    if (!this.dead) {
      this.attackBufferMs = INPUT_BUFFER_MS;
    }
  }

  public attack() {
    if (!this.knight || this.dead || this.isAttacking || this.isDashing) return;

    this.deactivateShield();
    this.isAttacking = true;
    this.canIdle = false;
    this.attackSwingId++;

    const hasFire = this.fireBuffRemaining > 0;
    let speedScale = (hasFire ? 1.38 : 1.0) * this.attackSpeedMultiplier;

    if (this.riposteWindowRemaining > 0) {
      this.riposteWindowRemaining = 0;
      this.currentAttackTag = "riposte";
      this.meleeComboStep = 0;
      this.meleeComboResetTimer = 0;
      speedScale = Math.max(speedScale, 1.48 * this.attackSpeedMultiplier);
      this.sound.riposteSlash();
    } else {
      this.meleeComboStep = (this.meleeComboStep % 3) + 1;
      this.meleeComboResetTimer = MELEE_COMBO_RESET_MS;
      if (this.meleeComboStep === 3) {
        this.currentAttackTag = "finisher";
        speedScale *= 1.15;
        this.sound.comboFinisher();
      } else {
        this.currentAttackTag = "normal";
        this.sound.swordSwing(hasFire);
      }
    }

    this.knight.anims.timeScale = speedScale;
    this.knight.play("knight_attack", true);
  }

  private startDash(moveInput: number): boolean {
    if (
      !this.knight ||
      this.dead ||
      this.isDashing ||
      this.dashCooldownRemaining > 0
    ) {
      return false;
    }

    this.deactivateShield();
    if (this.isAttacking) {
      this.isAttacking = false;
      this.currentAttackTag = "normal";
      this.attackHitbox = undefined;
      this.knight.anims.timeScale = 1;
    }

    if (moveInput !== 0) {
      this.dashDirection = moveInput;
      this.knight.setFlipX(moveInput < 0);
    } else {
      this.dashDirection = this.knight.flipX ? -1 : 1;
    }

    this.isDashing = true;
    this.canIdle = false;
    this.dashSwingId++;
    this.dashRemaining = KNIGHT_DASH_DURATION_MS;
    this.dashCooldownRemaining = this.getCurrentDashCooldownMs();
    this.dashAfterimageTimer = 0;

    this.knight.play("knight_walk", true);
    this.sound.dash();
    this.vfx.spawnRunDust(
      this.knight.x,
      this.knight.y + 44,
      this.dashDirection < 0
    );
    return true;
  }

  public takeDamage() {
    if (!this.knight || !this.isVulnerable()) return;

    this.lives--;
    this.riposteWindowRemaining = 0;
    this.meleeComboStep = 0;
    this.deactivateShield();
    this.sound.playerHurt();
    this.vfx.flashDamage();
    this.onDamageCallback?.();

    if (this.lives <= 0) {
      this.death();
      return;
    }

    this.isInvincible = true;
    this.scene.tweens.add({
      targets: this.knight,
      alpha: 0.2,
      duration: 80,
      yoyo: true,
      repeat: 6,
      onComplete: () => {
        this.isInvincible = false;
        if (this.knight) this.knight.alpha = 1;
      },
    });
  }

  public death() {
    if (!this.knight || this.dead) return;
    this.canIdle = false;
    this.dead = true;
    this.isDashing = false;
    this.isAttacking = false;
    this.riposteWindowRemaining = 0;
    this.attackBufferMs = 0;
    this.dashBufferMs = 0;
    this.deactivateShield();
    this.attackHitbox = undefined;
    this.knight.clearTint();
    this.knight.anims.timeScale = 1;
    this.knight.play("knight_death", true);
    this.sound.gameOver();
  }

  private updateHitboxPositions() {
    if (!this.knight) return;

    centerHitbox(this.hitbox, this.knight.x, this.knight.y);
    centerHitbox(this.range, this.knight.x, this.knight.y);

    if (this.attackHitbox) {
      const reach =
        this.currentAttackTag === "riposte"
          ? 80
          : this.currentAttackTag === "finisher"
          ? 74
          : 68;
      centerHitbox(
        this.attackHitbox,
        this.knight.flipX ? this.knight.x - reach : this.knight.x + reach,
        this.knight.y
      );
    }

    if (this.shieldHitbox) {
      centerHitbox(
        this.shieldHitbox,
        this.knight.flipX ? this.knight.x - 46 : this.knight.x + 46,
        this.knight.y
      );
    }
  }

  private updateTint() {
    if (!this.knight || this.dead) return;

    if (this.isDashing) {
      this.knight.setTint(this.hasteBuffRemaining > 0 ? 0x34d399 : 0x93c5fd);
    } else if (this.currentAttackTag === "riposte" || this.riposteWindowRemaining > 0) {
      this.knight.setTint(0xfde047);
    } else if (this.isParryActive()) {
      this.knight.setTint(0xfff088);
    } else if (this.isShieldActivated) {
      this.knight.setTint(this.aegisBuffRemaining > 0 ? 0x38bdf8 : 0x8899ff);
    } else if (this.fireBuffRemaining > 0) {
      this.knight.setTint(0xffaa55);
    } else if (this.hasteBuffRemaining > 0) {
      this.knight.setTint(0x6ee7b7);
    } else if (this.aegisBuffRemaining > 0) {
      this.knight.setTint(0xbae6fd);
    } else {
      this.knight.clearTint();
    }
  }

  private readGamepad(): {
    moveInput: number;
    attackJustPressed: boolean;
    dashJustPressed: boolean;
    shieldHeld: boolean;
  } {
    const pad = this.scene.input.gamepad?.pad1;
    if (!pad || !pad.connected) {
      this.prevPadAttack = false;
      this.prevPadDash = false;
      return {
        moveInput: 0,
        attackJustPressed: false,
        dashJustPressed: false,
        shieldHeld: false,
      };
    }

    const axisX = pad.leftStick?.x ?? 0;
    let moveInput = 0;
    if (pad.left || axisX < -0.28) moveInput = -1;
    else if (pad.right || axisX > 0.28) moveInput = 1;

    const attackDown = Boolean(pad.A || pad.X || pad.R1);
    const dashDown = Boolean(pad.Y || pad.R2 > 0.35);
    const shieldHeld = Boolean(pad.B || pad.L1 || pad.L2 > 0.35);

    const attackJustPressed = attackDown && !this.prevPadAttack;
    const dashJustPressed = dashDown && !this.prevPadDash;

    this.prevPadAttack = attackDown;
    this.prevPadDash = dashDown;

    return { moveInput, attackJustPressed, dashJustPressed, shieldHeld };
  }

  public update(deltaMs: number, canControl: boolean): number {
    if (!this.knight || !this.keys) return 0;

    if (this.dead) {
      this.updateHitboxPositions();
      return 0;
    }

    const dtSec = deltaMs / 1000;

    if (this.dashCooldownRemaining > 0) {
      this.dashCooldownRemaining = Math.max(
        0,
        this.dashCooldownRemaining - deltaMs
      );
    }
    if (this.fireBuffRemaining > 0) {
      this.fireBuffRemaining = Math.max(0, this.fireBuffRemaining - deltaMs);
    }
    if (this.aegisBuffRemaining > 0) {
      this.aegisBuffRemaining = Math.max(0, this.aegisBuffRemaining - deltaMs);
    }
    if (this.hasteBuffRemaining > 0) {
      this.hasteBuffRemaining = Math.max(0, this.hasteBuffRemaining - deltaMs);
    }
    if (this.riposteWindowRemaining > 0) {
      this.riposteWindowRemaining = Math.max(
        0,
        this.riposteWindowRemaining - deltaMs
      );
    }
    if (this.meleeComboResetTimer > 0) {
      this.meleeComboResetTimer -= deltaMs;
      if (this.meleeComboResetTimer <= 0) {
        this.meleeComboStep = 0;
      }
    }
    if (this.attackBufferMs > 0) {
      this.attackBufferMs = Math.max(0, this.attackBufferMs - deltaMs);
    }
    if (this.dashBufferMs > 0) {
      this.dashBufferMs = Math.max(0, this.dashBufferMs - deltaMs);
    }
    if (this.guardBroken) {
      this.guardBreakTimer -= deltaMs;
      if (this.guardBreakTimer <= 0) {
        this.guardBroken = false;
        this.stamina = Math.max(this.stamina, 35);
      }
    }
    if (this.parryWindowRemaining > 0) {
      this.parryWindowRemaining = Math.max(
        0,
        this.parryWindowRemaining - deltaMs
      );
    }

    if (!canControl) {
      this.deactivateShield();
      this.idle();
      this.updateHitboxPositions();
      this.updateTint();
      return 0;
    }

    const { A, D, LEFT, RIGHT, SHIFT, SPACE, E, Q, L, F, J } = this.keys;
    const pointer = this.scene.input.activePointer;
    const rmbDown = pointer.rightButtonDown();
    const pad = this.readGamepad();

    const moveLeft = A.isDown || LEFT.isDown;
    const moveRight = D.isDown || RIGHT.isDown;
    let moveInput = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
    if (moveInput === 0) moveInput = pad.moveInput;

    if (
      Phaser.Input.Keyboard.JustDown(E) ||
      Phaser.Input.Keyboard.JustDown(Q) ||
      Phaser.Input.Keyboard.JustDown(L) ||
      pad.dashJustPressed
    ) {
      this.dashBufferMs = INPUT_BUFFER_MS;
    }

    if (
      Phaser.Input.Keyboard.JustDown(SPACE) ||
      Phaser.Input.Keyboard.JustDown(F) ||
      Phaser.Input.Keyboard.JustDown(J) ||
      pad.attackJustPressed
    ) {
      this.attackBufferMs = INPUT_BUFFER_MS;
    }

    if (this.dashBufferMs > 0 && !this.isDashing && this.dashCooldownRemaining <= 0) {
      if (this.startDash(moveInput)) {
        this.dashBufferMs = 0;
        this.attackBufferMs = 0;
      }
    }

    if (this.isDashing) {
      this.dashRemaining -= deltaMs;
      this.dashAfterimageTimer += deltaMs;
      if (this.dashAfterimageTimer >= 38) {
        this.dashAfterimageTimer = 0;
        const ghostTint =
          this.hasteBuffRemaining > 0
            ? 0x34d399
            : this.fireBuffRemaining > 0
            ? 0xff9944
            : 0x60a5fa;
        this.vfx.spawnDashAfterimage(this.knight, ghostTint);
      }
      if (this.dashRemaining <= 0) {
        this.isDashing = false;
        this.canIdle = true;
      }
      this.updateHitboxPositions();
      this.updateTint();
      const dashSpeed = this.hasteBuffRemaining > 0 ? 18.2 : 15.5;
      return this.dashDirection > 0 ? -dashSpeed : dashSpeed;
    }

    let requestedWorldSpeed = 0;

    if (this.attackBufferMs > 0 && !this.isAttacking) {
      this.attackBufferMs = 0;
      if (moveInput < 0) this.knight.setFlipX(true);
      else if (moveInput > 0) this.knight.setFlipX(false);
      this.attack();
    } else if (!this.isAttacking) {
      const shieldHeld = SHIFT.isDown || rmbDown || pad.shieldHeld;

      if (shieldHeld && !this.guardBroken && this.stamina > 0) {
        if (moveInput < 0) this.knight.setFlipX(true);
        else if (moveInput > 0) this.knight.setFlipX(false);
        this.activateShield();
      } else {
        this.deactivateShield();

        const moveSpeed =
          (this.hasteBuffRemaining > 0 ? 8.3 : 6.2) * this.moveSpeedMultiplier;
        if (moveInput < 0) {
          this.knight.setFlipX(true);
          this.walk();
          requestedWorldSpeed = moveSpeed;
        } else if (moveInput > 0) {
          this.knight.setFlipX(false);
          this.walk();
          requestedWorldSpeed = -moveSpeed;
        } else if (this.canIdle) {
          this.idle();
        }
      }
    }

    if (this.isShieldActivated) {
      if (this.aegisBuffRemaining <= 0) {
        this.stamina = Math.max(0, this.stamina - 24 * dtSec);
        if (this.stamina <= 0) {
          this.triggerGuardBreak();
        }
      }
    } else {
      const regenRate = this.guardBroken ? 18 : 34;
      this.stamina = Math.min(
        this.maxStamina,
        this.stamina + regenRate * dtSec
      );
    }

    if (requestedWorldSpeed !== 0) {
      this.dustTimer += deltaMs;
      if (this.dustTimer >= 165) {
        this.dustTimer = 0;
        this.vfx.spawnRunDust(
          this.knight.x,
          this.knight.y + 46,
          requestedWorldSpeed > 0
        );
      }
    }

    this.updateHitboxPositions();
    this.updateTint();

    return requestedWorldSpeed;
  }

  public recenter(cx: number) {
    if (!this.knight) return;
    this.knight.x = cx;
    this.updateHitboxPositions();
  }

  public destroy() {
    this.deactivateShield();
    this.attackHitbox = undefined;
    this.hitbox = undefined;
    this.range = undefined;
    this.knight?.destroy();
  }
}
