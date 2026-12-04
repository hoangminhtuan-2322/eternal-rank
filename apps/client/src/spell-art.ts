import type Phaser from 'phaser';
import type {WeaponId} from '../../../packages/game-core/src/combat.ts';
import silver from './art/fx-silver.webp?no-inline';
import gold from './art/fx-gold.webp?no-inline';
import streak from './art/fx-streak.webp?no-inline';
import burst from './art/fx-burst.webp?no-inline';
import sigil from './art/fx-sigil.webp?no-inline';
import spark from './art/fx-spark.webp?no-inline';

export const effectArtwork = {silver,gold,streak,burst,sigil,spark} as const;
type EffectName=keyof typeof effectArtwork;
type Technique={art:EffectName;width:number;height:number;distance:number;roll:number;echo?:boolean};
export const techniques:Record<WeaponId,Technique>={
 sword:{art:'silver',width:118,height:88,distance:48,roll:-.35},
 greatsword:{art:'gold',width:166,height:111,distance:63,roll:.25},
 dagger:{art:'silver',width:77,height:43,distance:38,roll:.62,echo:true},
 spear:{art:'streak',width:157,height:46,distance:77,roll:0},
 bow:{art:'streak',width:132,height:26,distance:77,roll:-.12},
 crossbow:{art:'streak',width:102,height:40,distance:61,roll:.04,echo:true},
 staff:{art:'burst',width:98,height:98,distance:42,roll:0},
 spellblade:{art:'sigil',width:138,height:138,distance:29,roll:.16},
};

export const techniqueTexture=(art:EffectName)=>'technique-'+art;

export function preloadTechniqueArtwork(scene:Phaser.Scene,weapon:WeaponId){
 const names=new Set<EffectName>([techniques[weapon].art,'spark','sigil']);
 for(const name of names)scene.load.image(techniqueTexture(name),effectArtwork[name]);
}
