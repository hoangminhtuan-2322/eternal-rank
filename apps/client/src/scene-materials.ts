import type Phaser from 'phaser';
import type {BossId} from '../../../packages/content/src/bosses.ts';
import type {EnemyId,WeaponId} from '../../../packages/game-core/src/combat.ts';
import type {HeroClass} from '../../../packages/game-core/src/exploration.ts';

import berserker from './art/berserker.webp';
import ranger from './art/ranger.webp';
import elementalist from './art/elementalist.webp';
import slime from './art/training-slime.webp';
import wolf from './art/training-wolf.webp';
import sentinel from './art/training-sentinel.webp';
import stoneGround from './art/stone-ground.webp';
import stormWyrm from './art/storm-wyrm.webp';
import voidEmperor from './art/void-emperor.webp';
import obsidianGuardian from './art/obsidian-guardian.webp';
import sword from './art/weapon-sword.webp';
import greatsword from './art/weapon-greatsword.webp';
import dagger from './art/weapon-dagger.webp';
import spear from './art/weapon-spear.webp?no-inline';
import bow from './art/weapon-bow.webp';
import crossbow from './art/weapon-crossbow.webp';
import staff from './art/weapon-staff.webp';
import spellblade from './art/weapon-spellblade.webp';
import cypress from './art/prop-tree.webp';
import pillar from './art/prop-pillar.webp';
import crystal from './art/prop-crystal.webp';
import shrine from './art/prop-shrine.webp';

export const heroArtwork: Readonly<Record<HeroClass, string>> = {berserker, ranger, elementalist};
export const opponentArtwork: Readonly<Record<EnemyId, string>> = {
 training_slime: slime,
 training_wolf: wolf,
 training_sentinel: sentinel,
};

const bossArtwork: Readonly<Partial<Record<BossId, string>>> = {
 storm_wyrm: stormWyrm,
 void_emperor: voidEmperor,
 obsidian_guardian: obsidianGuardian,
};

export const bossTextureKey = (boss: BossId) => 'painted-boss-' + boss;
export const weaponArtwork: Readonly<Record<WeaponId, string>> = {
 sword, greatsword, dagger, spear, bow, crossbow, staff, spellblade,
};

export const weaponDisplay: Readonly<Record<WeaponId, {height:number;grip:number;turn:number}>> = {
 sword:{height:60,grip:.87,turn:Math.PI/2},
 greatsword:{height:78,grip:.87,turn:Math.PI/2},
 dagger:{height:37,grip:.82,turn:Math.PI/2},
 spear:{height:100,grip:.65,turn:Math.PI/2},
 bow:{height:71,grip:.50,turn:0},
 crossbow:{height:38,grip:.70,turn:Math.PI/2},
 staff:{height:86,grip:.65,turn:Math.PI/2},
 spellblade:{height:62,grip:.87,turn:Math.PI/2},
};
const props = {tree:cypress,pillar,crystal,shrine} as const;
export const propTextureKey = (kind: keyof typeof props) => 'painted-prop-' + kind;
export const weaponTextureKey = (weapon: WeaponId) => 'painted-weapon-' + weapon;
export const classWeapon: Readonly<Record<HeroClass,WeaponId>> = {berserker:'greatsword',ranger:'bow',elementalist:'staff'};

export const heroGrip: Readonly<Record<HeroClass,{x:number;y:number}>> = {
 berserker:{x:21,y:-47}, ranger:{x:16,y:-46}, elementalist:{x:20,y:-47},
};

export const groundTextureKey = 'painted-stone-ground';
export const heroTextureKey = (hero: HeroClass) => 'painted-hero-' + hero;
export const opponentTextureKey = (opponent: EnemyId) => 'painted-foe-' + opponent;

export function preloadSceneArtwork(scene: Phaser.Scene, hero: HeroClass, arena?: {weapon:WeaponId;boss?:BossId}) {
 scene.load.image(groundTextureKey, stoneGround);
 scene.load.image(heroTextureKey(hero), heroArtwork[hero]);
 const weapon=arena?.weapon??classWeapon[hero];
 scene.load.image(weaponTextureKey(weapon),weaponArtwork[weapon]);
 if (!arena) {
  for (const kind of Object.keys(props) as (keyof typeof props)[]) {
   scene.load.image(propTextureKey(kind),props[kind]);
  }
  return;
 }
 const boss=arena.boss;
 const bossImage=boss?bossArtwork[boss]:undefined;
 if (boss&&bossImage) scene.load.image(bossTextureKey(boss),bossImage);
 for (const opponent of Object.keys(opponentArtwork) as EnemyId[]) {
  scene.load.image(opponentTextureKey(opponent), opponentArtwork[opponent]);
 }
}
