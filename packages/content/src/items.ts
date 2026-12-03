import {weapons} from './weapons.ts';
export const rarities=[
 {vi:'Thường',en:'Common',color:'#aeb7bf'},{vi:'Tinh xảo',en:'Uncommon',color:'#68c98b'},
 {vi:'Hiếm',en:'Rare',color:'#6ca8eb'},{vi:'Sử thi',en:'Epic',color:'#b18ae8'},
 {vi:'Huyền thoại',en:'Legendary',color:'#efb55c'},{vi:'Thần thoại',en:'Mythic',color:'#ec8399'},
 {vi:'Cổ đại',en:'Ancient',color:'#d28a48'},{vi:'Thần thánh',en:'Divine',color:'#f4e5a3'},
 {vi:'Thiên giới',en:'Celestial',color:'#7799ee'},{vi:'Vĩnh hằng',en:'Eternal',color:'#81e3e0'}
] as const;
export const shops=[
 {id:'blade',vi:'Tiệm binh khí',en:'Bladesmith'},{id:'ranged',vi:'Tiệm tầm xa',en:'Marksman'},
 {id:'arcane',vi:'Tiệm pháp thuật',en:'Arcane merchant'},{id:'armor',vi:'Tiệm giáp',en:'Armorer'},
 {id:'materials',vi:'Tiệm nguyên liệu',en:'Materials merchant'},{id:'relic',vi:'Tiệm cổ vật',en:'Relic merchant'}
] as const;
export type ShopId=typeof shops[number]['id'];
export type Slot='weapon'|'armor'|'relic';
export type Item={id:string;vi:string;en:string;rarity:number;shop:ShopId;price:number;kind:Slot|'material';weapon?:typeof weapons[number]['id'];attack:number;hp:number;mana:number;armor:number;resist:number;skill:number};
const price=[100,400,1500,6000,24000,96000,192000,384000,768000,1536000];
// Existing IDs, names, prices and stats remain stable; new armor IDs avoid reusing armor_6/7.
const armorTiers=[{id:'0',r:0,stat:0},{id:'1',r:1,stat:1},{id:'2',r:2,stat:2},{id:'3',r:3,stat:3},{id:'4',r:4,stat:4},{id:'5',r:5,stat:5},{id:'ancient',r:6,stat:5.5},{id:'6',r:7,stat:6},{id:'celestial',r:8,stat:6.5},{id:'7',r:9,stat:7}] as const;
const stats=(n:number)=>({attack:0,hp:0,mana:0,armor:0,resist:0,skill:0,...(n?{}:{})});
const blade:Item[]=weapons.flatMap(w=>Array.from({length:rarities.length},(_,r):Item=>({id:w.id+'_'+r,vi:w.vi+' · '+rarities[r].vi,en:w.en+' · '+rarities[r].en,rarity:r,shop:w.id==='staff'||w.id==='spellblade'?'arcane':w.id==='bow'||w.id==='crossbow'?'ranged':'blade',price:price[r],kind:'weapon',weapon:w.id,...stats(r),attack:3+r*4,skill:r})));
export const items:readonly Item[]=[...blade,...armorTiers.map(({id,r,stat}):Item=>({id:'armor_'+id,vi:'Giáp '+rarities[r].vi,en:rarities[r].en+' armor',rarity:r,shop:'armor',price:price[r],kind:'armor',...stats(r),hp:12+16*stat,armor:2+2*stat,resist:1+Math.floor(stat)})),
 {id:'relic_origin',vi:'Cổ vật Khởi Nguyên',en:'Origin relic',rarity:2,shop:'relic',price:1800,kind:'relic',...stats(0),mana:10,skill:4},
 {id:'relic_eternal',vi:'Cổ vật Vĩnh Hằng',en:'Eternal relic',rarity:9,shop:'relic',price:1800000,kind:'relic',...stats(0),mana:50,skill:20,hp:40},
 {id:'ore',vi:'Quặng tinh luyện',en:'Refined ore',rarity:0,shop:'materials',price:20,kind:'material',...stats(0)},
 {id:'crystal',vi:'Tinh thể cường hóa',en:'Enhancement crystal',rarity:2,shop:'materials',price:100,kind:'material',...stats(0)}];
const lookup=new Map(items.map(i=>[i.id,i]));
export const itemById=(id:unknown)=>typeof id==='string'?lookup.get(id):undefined;
