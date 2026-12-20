import Phaser from "phaser";
import {
  archer_constants,
  bullets_constants,
  knight_constants,
  necromancer_constants,
  paladin_constants,
  ronin_constants,
} from "../constants";
import { bg_manifest } from "../manifests";
import { createText, uiFont } from "../utils/text.helper";
import {
  configureHdCamera,
  getViewCenterX,
  getViewHeight,
  getViewWidth,
  RENDER_SCALE,
} from "../utils/viewport.helper";

export class PreloadScene extends Phaser.Scene {
  private centerContainer!: Phaser.GameObjects.Container;
  private barFill!: Phaser.GameObjects.Rectangle;
  private percentText!: Phaser.GameObjects.Text;
  private assetText!: Phaser.GameObjects.Text;

  constructor() {
    super("PreloadScene");
  }

  public preload() {
    configureHdCamera(this, this.scale.width, this.scale.height);
    const w = getViewWidth(this);
    const h = getViewHeight(this);
    const cx = getViewCenterX(this);

    const backdrop = this.add.rectangle(cx, h / 2, w, h, 0x0c1122, 1);
    this.centerContainer = this.add.container(cx, h / 2);

    const title = createText(this, 0, -90, "KNIGHT BLADE", {
      font: uiFont(50, "900"),
      color: "#fde047",
      stroke: "#000000",
      strokeThickness: 7,
    }).setOrigin(0.5, 0.5);

    const subtitle = createText(this, 0, -40, "LOADING ASSETS...", {
      font: uiFont(15, "700"),
      color: "#94a3b8",
      letterSpacing: 3,
    }).setOrigin(0.5, 0.5);

    const barWidth = 420;
    const barBg = this.add
      .rectangle(0, 12, barWidth + 8, 26, 0x020617, 0.95)
      .setStrokeStyle(2, 0xfbbf24);
    this.barFill = this.add
      .rectangle(-barWidth / 2, 12, 0, 18, 0xf59e0b, 1)
      .setOrigin(0, 0.5);

    this.percentText = createText(this, 0, 48, "0%", {
      font: uiFont(17, "800"),
      color: "#f8fafc",
    }).setOrigin(0.5, 0.5);

    this.assetText = createText(this, 0, 76, "", {
      font: uiFont(13, "600"),
      color: "#64748b",
    }).setOrigin(0.5, 0.5);

    this.centerContainer.add([
      title,
      subtitle,
      barBg,
      this.barFill,
      this.percentText,
      this.assetText,
    ]);

    const onResize = (gameSize: Phaser.Structs.Size) => {
      configureHdCamera(this, gameSize.width, gameSize.height);
      const nw = gameSize.width / RENDER_SCALE;
      const nh = gameSize.height / RENDER_SCALE;
      backdrop.setPosition(nw / 2, nh / 2).setSize(nw, nh);
      this.centerContainer.setPosition(nw / 2, nh / 2);
    };
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, onResize);
    });

    this.load.on("progress", (value: number) => {
      this.barFill.width = Math.round(barWidth * value);
      this.percentText.setText(`${Math.round(value * 100)}%`);
    });

    this.load.on("fileprogress", (file: Phaser.Loader.File) => {
      this.assetText.setText(file.key);
    });

    const loadSpritesheets = (
      constants: {
        spriteKey: string;
        spritePath: string;
        spriteConfiguration: Phaser.Types.Textures.SpriteSheetConfig;
      }[]
    ) => {
      constants.forEach((element) => {
        if (!this.textures.exists(element.spriteKey)) {
          this.load.spritesheet(
            element.spriteKey,
            element.spritePath,
            element.spriteConfiguration
          );
        }
      });
    };

    bullets_constants.forEach((element) => {
      if (!this.textures.exists(element.spriteKey)) {
        this.load.image(element.spriteKey, element.spritePath);
      }
    });

    bg_manifest.forEach((element) => {
      if (!this.textures.exists(element.key)) {
        this.load.image(element.key, element.path);
      }
    });

    loadSpritesheets(archer_constants);
    loadSpritesheets(necromancer_constants);
    loadSpritesheets(paladin_constants);
    loadSpritesheets(ronin_constants);
    loadSpritesheets(knight_constants);

    this.load.font("custom", "./fonts/font.ttf");
  }

  public create() {
    this.scene.start("MainScene");
  }
}
