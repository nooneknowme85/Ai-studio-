import { GameMode, HeroConfig, SkillMeta } from '../types/game';

export const MILESTONE_LEVEL_INTERVAL = 10;
export const QUESTIONS_PER_LEVEL = 10;
export const INITIAL_VISIBLE_LEVELS = 20;

export function getDifficultyTierLabel(level: number): string {
  if (level <= 2) return 'Standard';
  if (level <= 5) return 'Hard';
  if (level <= 8) return 'Expert';
  if (level <= 10) return 'Master';
  const tier = Math.ceil((level - 10) / 5);
  return `Ascended ${tier}`;
}

export interface GameLevelConfig {
  level: number;
  title: string;
  twistLabel: string;
  description: string;
  goalCount: number;
  livesCount: number;
  bossHpMultiplier?: number;
  snakesBoardSize?: 6 | 8 | 10;
}

export const HEROES: HeroConfig[] = [
  {
    id: 'kael',
    name: 'Kael',
    title: 'Vanguard Knight',
    unlockLevel: 1,
    maxHp: 100,
    damageMultiplier: 1,
    shieldBonus: 0,
    weaponType: 'broadsword',
    primaryHex: '#3575b8',
    accentHex: '#f0b949',
    perkLabel: 'Balanced Blade & Aegis',
    bio: 'Tempered viaduct defender armed with a gilded broadsword and kite shield.',
  },
  {
    id: 'lyra',
    name: 'Lyra',
    title: 'Sunblade Duelist',
    unlockLevel: 3,
    maxHp: 105,
    damageMultiplier: 1.18,
    shieldBonus: 2,
    weaponType: 'dualsaber',
    primaryHex: '#c94c5b',
    accentHex: '#ffd166',
    perkLabel: '+18% Strike & Skill Damage',
    bio: 'Agile crimson duelist whose twin sun-steel sabers carve rapid counter combos.',
  },
  {
    id: 'ronan',
    name: 'Ronan',
    title: 'Tempest Monk',
    unlockLevel: 6,
    maxHp: 112,
    damageMultiplier: 1.12,
    shieldBonus: 7,
    weaponType: 'staff',
    primaryHex: '#2e9e6d',
    accentHex: '#7ef2be',
    perkLabel: '+7 Guard & +12% Attack',
    bio: 'Emerald temple guardian wielding a bronze-tipped storm staff with iron defense.',
  },
  {
    id: 'aurelia',
    name: 'Aurelia',
    title: 'Astral Champion',
    unlockLevel: 9,
    maxHp: 125,
    damageMultiplier: 1.28,
    shieldBonus: 8,
    weaponType: 'greatsword',
    primaryHex: '#6356c7',
    accentHex: '#ffe38e',
    perkLabel: '125 HP · +28% Astral Power',
    bio: 'Master of the hundred trials carrying an astral starlight greatsword.',
  },
];

export const BATTLE_SKILLS: SkillMeta[] = [
  {
    id: 'strike',
    label: 'Strike',
    hotkey: 'Q',
    hint: 'Heavy dmg',
    unlockLevel: 1,
    description: 'Dash forward with a direct weapon slash.',
  },
  {
    id: 'shield',
    label: 'Shield',
    hotkey: 'W',
    hint: '+24 guard',
    unlockLevel: 1,
    description: 'Raise guard stance to absorb enemy attacks.',
  },
  {
    id: 'heal',
    label: 'Heal',
    hotkey: 'E',
    hint: '+26 HP',
    unlockLevel: 1,
    description: 'Restore health between boss exchanges.',
  },
  {
    id: 'special',
    label: 'Special',
    hotkey: 'R',
    hint: '3/3 charge',
    unlockLevel: 1,
    requiresFullCharge: true,
    description: 'Spend 3 streak charges for a crushing overdrive combo.',
  },
  {
    id: 'parry',
    label: 'Parry',
    hotkey: 'T',
    hint: 'Lv2 · Counter',
    unlockLevel: 2,
    description: 'Blocks incoming damage and reflects counter-strike damage back.',
  },
  {
    id: 'cleave',
    label: 'Cleave',
    hotkey: 'Y',
    hint: 'Lv4 · Drain',
    unlockLevel: 4,
    description: 'Heavy leaping slash that heals 35% of damage dealt.',
  },
  {
    id: 'aegis',
    label: 'Aegis+',
    hotkey: 'U',
    hint: 'Lv6 · +36 guard',
    unlockLevel: 6,
    description: 'Reinforced barrier that stacks massive shield.',
  },
  {
    id: 'finisher',
    label: 'Astral',
    hotkey: 'I',
    hint: 'Lv8 · Ult 3/3',
    unlockLevel: 8,
    requiresFullCharge: true,
    description: 'Ultimate 3-charge meteor strike that pierces boss guard.',
  },
];

const LEVEL_NAMES = [
  'Warm-Up Trial',
  'Bronze Awakening',
  'Steady Tempo',
  'Rising Current',
  'Twin Challenge',
  'Hazard Shift',
  'High Voltage',
  'Iron Gauntlet',
  'Grand Mastery',
  '100-Question Milestone',
];

function getLevelTitle(lv: number): string {
  if (lv <= LEVEL_NAMES.length) {
    return `Lv ${lv} · ${LEVEL_NAMES[lv - 1]}`;
  }
  if (lv % MILESTONE_LEVEL_INTERVAL === 0) {
    return `Lv ${lv} · ${lv * QUESTIONS_PER_LEVEL}-Question Milestone`;
  }
  const tier = Math.ceil((lv - 10) / 5);
  return `Lv ${lv} · Ascended Trial ${tier}`;
}

export function getLevelConfig(mode: GameMode, level: number): GameLevelConfig {
  const lv = Math.max(1, level);
  const title = getLevelTitle(lv);

  switch (mode) {
    case 'boss': {
      const twistLabel =
        lv <= 2
          ? 'Ignathar · Standard Combat'
          : lv <= 4
            ? 'Vaelor · Parry & Cleave Tiers'
            : lv <= 6
              ? 'Seraphis · Astral Guard'
              : lv <= 8
                ? 'Malakor · Storm Fury'
                : lv <= 10
                  ? 'Valkorion · Emperor Clash'
                  : `Ascended Bosses · +${Math.round((lv - 1) * 20)}% HP`;
      return {
        level: lv,
        title,
        twistLabel,
        description:
          lv === 2
            ? 'Unlocks Counter Parry skill upon entry. Enemies grow stronger every level!'
            : lv === 3
              ? 'Face Vaelor and unlock Sunblade Duelist Lyra!'
              : lv === 4
                ? 'Unlocks Vampiric Cleave skill with harder medium-tier questions.'
                : lv === 6
                  ? 'Face Seraphis with Ronan unlocked & Aegis Surge!'
                  : lv === 8
                    ? 'Malakor enters with Astral Finisher unlocked & heavy counter hits.'
                    : lv === 9 || lv === 10
                      ? 'Aurelia joins against Obsidian Emperor Valkorion — clear Lv 10 for your 100Q milestone!'
                      : lv > 10
                        ? `Ascended Level ${lv}: bosses carry higher HP, fierce attacks, and tough questions.`
                        : 'Answer right to dash, slash, and parry on the 3D viaduct stage.',
        goalCount: QUESTIONS_PER_LEVEL,
        livesCount: 1,
        bossHpMultiplier: 1 + (lv - 1) * 0.2,
      };
    }

    case 'range': {
      const twistLabel =
        lv <= 2
          ? 'Steady Pillars'
          : lv <= 5
            ? 'Bobbing & Swaying Targets'
            : lv <= 8
              ? 'Crosswind Gusts'
              : lv <= 11
                ? 'Orbiting Stone Blockers'
                : 'Twin-Shield Gale Force';
      return {
        level: lv,
        title,
        twistLabel,
        description:
          lv <= 2
            ? 'Aim the arcane sling at 10 stationary rune pillars.'
            : lv <= 5
              ? 'Targets bob faster and shift heights with every rising level.'
              : lv <= 8
                ? 'Stronger crosswinds curve your launched orb mid-flight.'
                : lv <= 11
                  ? 'Orbiting stone shields physically deflect sloppy sling arcs—aim cleanly!'
                  : 'Twin orbiting shields & high-speed gale winds guard every pillar.',
        goalCount: QUESTIONS_PER_LEVEL,
        livesCount: lv >= 8 ? 4 : 3,
      };
    }

    case 'vault': {
      const twistLabel =
        lv <= 2
          ? 'Static Brass Ring'
          : lv <= 5
            ? 'Rotating Gear Dial'
            : lv <= 8
              ? 'Laser Sweep & Master Pins'
              : lv <= 11
                ? 'High-Speed Dual Ring'
                : 'Twin-Laser Overdrive';
      return {
        level: lv,
        title,
        twistLabel,
        description:
          lv <= 2
            ? 'Crack 10 brass tumblers before 3 alarm strikes seal the vault.'
            : lv <= 5
              ? 'The gear ring rotates keys around the vault face faster each level.'
              : lv <= 8
                ? 'Streaks activate Master Gold Pins while security beams sweep past.'
                : lv <= 11
                  ? 'Rapid gear rotation with 10 reinforced tumblers and harder questions.'
                  : 'Dual counter-rotating security lasers and overdrive gears!',
        goalCount: QUESTIONS_PER_LEVEL,
        livesCount: 3,
      };
    }

    case 'defuse': {
      const twistLabel =
        lv <= 2
          ? 'Straight Braided Cables'
          : lv <= 5
            ? 'Crossed & Woven Wires'
            : lv <= 8
              ? 'Flickering Surge Dimmer'
              : lv <= 11
                ? 'Swaying High Voltage'
                : 'Hyper-Arc Storm';
      return {
        level: lv,
        title,
        twistLabel,
        description:
          lv <= 2
            ? 'Trace and snip 10 arcane wires cleanly.'
            : lv <= 5
              ? 'Wires cross and weave mid-panel—follow each line to its tag.'
              : lv <= 8
                ? 'Lantern surges pulse across the rig while cable weave tightens.'
                : 'Crackling high-voltage arcs pulse faster along shifting braided cables.',
        goalCount: QUESTIONS_PER_LEVEL,
        livesCount: 3,
      };
    }

    case 'forge': {
      const twistLabel =
        lv <= 2
          ? 'Iron Tempering'
          : lv <= 5
            ? 'Ember Heat Multiplier'
            : lv <= 8
              ? 'Drifting Anvil Runes'
              : lv <= 11
                ? 'Mythril Sun Crown'
                : 'Astral Anvil Overdrive';
      return {
        level: lv,
        title,
        twistLabel,
        description:
          lv <= 2
            ? 'Hammer 10 glowing rune seals onto the anvil.'
            : lv <= 5
              ? 'Streaks superheat the blade from ember gold into cyan plasma.'
              : lv <= 8
                ? 'Rune seals float gently around the anvil as heat intensifies.'
                : 'Faster drifting rune seals and tough questions on the master anvil.',
        goalCount: QUESTIONS_PER_LEVEL,
        livesCount: 3,
      };
    }

    case 'snakes': {
      const boardSize: 6 | 8 | 10 = lv <= 3 ? 6 : lv <= 6 ? 8 : 10;
      const twistLabel =
        boardSize === 6
          ? '6×6 Temple · 36 Tiles'
          : boardSize === 8
            ? '8×8 Courtyard · Boost & Frost'
            : lv >= 10
              ? '10×10 Gauntlet · Extra Snakes & Fast CPU'
              : '10×10 Grand Ascent · 100 Tiles';
      return {
        level: lv,
        title,
        twistLabel,
        description:
          boardSize === 6
            ? 'Race the Computer to Tile 36 with randomized ladders, snakes & Surprise Gates.'
            : boardSize === 8
              ? 'Expanded 64-tile board adding Boost (+3) and Frost Freeze traps!'
              : lv >= 10
                ? 'Full 100-tile Gauntlet with extra snakes and a boosted Computer rival!'
                : 'Full 100-tile Grand Temple race with intense ladder climbs & Surprise Gates.',
        goalCount: boardSize * boardSize,
        livesCount: 1,
        snakesBoardSize: boardSize,
      };
    }

    case 'brew': {
      const twistLabel =
        lv <= 2
          ? 'Calm Apothecary Shelf'
          : lv <= 5
            ? 'Floating Enchanted Trays'
            : lv <= 8
              ? 'Starlight Stability Restore'
              : lv <= 11
                ? 'Phoenix Cauldron Fever'
                : 'Grand Alchemist Surge';
      return {
        level: lv,
        title,
        twistLabel,
        description:
          lv <= 2
            ? 'Pour 10 matching potion vials into the simmering cauldron.'
            : lv <= 5
              ? 'Enchanted trays bob and sway faster across the shelf.'
              : lv <= 8
                ? '3 correct pours in a row restore +1 cauldron stability!'
                : 'Figure-8 swaying trays and roaring Phoenix embers demand fast focus.',
        goalCount: QUESTIONS_PER_LEVEL,
        livesCount: 3,
      };
    }

    case 'slice': {
      const twistLabel =
        lv <= 2
          ? 'Steady Orbit · Steel Blade'
          : lv <= 5
            ? 'Crossing Figure-8 · Flame Trail'
            : lv <= 8
              ? 'Spiked Bomb Hazard · Frost Trail'
              : lv <= 11
                ? 'Twin Bombs · Astral Trail'
                : 'Hyper Dojo Blitz · Twin Bombs';
      return {
        level: lv,
        title,
        twistLabel,
        description:
          lv <= 2
            ? 'Slice 10 rotating fruits cleanly with your steel dojo blade.'
            : lv <= 5
              ? 'Fruits weave faster along crossing arcs with a blazing Flame Trail.'
              : lv <= 8
                ? 'Dodge the drifting spiked Bomb Fruit while slicing with a Frost Blade!'
                : 'Avoid TWIN drifting spiked bombs while fruits orbit at high speed!',
        goalCount: QUESTIONS_PER_LEVEL,
        livesCount: 3,
      };
    }

    case 'dash': {
      const twistLabel =
        lv <= 2
          ? 'Steady Viaduct Rails'
          : lv <= 5
            ? 'Turbo Curves & Gem Rings'
            : lv <= 8
              ? 'Boulder Track Hazards'
              : lv <= 11
                ? 'Hyper-Rail Overdrive'
                : 'Mach Storm Gauntlet';
      return {
        level: lv,
        title,
        twistLabel,
        description:
          lv <= 2
            ? 'Steer your relic minecart into 10 glowing track gates (A–D) cleanly.'
            : lv <= 5
              ? 'Rails accelerate through canyon curves while streaks ignite golden turbo rings.'
              : lv <= 8
                ? 'Dodge tumbling canyon boulders while blasting through 10 track gates!'
                : 'Blistering viaduct rail speeds with twin boulder runs and high-tier questions.',
        goalCount: QUESTIONS_PER_LEVEL,
        livesCount: 3,
      };
    }

    case 'siege': {
      const twistLabel =
        lv <= 2
          ? 'Scouts at the Outer Road'
          : lv <= 5
            ? 'Iron Golems & Twin Shots'
            : lv <= 8
              ? 'Wyvern Raiders & Chain Arcs'
              : lv <= 11
                ? 'Obsidian Juggernaut Siege'
                : 'Endless Citadel Storm';
      return {
        level: lv,
        title,
        twistLabel,
        description:
          lv <= 2
            ? 'Command 4 arcane turrets (A–D) to blast 10 marching waves before they breach your gate.'
            : lv <= 5
              ? 'Armored golems march faster; streaks upgrade your turrets to Twin-Shot Bastions.'
              : lv <= 8
                ? 'Sky wyverns join the siege while streaks trigger chain lightning arcs!'
                : 'Heavy obsidian juggernauts storm the citadel road at peak speed!',
        goalCount: QUESTIONS_PER_LEVEL,
        livesCount: 3,
      };
    }
  }
}

export interface DailyTrialInfo {
  dateKey: string;
  mode: GameMode;
  modeTitle: string;
  mutatorName: string;
  mutatorDetail: string;
  scoreMultiplier: number;
}

const DAILY_ROTATION: Array<{
  mode: GameMode;
  modeTitle: string;
  mutatorName: string;
  mutatorDetail: string;
  scoreMultiplier: number;
}> = [
  {
    mode: 'slice',
    modeTitle: 'Fruit Cutter',
    mutatorName: 'Golden Edge',
    mutatorDetail: '+35% bonus points on every sliced fruit today',
    scoreMultiplier: 1.35,
  },
  {
    mode: 'boss',
    modeTitle: 'Boss Duel',
    mutatorName: 'Valor Surge',
    mutatorDetail: '+35% arena score & extra streak momentum today',
    scoreMultiplier: 1.35,
  },
  {
    mode: 'snakes',
    modeTitle: 'Serpent Ascent',
    mutatorName: 'Lucky Dice',
    mutatorDetail: '+35% climb points on every turn today',
    scoreMultiplier: 1.35,
  },
  {
    mode: 'brew',
    modeTitle: 'Relic Brew',
    mutatorName: 'Starlight Potency',
    mutatorDetail: '+35% apothecary score per distilled elixir today',
    scoreMultiplier: 1.35,
  },
  {
    mode: 'range',
    modeTitle: 'Relic Range',
    mutatorName: 'Eagle Eye',
    mutatorDetail: '+35% bullseye points on every hit today',
    scoreMultiplier: 1.35,
  },
  {
    mode: 'vault',
    modeTitle: 'Relic Vault',
    mutatorName: 'Master Key',
    mutatorDetail: '+35% heist points for cracking brass tumblers today',
    scoreMultiplier: 1.35,
  },
  {
    mode: 'defuse',
    modeTitle: 'Relic Defuse',
    mutatorName: 'Steady Hands',
    mutatorDetail: '+35% score for every cleanly snipped wire today',
    scoreMultiplier: 1.35,
  },
  {
    mode: 'forge',
    modeTitle: 'Relic Forge',
    mutatorName: 'Solar Anvil',
    mutatorDetail: '+35% score per tempered rune today',
    scoreMultiplier: 1.35,
  },
  {
    mode: 'dash',
    modeTitle: 'Relic Dash',
    mutatorName: 'Turbo Rails',
    mutatorDetail: '+35% rail points on every cleared gate today',
    scoreMultiplier: 1.35,
  },
  {
    mode: 'siege',
    modeTitle: 'Citadel Siege',
    mutatorName: 'Bastion Fury',
    mutatorDetail: '+35% defense points for every repelled wave today',
    scoreMultiplier: 1.35,
  },
];

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailyFeaturedTrial(dateKey = getTodayDateKey()): DailyTrialInfo {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const entry = DAILY_ROTATION[hash % DAILY_ROTATION.length];
  return {
    dateKey,
    ...entry,
  };
}

export function getBossForLevel(level: number): number {
  if (level <= 2) return 0;
  if (level <= 4) return 1;
  if (level <= 6) return 2;
  if (level <= 8) return 3;
  if (level <= 10) return 4;
  return Math.floor((level - 1) / 2) % 5;
}
