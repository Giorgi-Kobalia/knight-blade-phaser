import Phaser from "phaser";

export function createHitbox(
  cx: number,
  cy: number,
  width: number,
  height: number
): Phaser.Geom.Rectangle {
  return new Phaser.Geom.Rectangle(cx - width / 2, cy - height / 2, width, height);
}

export function centerHitbox(
  rect: Phaser.Geom.Rectangle | undefined,
  cx: number,
  cy: number
): void {
  if (!rect) return;
  rect.setPosition(cx - rect.width / 2, cy - rect.height / 2);
}
