import type {EnemyId} from '../../game-core/src/combat.ts';
type Boss={id:string;vi:string;en:string;dungeonVi:string;dungeonEn:string;level:number;previous:string|null;enemy:EnemyId;hp:number;power:number;armor:number;resist:number;speed:number;radius:number;windup:number;interval:number;pattern:'circle'|'ring'|'cross';exp:number;gold:number;ore:number;crystal:number;color:number};
export const bosses=[
 {id:'moss_king',vi:'Vua Rêu',en:'Moss King',dungeonVi:'Hang Rêu Cổ',dungeonEn:'Moss Cavern',level:3,previous:null,enemy:'training_slime',hp:180,power:16,armor:5,resist:3,speed:65,radius:68,windup:1900,interval:4400,pattern:'circle',exp:180,gold:100,ore:3,crystal:1,color:0x76bb82},
 {id:'moonfang',vi:'Nanh Nguyệt',en:'Moonfang',dungeonVi:'Rừng Trăng Bạc',dungeonEn:'Silvermoon Woods',level:8,previous:'moss_king',enemy:'training_wolf',hp:300,power:23,armor:8,resist:6,speed:100,radius:82,windup:1800,interval:4100,pattern:'cross',exp:350,gold:210,ore:5,crystal:1,color:0xa6b9de},
 {id:'obsidian_guardian',vi:'Hộ Vệ Hắc Diệu',en:'Obsidian Guardian',dungeonVi:'Thành Đá Đen',dungeonEn:'Obsidian Keep',level:15,previous:'moonfang',enemy:'training_sentinel',hp:480,power:32,armor:14,resist:12,speed:60,radius:110,windup:2000,interval:3900,pattern:'ring',exp:700,gold:420,ore:7,crystal:2,color:0x8d7eb8},
 {id:'storm_wyrm',vi:'Lôi Long',en:'Storm Wyrm',dungeonVi:'Vực Lôi Vân',dungeonEn:'Thunder Abyss',level:25,previous:'obsidian_guardian',enemy:'training_sentinel',hp:740,power:43,armor:17,resist:18,speed:82,radius:95,windup:1700,interval:3700,pattern:'cross',exp:1400,gold:850,ore:9,crystal:3,color:0x70c8ef},
 {id:'void_emperor',vi:'Hư Không Đế',en:'Void Emperor',dungeonVi:'Điện Hư Không',dungeonEn:'Void Palace',level:40,previous:'storm_wyrm',enemy:'training_sentinel',hp:1100,power:58,armor:23,resist:24,speed:90,radius:125,windup:1800,interval:3500,pattern:'ring',exp:2800,gold:1700,ore:12,crystal:4,color:0xe09bdf}
] as const satisfies readonly Boss[];
export type BossId=typeof bosses[number]['id'];
export const bossById=(id:unknown)=>bosses.find(b=>b.id===id);
export type BossPattern=Boss['pattern'];
export const phaseFor=(hp:number,max:number)=>hp*3<=max?3:hp*3<=max*2?2:1;
export function dangerContains(pattern:BossPattern,x:number,y:number,cx:number,cy:number,r:number){
 const dx=Math.abs(x-cx),dy=Math.abs(y-cy),d=Math.hypot(dx,dy);
 return pattern==='circle'?d<=r:pattern==='ring'?d>=r*.48&&d<=r:Math.min(dx,dy)<=r*.23&&Math.max(dx,dy)<=r*1.7;
}
