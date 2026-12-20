export const GROUND_Y = 480;
export const PICKUP_GROUND_Y = 492;
export const EDGE_WARNING_Y = 445;

export const ENTITY_Y = {
  KNIGHT: GROUND_Y,
  RONIN: GROUND_Y - 3,
  RONIN_BOSS: GROUND_Y - 14,
  ARCHER: GROUND_Y,
  ARCHER_BOSS: GROUND_Y - 9,
  NECROMANCER: GROUND_Y - 12,
  NECROMANCER_BOSS: GROUND_Y - 25,
  PALADIN: GROUND_Y + 36,
  PALADIN_BOSS: GROUND_Y + 37,
  ARROW: GROUND_Y - 28,
  SKULL: GROUND_Y - 12,
  SHOCKWAVE: GROUND_Y - 12,
} as const;

export const STORAGE_KEYS = {
  HIGH_SCORE: "knight_game_hs",
  BEST_WAVE: "knight_game_best_wave",
  BEST_BOSSES: "knight_game_best_bosses",
  SFX_MUTED: "knight_game_muted",
  BGM_MUTED: "knight_game_bgm_muted",
  GOLD: "knight_game_gold",
  UPGRADES: "knight_game_perm_upgrades",
} as const;

export const COMBO_DURATION_MS = 4800;
export const MAX_OFFSCREEN_LEASH = 480;

export type GameState = "menu" | "playing" | "paused" | "shop" | "gameover";
export type GameMode = "classic" | "boss_rush";
export type BossKind = "ronin" | "archer" | "necromancer" | "paladin";

export interface SceneRestartData {
  autoStart?: boolean;
  mode?: GameMode;
}

export const DEPTH = {
  FIREFLIES: 6,
  DUST: 8,
  ENEMY: 9,
  KNIGHT: 10,
  BOSS: 11,
  PICKUP_GLOW: 11,
  PICKUP: 12,
  PICKUP_LABEL: 13,
  TRAIL: 14,
  PROJECTILE: 15,
  HP_BAR_BG: 40,
  HP_BAR_FILL: 41,
  STATUS_TEXT: 45,
  TELEGRAPH: 52,
  BLOOD: 55,
  SPARKS: 60,
  ARCANE: 62,
  SHIELD_RING: 65,
  NOVA: 70,
  FLOATING_TEXT: 140,
  EDGE_WARNING: 160,
  BANNER: 170,
  HUD: 180,
  BOSS_BAR: 185,
  MENU_OVERLAY: 210,
  SHOP_OVERLAY: 218,
  PAUSE_OVERLAY: 222,
  GAMEOVER_OVERLAY: 230,
  ARMORY_OVERLAY: 240,
  VIGNETTE: 250,
} as const;
