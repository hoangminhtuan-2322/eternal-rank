// Planning catalog only. No live balance, inventory or purchase endpoints yet.
export const weapons = [
 {id:'sword', vi:'Kiếm dài', en:'Longsword', range:'melee', damage:'physical'},
 {id:'greatsword', vi:'Đại kiếm', en:'Greatsword', range:'melee', damage:'physical'},
 {id:'dagger', vi:'Dao găm', en:'Dagger', range:'melee', damage:'physical'},
 {id:'spear', vi:'Giáo', en:'Spear', range:'mid', damage:'physical'},
 {id:'bow', vi:'Cung', en:'Bow', range:'ranged', damage:'physical'},
 {id:'crossbow', vi:'Nỏ', en:'Crossbow', range:'ranged', damage:'physical'},
 {id:'staff', vi:'Trượng phép', en:'Staff', range:'ranged', damage:'magical'},
 {id:'spellblade', vi:'Ma kiếm', en:'Spellblade', range:'melee', damage:'hybrid'},
] as const;
