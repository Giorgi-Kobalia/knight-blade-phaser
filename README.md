# Knight Blade

A side-scrolling 2D action combat game built with **Phaser 3**, **TypeScript**, and **Vite**.

**Live Demo:** https://giorgi-kobalia.github.io/knight-blade-phaser/

## Overview

Defend the forest against escalating enemy waves and rotating bosses. Time your shield on enemy attack glints to trigger **Perfect Parries**—stunning melee foes, reflecting projectiles back at attackers, and unlocking a golden **Riposte** counter-slash. Chain 3-hit sword combos, dash through crowds with invincibility frames, collect **Gold** for in-run **Camp Merchant** upgrades, and invest in permanent **Royal Armory** perks between runs.

## Controls

| Action | Keyboard / Mouse | Gamepad |
| ------ | ---------------- | ------- |
| Move Left / Right | `A` / `D` or `←` / `→` | Left Stick / D-Pad |
| Sword Attack / Riposte | `Space`, `LMB`, `F`, `J` | `A` / `X` / `RB` |
| Shield & Perfect Parry | `Shift` or `RMB` | `B` / `LB` / `LT` |
| Dash (invincibility frames) | `E`, `Q`, `L` | `Y` / `RT` |
| Pause / Resume | `Esc` / `P` | `Start` |
| Toggle Sound Effects | `M` | — |
| Toggle Music | `N` | — |
| Play Again (Game Over) | `R` / `Enter` | `Start` |

## Game Modes & Progression

- **Classic Mode**: Progressive waves unlocking Ronin (Wave 1), Archer (Wave 2), Necromancer (Wave 3), and armored Paladin (Wave 4), with a rotating Boss Fight every 5th wave.
- **Boss Fights Mode**: Back-to-back randomized Boss encounters where each boss type independently scales (`MK.2`, `MK.3`...) with increased HP, speed, and upgraded attack patterns.
- **Camp Merchant Shop**: Opens automatically between milestone waves and after every Boss, offering in-run purchases (Field Potion, Heart Vessel, Sharpen Blade, Tempered Shield, Wind Boots, War Elixir).
- **Royal Armory**: Accessible from the Main Menu and Game Over screen to spend saved Gold on 5 permanent upgrades (**Iron Vitality**, **Forged Edge**, **Aegis Mastery**, **Phantom Stride**, **Golden Greed**) with a free 100% refund option.

## Features

- Dedicated `PreloadScene` with progress bar and responsive HD viewport scaling (zero black bars in fullscreen)
- 12-layer parallax forest background with drifting fireflies and boss twilight atmosphere tints
- Procedural Web Audio API sound effects and adaptive dark-fantasy background music (menu, combat, and boss themes) with zero external audio files
- Combat feel: synchronized hitstop freeze, input buffering, enemy attack telegraphs, 3-hit cleave finisher, Parry Riposte, pooled particle effects, camera shake, dash afterimages, and offscreen enemy/projectile indicators
- Persistent records, Gold wallet, and permanent upgrades stored in `localStorage`

## Project Structure

```text
src/
├── classes/
│   ├── entities/          # Knight, BaseEnemy, Ronin, Archer, Necromancer, Paladin
│   ├── background.class.ts
│   ├── pickup.class.ts
│   └── projectile.class.ts
├── constants/             # Sprite animation configs and centralized game constants
├── manifests/             # Parallax background layer manifest
├── scenes/                # PreloadScene and MainScene orchestrator
├── systems/               # SoundManager, VfxManager, WaveDirector, CombatSystem, ProgressionManager
├── ui/                    # HudManager, OverlaysManager, ShopOverlay
├── utils/                 # Hitbox, text, and HD viewport helpers
└── main.ts                # Phaser bootstrap and Vite HMR lifecycle cleanup
```

## Tech Stack

- [Phaser 3](https://phaser.io/) v3.88
- TypeScript 5.7 (strict mode)
- Vite 6.2

## Scripts

```bash
npm install
npm run dev        # Start local dev server on http://localhost:3000
npm run typecheck  # Run TypeScript strict type checking
npm run build      # Typecheck and build production bundle into ./dist
npm run preview    # Preview production build on http://localhost:3000
```

## Deployment

Pushes to `main` automatically run `npm ci`, `npm run build`, and publish `./dist` to GitHub Pages via [`.github/workflows/static.yml`](.github/workflows/static.yml).
