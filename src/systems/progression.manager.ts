import { STORAGE_KEYS } from "../constants";

export type PermUpgradeId = "vitality" | "blade" | "shield" | "dash" | "greed";
export type CampItemId =
  | "heal"
  | "max_hp"
  | "sharpen"
  | "shield_temper"
  | "wind_boots"
  | "elixir";

export interface PermUpgradeDef {
  id: PermUpgradeId;
  name: string;
  description: string;
  maxLevel: number;
  costs: number[];
  accentColor: string;
}

export interface ComputedKnightStats {
  startLives: number;
  maxLives: number;
  maxStamina: number;
  baseDamage: number;
  bonusRiposteDamage: number;
  attackSpeedMultiplier: number;
  bonusParryMs: number;
  dashCooldownMultiplier: number;
  moveSpeedMultiplier: number;
  goldMultiplier: number;
  bonusGoldDropChance: number;
}

export interface CampShopItemView {
  id: CampItemId;
  name: string;
  description: string;
  cost: number;
  levelLabel: string;
  accentColor: number;
  accentHex: string;
  canBuy: boolean;
  reason?: string;
}

export const PERM_UPGRADE_DEFS: PermUpgradeDef[] = [
  {
    id: "vitality",
    name: "IRON VITALITY",
    description: "+1 Start HP & +1 Max HP per level",
    maxLevel: 3,
    costs: [110, 240, 440],
    accentColor: "#ff5577",
  },
  {
    id: "blade",
    name: "FORGED EDGE",
    description: "+12% Swing Speed/lv; Lv2: +1 Riposte; Lv3: +1 Base DMG",
    maxLevel: 3,
    costs: [140, 300, 560],
    accentColor: "#ff9933",
  },
  {
    id: "shield",
    name: "AEGIS MASTERY",
    description: "+20 Max Shield Stamina & +30ms Parry Window per level",
    maxLevel: 3,
    costs: [95, 210, 380],
    accentColor: "#38bdf8",
  },
  {
    id: "dash",
    name: "PHANTOM STRIDE",
    description: "-12% Dash Cooldown & +8% Move Speed per level",
    maxLevel: 3,
    costs: [95, 210, 380],
    accentColor: "#34d399",
  },
  {
    id: "greed",
    name: "GOLDEN GREED",
    description: "+25% Gold Earned & higher Gold Relic drop rate",
    maxLevel: 3,
    costs: [85, 190, 340],
    accentColor: "#fde047",
  },
];

const DEFAULT_PERM_LEVELS: Record<PermUpgradeId, number> = {
  vitality: 0,
  blade: 0,
  shield: 0,
  dash: 0,
  greed: 0,
};

export interface RunUpgradeState {
  healPurchases: number;
  maxHpLevel: number;
  sharpenLevel: number;
  shieldLevel: number;
  bootsLevel: number;
  elixirBoughtThisVisit: boolean;
}

export class ProgressionManager {
  private static instance: ProgressionManager | null = null;

  private gold: number = 0;
  private runGoldEarned: number = 0;
  private permLevels: Record<PermUpgradeId, number> = { ...DEFAULT_PERM_LEVELS };
  private runState: RunUpgradeState = this.createFreshRunState();

  private constructor() {
    this.load();
  }

  public static getInstance(): ProgressionManager {
    if (!ProgressionManager.instance) {
      ProgressionManager.instance = new ProgressionManager();
    }
    return ProgressionManager.instance;
  }

  private createFreshRunState(): RunUpgradeState {
    return {
      healPurchases: 0,
      maxHpLevel: 0,
      sharpenLevel: 0,
      shieldLevel: 0,
      bootsLevel: 0,
      elixirBoughtThisVisit: false,
    };
  }

  private load() {
    const savedGold = parseInt(
      localStorage.getItem(STORAGE_KEYS.GOLD) || "0",
      10
    );
    this.gold = Number.isFinite(savedGold) && savedGold > 0 ? savedGold : 0;

    try {
      const raw = localStorage.getItem(STORAGE_KEYS.UPGRADES);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Record<PermUpgradeId, number>>;
        for (const def of PERM_UPGRADE_DEFS) {
          const val = Number(parsed[def.id] ?? 0);
          this.permLevels[def.id] = Number.isFinite(val)
            ? Math.max(0, Math.min(def.maxLevel, Math.floor(val)))
            : 0;
        }
      }
    } catch {
      this.permLevels = { ...DEFAULT_PERM_LEVELS };
    }
  }

  private save() {
    localStorage.setItem(STORAGE_KEYS.GOLD, String(this.gold));
    localStorage.setItem(STORAGE_KEYS.UPGRADES, JSON.stringify(this.permLevels));
  }

  public startNewRun() {
    this.runGoldEarned = 0;
    this.runState = this.createFreshRunState();
  }

  public beginCampVisit() {
    this.runState.elixirBoughtThisVisit = false;
  }

  public getGold(): number {
    return this.gold;
  }

  public getRunGoldEarned(): number {
    return this.runGoldEarned;
  }

  public addGold(baseAmount: number, applyGreedBonus: boolean = true): number {
    const mult = applyGreedBonus ? this.getStats().goldMultiplier : 1;
    const earned = Math.max(1, Math.round(baseAmount * mult));
    this.gold += earned;
    this.runGoldEarned += earned;
    this.save();
    return earned;
  }

  public spendGold(amount: number): boolean {
    if (amount < 0 || this.gold < amount) return false;
    this.gold -= amount;
    this.save();
    return true;
  }

  public getPermLevel(id: PermUpgradeId): number {
    return this.permLevels[id];
  }

  public getPermNextCost(id: PermUpgradeId): number | null {
    const def = PERM_UPGRADE_DEFS.find((u) => u.id === id);
    if (!def) return null;
    const lv = this.permLevels[id];
    if (lv >= def.maxLevel) return null;
    return def.costs[lv];
  }

  public buyPermUpgrade(id: PermUpgradeId): boolean {
    const cost = this.getPermNextCost(id);
    if (cost === null || !this.spendGold(cost)) return false;
    this.permLevels[id]++;
    this.save();
    return true;
  }

  public getTotalInvestedPermGold(): number {
    let total = 0;
    for (const def of PERM_UPGRADE_DEFS) {
      const lv = this.permLevels[def.id];
      for (let i = 0; i < lv; i++) {
        total += def.costs[i];
      }
    }
    return total;
  }

  public refundAllPermUpgrades(): number {
    const refunded = this.getTotalInvestedPermGold();
    if (refunded <= 0) return 0;
    this.permLevels = { ...DEFAULT_PERM_LEVELS };
    this.gold += refunded;
    this.save();
    return refunded;
  }

  public getStats(): ComputedKnightStats {
    const p = this.permLevels;
    const r = this.runState;

    const startLives = 3 + p.vitality;
    const maxLives = Math.min(10, 5 + p.vitality + r.maxHpLevel);
    const maxStamina = 100 + p.shield * 20 + r.shieldLevel * 25;
    const baseDamage = 1 + (p.blade >= 3 ? 1 : 0) + r.sharpenLevel;
    const bonusRiposteDamage = p.blade >= 2 ? 1 : 0;
    const attackSpeedMultiplier = 1 + p.blade * 0.12;
    const bonusParryMs = p.shield * 30 + r.shieldLevel * 40;
    const dashCooldownMultiplier = Math.max(
      0.4,
      (1 - p.dash * 0.12) * Math.pow(0.82, r.bootsLevel)
    );
    const moveSpeedMultiplier = 1 + p.dash * 0.08 + r.bootsLevel * 0.12;
    const goldMultiplier = 1 + p.greed * 0.25;
    const bonusGoldDropChance = p.greed * 0.04;

    return {
      startLives,
      maxLives,
      maxStamina,
      baseDamage,
      bonusRiposteDamage,
      attackSpeedMultiplier,
      bonusParryMs,
      dashCooldownMultiplier,
      moveSpeedMultiplier,
      goldMultiplier,
      bonusGoldDropChance,
    };
  }

  public getCampShopItems(currentLives: number): CampShopItemView[] {
    const stats = this.getStats();
    const r = this.runState;
    const gold = this.gold;

    const healCost = 35 + r.healPurchases * 15;
    const maxHpCost = 90 + r.maxHpLevel * 60;
    const sharpenCost = 115 + r.sharpenLevel * 95;
    const shieldCost = 75 + r.shieldLevel * 60;
    const bootsCost = 75 + r.bootsLevel * 60;
    const elixirCost = 60;

    const atFullHp = currentLives >= stats.maxLives;
    const maxHpCapped = r.maxHpLevel >= 2 || stats.maxLives >= 10;

    return [
      {
        id: "heal",
        name: "FIELD POTION",
        description: "Restore +1 Heart immediately",
        cost: healCost,
        levelLabel: `HP ${currentLives}/${stats.maxLives}`,
        accentColor: 0xff3b5c,
        accentHex: "#ff6b81",
        canBuy: !atFullHp && gold >= healCost,
        reason: atFullHp ? "FULL HP" : undefined,
      },
      {
        id: "max_hp",
        name: "HEART VESSEL",
        description: "+1 Max HP & heal +1 for this run",
        cost: maxHpCost,
        levelLabel: `LV ${r.maxHpLevel}/2`,
        accentColor: 0xf43f5e,
        accentHex: "#fda4af",
        canBuy: !maxHpCapped && gold >= maxHpCost,
        reason: maxHpCapped ? "MAXED" : undefined,
      },
      {
        id: "sharpen",
        name: "SHARPEN BLADE",
        description: "+1 Sword Damage for this run",
        cost: sharpenCost,
        levelLabel: `LV ${r.sharpenLevel}/2`,
        accentColor: 0xff7b00,
        accentHex: "#fdba74",
        canBuy: r.sharpenLevel < 2 && gold >= sharpenCost,
        reason: r.sharpenLevel >= 2 ? "MAXED" : undefined,
      },
      {
        id: "shield_temper",
        name: "TEMPERED SHIELD",
        description: "+25 Stamina & +40ms Parry window",
        cost: shieldCost,
        levelLabel: `LV ${r.shieldLevel}/2`,
        accentColor: 0x38bdf8,
        accentHex: "#7dd3fc",
        canBuy: r.shieldLevel < 2 && gold >= shieldCost,
        reason: r.shieldLevel >= 2 ? "MAXED" : undefined,
      },
      {
        id: "wind_boots",
        name: "WIND BOOTS",
        description: "-18% Dash CD & +12% Move Speed",
        cost: bootsCost,
        levelLabel: `LV ${r.bootsLevel}/2`,
        accentColor: 0x10b981,
        accentHex: "#6ee7b7",
        canBuy: r.bootsLevel < 2 && gold >= bootsCost,
        reason: r.bootsLevel >= 2 ? "MAXED" : undefined,
      },
      {
        id: "elixir",
        name: "WAR ELIXIR",
        description: "Start next wave with Fire + Aegis (12s)",
        cost: elixirCost,
        levelLabel: r.elixirBoughtThisVisit ? "ACTIVE" : "1 / VISIT",
        accentColor: 0xfde047,
        accentHex: "#fde047",
        canBuy: !r.elixirBoughtThisVisit && gold >= elixirCost,
        reason: r.elixirBoughtThisVisit ? "EQUIPPED" : undefined,
      },
    ];
  }

  public buyCampItem(id: CampItemId, currentLives: number): boolean {
    const item = this.getCampShopItems(currentLives).find((i) => i.id === id);
    if (!item || !item.canBuy) return false;
    if (!this.spendGold(item.cost)) return false;

    if (id === "heal") {
      this.runState.healPurchases++;
    } else if (id === "max_hp") {
      this.runState.maxHpLevel++;
    } else if (id === "sharpen") {
      this.runState.sharpenLevel++;
    } else if (id === "shield_temper") {
      this.runState.shieldLevel++;
    } else if (id === "wind_boots") {
      this.runState.bootsLevel++;
    } else if (id === "elixir") {
      this.runState.elixirBoughtThisVisit = true;
    }

    return true;
  }
}
