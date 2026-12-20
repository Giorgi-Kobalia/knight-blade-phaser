import Phaser from "phaser";
import { DEPTH } from "../constants";
import {
  PERM_UPGRADE_DEFS,
  ProgressionManager,
  type CampItemId,
  type PermUpgradeId,
} from "../systems/progression.manager";
import type { SoundManager } from "../systems/sound.manager";
import { createText, uiFont } from "../utils/text.helper";
import {
  getViewCenterX,
  getViewHeight,
  getViewWidth,
} from "../utils/viewport.helper";

export interface ShopOverlayCallbacks {
  getKnightLives: () => number;
  onBuyCampItem: (id: CampItemId) => boolean;
  onCampContinue: () => void;
  onPermUpgradesChanged: () => void;
}

export class ShopOverlay {
  private scene: Phaser.Scene;
  private progression: ProgressionManager;
  private sound: SoundManager;
  private callbacks: ShopOverlayCallbacks;

  private campContainer?: Phaser.GameObjects.Container;
  private campBackdrop?: Phaser.GameObjects.Rectangle;
  private campCenter?: Phaser.GameObjects.Container;
  private campWaveTitle: string = "";

  private armoryContainer?: Phaser.GameObjects.Container;
  private armoryBackdrop?: Phaser.GameObjects.Rectangle;
  private armoryCenter?: Phaser.GameObjects.Container;
  private armoryOnClose?: () => void;

  constructor(
    scene: Phaser.Scene,
    progression: ProgressionManager,
    sound: SoundManager,
    callbacks: ShopOverlayCallbacks
  ) {
    this.scene = scene;
    this.progression = progression;
    this.sound = sound;
    this.callbacks = callbacks;
  }

  public isCampOpen(): boolean {
    return Boolean(this.campContainer);
  }

  public isArmoryOpen(): boolean {
    return Boolean(this.armoryContainer);
  }

  public resize(width: number, height: number) {
    const cx = width / 2;
    this.campBackdrop?.setPosition(cx, height / 2).setSize(width, height);
    this.campCenter?.setX(cx);

    this.armoryBackdrop?.setPosition(cx, height / 2).setSize(width, height);
    this.armoryCenter?.setX(cx);
  }

  public openCampShop(completedWave: number, wasBoss: boolean) {
    this.campWaveTitle = wasBoss
      ? `BOSS SLAIN  вЂ”  CAMP MERCHANT`
      : `WAVE ${completedWave} CLEAR  вЂ”  CAMP MERCHANT`;
    this.renderCampShop();
  }

  public closeCampShop() {
    this.campContainer?.destroy(true);
    this.campContainer = undefined;
    this.campBackdrop = undefined;
    this.campCenter = undefined;
  }

  private renderCampShop() {
    this.closeCampShop();

    const w = getViewWidth(this.scene);
    const h = getViewHeight(this.scene);
    const cx = getViewCenterX(this.scene);

    this.campContainer = this.scene.add
      .container(0, 0)
      .setDepth(DEPTH.SHOP_OVERLAY);
    this.campBackdrop = this.scene.add.rectangle(
      cx,
      h / 2,
      w,
      h,
      0x040712,
      0.78
    );
    this.campCenter = this.scene.add.container(cx, 0);

    const panel = this.scene.add
      .rectangle(0, h / 2, 920, 520, 0x0f172a, 0.96)
      .setStrokeStyle(3, 0xfbbf24);

    const title = createText(this.scene, 0, 62, this.campWaveTitle, {
      font: "normal 34px custom",
      color: "#fde047",
      stroke: "#000000",
      strokeThickness: 6,
    }).setOrigin(0.5, 0.5);

    const stats = this.progression.getStats();
    const lives = this.callbacks.getKnightLives();
    const gold = this.progression.getGold();

    const goldIcon = this.scene.add
      .image(-395, 106, "vfx_gold_icon")
      .setScale(1.65);
    const goldLabel = createText(this.scene, -372, 106, `GOLD: ${gold}`, {
      font: uiFont(20, "800"),
      color: "#fde047",
      stroke: "#000000",
      strokeThickness: 4,
    }).setOrigin(0, 0.5);

    const summaryText = createText(
      this.scene,
      405,
      106,
      `HP: ${lives}/${stats.maxLives}   |   DMG: ${stats.baseDamage}   |   STAMINA: ${stats.maxStamina}`,
      {
        font: uiFont(15, "700"),
        color: "#cbd5e1",
      }
    ).setOrigin(1, 0.5);

    this.campCenter.add([panel, title, goldIcon, goldLabel, summaryText]);

    const items = this.progression.getCampShopItems(lives);
    const cardW = 266;
    const cardH = 148;
    const gapX = 18;
    const gapY = 16;
    const startX = -(cardW + gapX);
    const startY = 208;

    items.forEach((item, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = startX + col * (cardW + gapX);
      const y = startY + row * (cardH + gapY);

      const cardBg = this.scene.add
        .rectangle(x, y, cardW, cardH, 0x020617, 0.88)
        .setStrokeStyle(2, item.canBuy ? item.accentColor : 0x334155);

      const nameTxt = createText(this.scene, x - cardW / 2 + 14, y - 52, item.name, {
        font: uiFont(16, "800"),
        color: item.accentHex,
      }).setOrigin(0, 0.5);

      const lvTxt = createText(
        this.scene,
        x + cardW / 2 - 14,
        y - 52,
        item.levelLabel,
        {
          font: uiFont(12, "700"),
          color: "#94a3b8",
        }
      ).setOrigin(1, 0.5);

      const descTxt = createText(this.scene, x, y - 10, item.description, {
        font: uiFont(13, "600"),
        color: "#e2e8f0",
        align: "center",
        wordWrap: { width: cardW - 26 },
      }).setOrigin(0.5, 0.5);

      const btnBg = this.scene.add
        .rectangle(
          x,
          y + 42,
          cardW - 34,
          36,
          item.canBuy ? 0x1e293b : 0x0f172a,
          1
        )
        .setStrokeStyle(2, item.canBuy ? 0xfbbf24 : 0x334155);

      const btnLabel = item.reason
        ? item.reason
        : `BUY  вЂ”  ${item.cost} G`;
      const btnTxt = createText(this.scene, x, y + 42, btnLabel, {
        font: uiFont(15, "800"),
        color: item.canBuy
          ? "#fde047"
          : item.reason
          ? "#64748b"
          : "#ef4444",
      }).setOrigin(0.5, 0.5);

      if (item.canBuy) {
        btnBg.setInteractive({ useHandCursor: true });
        btnBg.on("pointerover", () => {
          btnBg.setFillStyle(0x334155);
          btnBg.setStrokeStyle(2, 0xfef08a);
        });
        btnBg.on("pointerout", () => {
          btnBg.setFillStyle(0x1e293b);
          btnBg.setStrokeStyle(2, 0xfbbf24);
        });
        btnBg.on("pointerdown", () => {
          if (this.callbacks.onBuyCampItem(item.id)) {
            this.sound.coinPickup();
            this.renderCampShop();
          }
        });
      }

      this.campCenter!.add([cardBg, nameTxt, lvTxt, descTxt, btnBg, btnTxt]);
    });

    const nextBg = this.scene.add
      .rectangle(0, 494, 340, 50, 0x15803d, 1)
      .setStrokeStyle(3, 0x4ade80)
      .setInteractive({ useHandCursor: true });
    const nextTxt = createText(this.scene, 0, 494, "NEXT WAVE  [ENTER]", {
      font: uiFont(20, "800"),
      color: "#ffffff",
      stroke: "#000000",
      strokeThickness: 4,
    }).setOrigin(0.5, 0.5);

    nextBg.on("pointerover", () => {
      nextBg.setFillStyle(0x16a34a);
      nextBg.setStrokeStyle(3, 0xfde047);
    });
    nextBg.on("pointerout", () => {
      nextBg.setFillStyle(0x15803d);
      nextBg.setStrokeStyle(3, 0x4ade80);
    });
    nextBg.on("pointerdown", () => {
      this.sound.uiClick();
      this.callbacks.onCampContinue();
    });

    this.campCenter.add([nextBg, nextTxt]);
    this.campContainer.add([this.campBackdrop, this.campCenter]);
  }

  public openArmory(onClose?: () => void) {
    this.armoryOnClose = onClose;
    this.renderArmory();
  }

  public closeArmory() {
    if (!this.armoryContainer) return;
    this.armoryContainer.destroy(true);
    this.armoryContainer = undefined;
    this.armoryBackdrop = undefined;
    this.armoryCenter = undefined;
    const cb = this.armoryOnClose;
    this.armoryOnClose = undefined;
    cb?.();
  }

  private renderArmory() {
    this.armoryContainer?.destroy(true);

    const w = getViewWidth(this.scene);
    const h = getViewHeight(this.scene);
    const cx = getViewCenterX(this.scene);

    this.armoryContainer = this.scene.add
      .container(0, 0)
      .setDepth(DEPTH.ARMORY_OVERLAY);
    this.armoryBackdrop = this.scene.add.rectangle(
      cx,
      h / 2,
      w,
      h,
      0x030712,
      0.86
    );
    this.armoryCenter = this.scene.add.container(cx, 0);

    const panel = this.scene.add
      .rectangle(0, h / 2, 920, 528, 0x0f172a, 0.98)
      .setStrokeStyle(3, 0xfbbf24);

    const title = createText(
      this.scene,
      0,
      58,
      "ROYAL ARMORY  вЂ”  PERMANENT UPGRADES",
      {
        font: "normal 32px custom",
        color: "#fde047",
        stroke: "#000000",
        strokeThickness: 6,
      }
    ).setOrigin(0.5, 0.5);

    const gold = this.progression.getGold();
    const goldIcon = this.scene.add
      .image(-92, 96, "vfx_gold_icon")
      .setScale(1.65);
    const goldTxt = createText(this.scene, -68, 96, `GOLD: ${gold}`, {
      font: uiFont(20, "800"),
      color: "#fde047",
      stroke: "#000000",
      strokeThickness: 4,
    }).setOrigin(0, 0.5);

    this.armoryCenter.add([panel, title, goldIcon, goldTxt]);

    const rowStartY = 148;
    const rowStepY = 64;

    PERM_UPGRADE_DEFS.forEach((def, idx) => {
      const y = rowStartY + idx * rowStepY;
      const lv = this.progression.getPermLevel(def.id);
      const nextCost = this.progression.getPermNextCost(def.id);
      const canBuy = nextCost !== null && gold >= nextCost;

      const rowBg = this.scene.add
        .rectangle(0, y, 856, 54, 0x020617, 0.86)
        .setStrokeStyle(2, canBuy ? 0xfbbf24 : 0x334155);

      const nameTxt = createText(this.scene, -408, y - 10, def.name, {
        font: uiFont(16, "800"),
        color: def.accentColor,
      }).setOrigin(0, 0.5);

      const descTxt = createText(this.scene, -408, y + 12, def.description, {
        font: uiFont(13, "600"),
        color: "#cbd5e1",
      }).setOrigin(0, 0.5);

      const pips: Phaser.GameObjects.GameObject[] = [];
      for (let p = 0; p < def.maxLevel; p++) {
        const filled = p < lv;
        pips.push(
          this.scene.add
            .rectangle(166 + p * 22, y, 16, 16, filled ? 0xfbbf24 : 0x1e293b, 1)
            .setStrokeStyle(2, filled ? 0xfef08a : 0x475569)
        );
      }

      const btnBg = this.scene.add
        .rectangle(332, y, 174, 38, canBuy ? 0x1e293b : 0x0f172a, 1)
        .setStrokeStyle(2, canBuy ? 0xfbbf24 : 0x334155);

      const btnLabel =
        nextCost === null ? "MAXED" : `BUY  вЂ”  ${nextCost} G`;
      const btnTxt = createText(this.scene, 332, y, btnLabel, {
        font: uiFont(15, "800"),
        color:
          nextCost === null ? "#4ade80" : canBuy ? "#fde047" : "#ef4444",
      }).setOrigin(0.5, 0.5);

      if (canBuy) {
        btnBg.setInteractive({ useHandCursor: true });
        btnBg.on("pointerover", () => {
          btnBg.setFillStyle(0x334155);
          btnBg.setStrokeStyle(2, 0xfef08a);
        });
        btnBg.on("pointerout", () => {
          btnBg.setFillStyle(0x1e293b);
          btnBg.setStrokeStyle(2, 0xfbbf24);
        });
        btnBg.on("pointerdown", () => {
          this.handlePermBuy(def.id);
        });
      }

      this.armoryCenter!.add([rowBg, nameTxt, descTxt, ...pips, btnBg, btnTxt]);
    });

    const invested = this.progression.getTotalInvestedPermGold();
    const refundBg = this.scene.add
      .rectangle(-180, 496, 300, 46, invested > 0 ? 0x3f1d2b : 0x111827, 1)
      .setStrokeStyle(2, invested > 0 ? 0xf87171 : 0x334155);
    const refundTxt = createText(
      this.scene,
      -180,
      496,
      invested > 0 ? `REFUND ALL (+${invested} G)` : "NO UPGRADES TO REFUND",
      {
        font: uiFont(15, "800"),
        color: invested > 0 ? "#fecaca" : "#64748b",
      }
    ).setOrigin(0.5, 0.5);

    if (invested > 0) {
      refundBg.setInteractive({ useHandCursor: true });
      refundBg.on("pointerover", () => refundBg.setFillStyle(0x7f1d1d));
      refundBg.on("pointerout", () => refundBg.setFillStyle(0x3f1d2b));
      refundBg.on("pointerdown", () => {
        this.progression.refundAllPermUpgrades();
        this.sound.pickup();
        this.callbacks.onPermUpgradesChanged();
        this.renderArmory();
      });
    }

    const backBg = this.scene.add
      .rectangle(180, 496, 260, 46, 0xb45309, 1)
      .setStrokeStyle(2, 0xfde047)
      .setInteractive({ useHandCursor: true });
    const backTxt = createText(this.scene, 180, 496, "BACK  [ESC]", {
      font: uiFont(18, "800"),
      color: "#ffffff",
    }).setOrigin(0.5, 0.5);

    backBg.on("pointerover", () => backBg.setFillStyle(0xd97706));
    backBg.on("pointerout", () => backBg.setFillStyle(0xb45309));
    backBg.on("pointerdown", () => {
      this.sound.uiClick();
      this.closeArmory();
    });

    this.armoryCenter.add([refundBg, refundTxt, backBg, backTxt]);
    this.armoryContainer.add([this.armoryBackdrop, this.armoryCenter]);
  }

  private handlePermBuy(id: PermUpgradeId) {
    if (this.progression.buyPermUpgrade(id)) {
      this.sound.coinPickup();
      this.callbacks.onPermUpgradesChanged();
      this.renderArmory();
    }
  }
}
