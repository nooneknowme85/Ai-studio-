import { BossConfig, QuizPack } from '../types/game';
import arenaImg from '../assets/images/arena_sunlit_ruins_1797691854681.jpg';
import heroImg from '../assets/images/hero_arcane_knight_1797691858111.jpg';
import cinderWyrmImg from '../assets/images/boss_cinder_wyrm_1797691857857.jpg';
import ironColossusImg from '../assets/images/boss_iron_colossus_1797691857709.jpg';
import astralOracleImg from '../assets/images/boss_astral_oracle_1797691859708.jpg';
import vaultChamberImg from '../assets/images/vault_relic_chamber_1797695427172.jpg';
import defuseWorkbenchImg from '../assets/images/defuse_arcane_workbench_1797696836756.jpg';
import forgeSanctuaryImg from '../assets/images/forge_arcane_sanctuary_1797698724834.jpg';
import snakesTempleImg from '../assets/images/snakes_temple_courtyard_1797701939570.jpg';
import brewApothecaryImg from '../assets/images/brew_apothecary_lab_1797751840475.jpg';
import sliceFruitDojoImg from '../assets/images/slice_fruit_dojo_1797752250603.jpg';
import dashRelicRailsImg from '../assets/images/dash_relic_rails_1797757854332.jpg';
import siegeCitadelWallImg from '../assets/images/siege_citadel_wall_1797757853247.jpg';

export const GAME_ART = {
  arena: arenaImg,
  hero: heroImg,
  cinderWyrm: cinderWyrmImg,
  ironColossus: ironColossusImg,
  astralOracle: astralOracleImg,
  vaultChamber: vaultChamberImg,
  defuseWorkbench: defuseWorkbenchImg,
  forgeSanctuary: forgeSanctuaryImg,
  snakesTemple: snakesTempleImg,
  brewApothecary: brewApothecaryImg,
  sliceFruitDojo: sliceFruitDojoImg,
  dashRelicRails: dashRelicRailsImg,
  siegeCitadelWall: siegeCitadelWallImg,
};

export const HERO_MAX_HP = 100;

export const BOSSES: BossConfig[] = [
  {
    id: 'cinder-wyrm',
    name: 'Ignathar',
    title: 'The Cinder Wyrm',
    imageUrl: GAME_ART.cinderWyrm,
    maxHp: 210,
    attackMin: 11,
    attackMax: 16,
    accentHex: '#d96b27',
    attackName: 'Ember Sweep',
    introLine: 'Ash coils along the viaduct stones.',
    element: 'fire',
    unlockLevel: 1,
  },
  {
    id: 'iron-colossus',
    name: 'Vaelor',
    title: 'The Mossbound Colossus',
    imageUrl: GAME_ART.ironColossus,
    maxHp: 245,
    attackMin: 14,
    attackMax: 20,
    accentHex: '#67a65c',
    attackName: 'Runic Slam',
    introLine: 'Ancient bronze plates grind awake.',
    element: 'earth',
    unlockLevel: 3,
  },
  {
    id: 'astral-oracle',
    name: 'Seraphis',
    title: 'The Astral Oracle',
    imageUrl: GAME_ART.astralOracle,
    maxHp: 280,
    attackMin: 17,
    attackMax: 24,
    accentHex: '#4f88d6',
    attackName: 'Starlight Lance',
    introLine: 'Brass astrolabes lock into alignment.',
    element: 'astral',
    unlockLevel: 5,
  },
  {
    id: 'storm-warlord',
    name: 'Malakor',
    title: 'The Storm Warlord',
    imageUrl: GAME_ART.ironColossus,
    maxHp: 315,
    attackMin: 20,
    attackMax: 27,
    accentHex: '#38bdf8',
    attackName: 'Tempest Cleaver',
    introLine: 'Thunderheads gather above the broken arch.',
    element: 'storm',
    unlockLevel: 7,
  },
  {
    id: 'obsidian-emperor',
    name: 'Valkorion',
    title: 'The Obsidian Emperor',
    imageUrl: GAME_ART.astralOracle,
    maxHp: 350,
    attackMin: 22,
    attackMax: 30,
    accentHex: '#a855f7',
    attackName: 'Obsidian Verdict',
    introLine: 'The final crown of the hundred trials ignites.',
    element: 'obsidian',
    unlockLevel: 9,
  },
];

// Demo packs removed — app loads the user's real site JSON chapters directly.
export const BUILTIN_PACKS: QuizPack[] = [];
