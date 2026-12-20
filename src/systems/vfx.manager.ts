import Phaser from "phaser";
import { DEPTH } from "../constants";
import { createText } from "../utils/text.helper";
import { getViewHeight, getViewWidth } from "../utils/viewport.helper";

export class VfxManager {
  private scene: Phaser.Scene;
  private vignette!: Phaser.GameObjects.Graphics;
  private hitstopRemaining: number = 0;

  private sparkEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private bloodEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private dustLeftEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private dustRightEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private trailEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public init() {
    this.createTextures();
    this.createPooledEmitters();

    this.vignette = this.scene.add.graphics();
    this.vignette.setDepth(DEPTH.VIGNETTE);
    this.drawVignette(getViewWidth(this.scene), getViewHeight(this.scene));
    this.vignette.setAlpha(0);
  }

  private createPooledEmitters() {
    this.sparkEmitter = this.scene.add
      .particles(0, 0, "vfx_spark", {
        speed: { min: 110, max: 320 },
        angle: { min: 0, max: 360 },
        scale: { start: 1.4, end: 0 },
        alpha: { start: 1, end: 0 },
        lifespan: { min: 180, max: 340 },
        gravityY: 260,
        rotate: { min: 0, max: 360 },
        emitting: false,
      })
      .setDepth(DEPTH.SPARKS);

    this.bloodEmitter = this.scene.add
      .particles(0, 0, "vfx_pixel", {
        speed: { min: 80, max: 240 },
        angle: { min: 190, max: 350 },
        scale: { start: 1.3, end: 0.2 },
        alpha: { start: 1, end: 0 },
        lifespan: { min: 250, max: 480 },
        gravityY: 520,
        emitting: false,
      })
      .setDepth(DEPTH.BLOOD);

    this.dustLeftEmitter = this.scene.add
      .particles(0, 0, "vfx_pixel", {
        speedX: { min: 30, max: 90 },
        speedY: { min: -45, max: -10 },
        scale: { start: 1.0, end: 0 },
        alpha: { start: 0.55, end: 0 },
        lifespan: 240,
        tint: [0xd6c7b2, 0xa89b8c],
        emitting: false,
      })
      .setDepth(DEPTH.DUST);

    this.dustRightEmitter = this.scene.add
      .particles(0, 0, "vfx_pixel", {
        speedX: { min: -90, max: -30 },
        speedY: { min: -45, max: -10 },
        scale: { start: 1.0, end: 0 },
        alpha: { start: 0.55, end: 0 },
        lifespan: 240,
        tint: [0xd6c7b2, 0xa89b8c],
        emitting: false,
      })
      .setDepth(DEPTH.DUST);

    this.trailEmitter = this.scene.add
      .particles(0, 0, "vfx_pixel", {
        speed: { min: 5, max: 24 },
        angle: { min: 0, max: 360 },
        scale: { start: 1.05, end: 0 },
        alpha: { start: 0.78, end: 0 },
        lifespan: 200,
        emitting: false,
      })
      .setDepth(DEPTH.TRAIL);
  }

  public resize(width: number, height: number) {
    if (!this.vignette) return;
    this.drawVignette(width, height);
  }

  private drawVignette(w: number, h: number) {
    this.vignette.clear();
    this.vignette.fillStyle(0xff0000, 0.45);
    this.vignette.fillRect(0, 0, w, 28);
    this.vignette.fillRect(0, h - 28, w, 28);
    this.vignette.fillRect(0, 28, 36, h - 56);
    this.vignette.fillRect(w - 36, 28, 36, h - 56);
  }

  private createTextures() {
    if (!this.scene.textures.exists("vfx_pixel")) {
      const g = this.scene.add.graphics();
      g.fillStyle(0xffffff, 1);
      g.fillRect(0, 0, 6, 6);
      g.generateTexture("vfx_pixel", 6, 6);
      g.destroy();
    }

    if (!this.scene.textures.exists("vfx_spark")) {
      const g = this.scene.add.graphics();
      g.fillStyle(0xffffff, 1);
      g.fillRect(0, 0, 10, 3);
      g.generateTexture("vfx_spark", 10, 3);
      g.destroy();
    }

    if (!this.scene.textures.exists("vfx_heart_full")) {
      this.drawHeartTexture("vfx_heart_full", 0xff3b5c, 0xff8fa3);
    }
    if (!this.scene.textures.exists("vfx_heart_empty")) {
      this.drawHeartTexture("vfx_heart_empty", 0x3b3347, 0x564d63);
    }
    if (!this.scene.textures.exists("vfx_fire_icon")) {
      const g = this.scene.add.graphics();
      g.fillStyle(0xff6b00, 1);
      g.fillRect(6, 2, 4, 4);
      g.fillRect(4, 6, 8, 6);
      g.fillRect(2, 10, 12, 6);
      g.fillStyle(0xffdd33, 1);
      g.fillRect(6, 8, 4, 6);
      g.fillStyle(0xffffff, 1);
      g.fillRect(7, 11, 2, 3);
      g.generateTexture("vfx_fire_icon", 16, 18);
      g.destroy();
    }
    if (!this.scene.textures.exists("vfx_aegis_icon")) {
      const g = this.scene.add.graphics();
      g.fillStyle(0x38bdf8, 1);
      g.fillRect(2, 2, 12, 8);
      g.fillRect(4, 10, 8, 4);
      g.fillRect(6, 14, 4, 3);
      g.fillStyle(0xe0f2fe, 1);
      g.fillRect(5, 4, 6, 5);
      g.generateTexture("vfx_aegis_icon", 16, 18);
      g.destroy();
    }
    if (!this.scene.textures.exists("vfx_haste_icon")) {
      const g = this.scene.add.graphics();
      g.fillStyle(0x10b981, 1);
      g.fillRect(8, 1, 5, 4);
      g.fillRect(5, 5, 6, 4);
      g.fillRect(3, 9, 10, 3);
      g.fillRect(7, 12, 5, 3);
      g.fillRect(5, 15, 4, 3);
      g.fillStyle(0xa7f3d0, 1);
      g.fillRect(7, 5, 3, 4);
      g.fillRect(5, 9, 5, 2);
      g.generateTexture("vfx_haste_icon", 16, 18);
      g.destroy();
    }
    if (!this.scene.textures.exists("vfx_bomb_icon")) {
      const g = this.scene.add.graphics();
      g.fillStyle(0xfbbf24, 1);
      g.fillRect(9, 1, 3, 2);
      g.fillStyle(0xff4444, 1);
      g.fillRect(11, 0, 2, 2);
      g.fillStyle(0x334155, 1);
      g.fillRect(6, 3, 4, 3);
      g.fillStyle(0x1e293b, 1);
      g.fillRect(3, 6, 10, 9);
      g.fillRect(5, 5, 6, 11);
      g.fillStyle(0xef4444, 1);
      g.fillRect(6, 8, 4, 4);
      g.fillStyle(0xfef08a, 1);
      g.fillRect(7, 9, 2, 2);
      g.generateTexture("vfx_bomb_icon", 16, 18);
      g.destroy();
    }
    if (!this.scene.textures.exists("vfx_gold_icon")) {
      const g = this.scene.add.graphics();
      g.fillStyle(0xd97706, 1);
      g.fillRect(4, 2, 8, 14);
      g.fillRect(2, 4, 12, 10);
      g.fillStyle(0xfde047, 1);
      g.fillRect(4, 4, 8, 10);
      g.fillStyle(0xffffff, 1);
      g.fillRect(5, 5, 2, 4);
      g.generateTexture("vfx_gold_icon", 16, 18);
      g.destroy();
    }
    if (!this.scene.textures.exists("vfx_flame_wave")) {
      const g = this.scene.add.graphics();
      g.fillStyle(0xff5500, 0.95);
      g.fillRect(2, 2, 10, 28);
      g.fillRect(8, 6, 6, 20);
      g.fillStyle(0xffcc22, 1);
      g.fillRect(4, 5, 7, 22);
      g.fillStyle(0xffffff, 1);
      g.fillRect(6, 9, 3, 14);
      g.generateTexture("vfx_flame_wave", 16, 32);
      g.destroy();
    }
    if (!this.scene.textures.exists("vfx_shockwave")) {
      const g = this.scene.add.graphics();
      g.fillStyle(0xdc2626, 0.9);
      g.fillRect(6, 2, 8, 5);
      g.fillRect(11, 7, 10, 7);
      g.fillRect(15, 14, 11, 10);
      g.fillRect(16, 24, 11, 12);
      g.fillRect(15, 36, 11, 10);
      g.fillRect(11, 46, 10, 7);
      g.fillRect(6, 53, 8, 5);
      g.fillStyle(0xfbbf24, 1);
      g.fillRect(10, 6, 6, 6);
      g.fillRect(15, 12, 8, 10);
      g.fillRect(18, 22, 8, 16);
      g.fillRect(15, 38, 8, 10);
      g.fillRect(10, 48, 6, 6);
      g.fillStyle(0xffffff, 1);
      g.fillRect(18, 15, 4, 8);
      g.fillRect(21, 23, 4, 14);
      g.fillRect(18, 37, 4, 8);
      g.generateTexture("vfx_shockwave", 28, 60);
      g.destroy();
    }
  }

  private drawHeartTexture(key: string, mainColor: number, shineColor: number) {
    const g = this.scene.add.graphics();
    const pattern = [
      "01100110",
      "11111111",
      "11111111",
      "11111111",
      "01111110",
      "00111100",
      "00011000",
    ];
    const px = 4;
    pattern.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === "1") {
          g.fillStyle(mainColor, 1);
          g.fillRect(x * px, y * px, px, px);
        }
      }
    });
    g.fillStyle(shineColor, 1);
    g.fillRect(1 * px, 1 * px, px, px);
    g.fillRect(2 * px, 1 * px, px, px);
    g.generateTexture(key, 8 * px, 7 * px);
    g.destroy();
  }

  public triggerHitstop(ms: number) {
    this.hitstopRemaining = Math.max(this.hitstopRemaining, ms);
  }

  public clearHitstop() {
    this.hitstopRemaining = 0;
  }

  public consumeHitstop(deltaMs: number): boolean {
    if (this.hitstopRemaining > 0) {
      this.hitstopRemaining = Math.max(0, this.hitstopRemaining - deltaMs);
      return true;
    }
    return false;
  }

  public shake(duration: number = 120, intensity: number = 0.006) {
    this.scene.cameras.main.shake(duration, intensity);
  }

  public flashDamage() {
    this.shake(200, 0.012);
    this.vignette.setAlpha(0.85);
    this.scene.tweens.killTweensOf(this.vignette);
    this.scene.tweens.add({
      targets: this.vignette,
      alpha: 0,
      duration: 380,
      ease: "Power2",
    });
  }

  public spawnHitSparks(
    x: number,
    y: number,
    color: number = 0xffdd44,
    count: number = 12
  ) {
    this.sparkEmitter.setParticleTint([color, 0xffffff]);
    this.sparkEmitter.explode(count, x, y);
  }

  public spawnBloodBurst(x: number, y: number, tint: number = 0xcc2233) {
    this.bloodEmitter.setParticleTint([tint, 0xff6666, 0xffeeaa]);
    this.bloodEmitter.explode(14, x, y);
  }

  public spawnRunDust(x: number, y: number, movingLeft: boolean) {
    const emitter = movingLeft ? this.dustLeftEmitter : this.dustRightEmitter;
    emitter.explode(3, x, y);
  }

  public spawnTrailDot(x: number, y: number, color: number, count: number = 1) {
    this.trailEmitter.setParticleTint(color);
    this.trailEmitter.explode(count, x, y);
  }

  public spawnAttackTelegraph(
    x: number,
    y: number,
    color: number = 0xff5555
  ) {
    const hLine = this.scene.add
      .rectangle(x, y, 36, 4, color, 0.95)
      .setDepth(DEPTH.TELEGRAPH);
    const vLine = this.scene.add
      .rectangle(x, y, 4, 36, 0xffffff, 0.95)
      .setDepth(DEPTH.TELEGRAPH);
    const ring = this.scene.add
      .circle(x, y, 10, color, 0)
      .setStrokeStyle(2, 0xffffff, 0.95)
      .setDepth(DEPTH.TELEGRAPH);

    this.scene.tweens.add({
      targets: [hLine, vLine, ring],
      scale: 1.9,
      alpha: 0,
      duration: 210,
      ease: "Cubic.easeOut",
      onComplete: () => {
        hLine.destroy();
        vLine.destroy();
        ring.destroy();
      },
    });
  }

  public spawnRiposteSlash(x: number, y: number, facingLeft: boolean) {
    const slash = this.scene.add
      .sprite(x, y, "vfx_shockwave")
      .setScale(2.5, 2.2)
      .setFlipX(facingLeft)
      .setTint(0xfde047)
      .setDepth(DEPTH.SHIELD_RING);

    this.scene.tweens.add({
      targets: slash,
      x: x + (facingLeft ? -48 : 48),
      scaleX: 3.1,
      alpha: 0,
      duration: 240,
      ease: "Cubic.easeOut",
      onComplete: () => slash.destroy(),
    });

    this.spawnHitSparks(x, y, 0xfde047, 22);
  }

  public spawnComboFinisher(x: number, y: number, facingLeft: boolean) {
    const slash = this.scene.add
      .sprite(x, y, "vfx_flame_wave")
      .setScale(2.8, 2.6)
      .setFlipX(facingLeft)
      .setTint(0x38bdf8)
      .setDepth(DEPTH.SHIELD_RING);

    this.scene.tweens.add({
      targets: slash,
      x: x + (facingLeft ? -36 : 36),
      alpha: 0,
      duration: 200,
      ease: "Quad.easeOut",
      onComplete: () => slash.destroy(),
    });

    this.spawnHitSparks(x, y, 0x7dd3fc, 14);
  }

  public spawnShieldBlock(x: number, y: number, isParry: boolean = false) {
    const ring = this.scene.add.circle(
      x,
      y,
      isParry ? 24 : 14,
      isParry ? 0xffe066 : 0x60a5fa,
      0
    );
    ring.setStrokeStyle(isParry ? 5 : 3, isParry ? 0xfff099 : 0x93c5fd, 1);
    ring.setDepth(DEPTH.SHIELD_RING);

    this.scene.tweens.add({
      targets: ring,
      scale: isParry ? 3.4 : 2.1,
      alpha: 0,
      duration: isParry ? 260 : 180,
      ease: "Cubic.easeOut",
      onComplete: () => ring.destroy(),
    });

    this.spawnHitSparks(
      x,
      y,
      isParry ? 0xffe066 : 0x93c5fd,
      isParry ? 24 : 10
    );

    if (isParry) {
      this.triggerHitstop(70);
      this.shake(150, 0.008);
      this.floatingText(x, y - 55, "PARRY!", "#ffea55", 40);
    } else {
      this.triggerHitstop(30);
      this.shake(80, 0.004);
    }
  }

  public spawnDashAfterimage(
    source: Phaser.GameObjects.Sprite,
    tint: number = 0x60a5fa
  ) {
    const ghost = this.scene.add.sprite(
      source.x,
      source.y,
      source.texture.key,
      source.frame.name
    );
    ghost.setScale(source.scaleX, source.scaleY);
    ghost.setFlipX(source.flipX);
    ghost.setTint(tint);
    ghost.setAlpha(0.55);
    ghost.setDepth(source.depth - 1);

    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      duration: 210,
      ease: "Power2",
      onComplete: () => ghost.destroy(),
    });
  }

  public spawnNovaRing(x: number, y: number, color: number = 0xff6b35) {
    const ring = this.scene.add.circle(x, y, 28, color, 0.14);
    ring.setStrokeStyle(6, color, 1);
    ring.setDepth(DEPTH.NOVA);

    this.scene.tweens.add({
      targets: ring,
      scale: 16,
      alpha: 0,
      duration: 420,
      ease: "Cubic.easeOut",
      onComplete: () => ring.destroy(),
    });

    this.spawnHitSparks(x, y, color, 34);
    this.shake(280, 0.015);
    this.triggerHitstop(75);
  }

  public spawnArcaneBurst(x: number, y: number, color: number = 0xc084fc) {
    const ring = this.scene.add.circle(x, y, 18, color, 0.2);
    ring.setStrokeStyle(4, color, 1);
    ring.setDepth(DEPTH.ARCANE);

    this.scene.tweens.add({
      targets: ring,
      scale: 3.8,
      alpha: 0,
      duration: 320,
      ease: "Quad.easeOut",
      onComplete: () => ring.destroy(),
    });

    this.spawnHitSparks(x, y, color, 16);
  }

  public floatingText(
    x: number,
    y: number,
    label: string,
    color: string = "#ffff00",
    fontSize: number = 34
  ) {
    const txt = createText(this.scene, x, y, label, {
      font: `normal ${fontSize}px custom`,
      color,
      stroke: "#000000",
      strokeThickness: 5,
    });
    txt.setOrigin(0.5, 0.5);
    txt.setDepth(DEPTH.FLOATING_TEXT);

    this.scene.tweens.add({
      targets: txt,
      y: y - 75,
      alpha: 0,
      duration: 850,
      ease: "Power2",
      onComplete: () => txt.destroy(),
    });
  }
}
