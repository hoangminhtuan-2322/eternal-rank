import {itemById} from '../../content/src/items.ts';
import {MAX_GOLD} from './progression.ts';
export const MARKET_TAX=5,ORDER_CAP=10,AUCTION_MS=86400000;
export function priceBounds(itemId:string,upgrade:number){const i=itemById(itemId);if(!i||i.kind==='material'||!Number.isInteger(upgrade)||upgrade<0||upgrade>10)return null;return {min:Math.max(20,Math.ceil(i.price/10)),max:Math.min(MAX_GOLD,i.price*100*(upgrade+1))};}
export function validPrice(itemId:string,upgrade:number,price:unknown):price is number{const b=priceBounds(itemId,upgrade);return !!b&&typeof price==='number'&&Number.isSafeInteger(price)&&price>=b.min&&price<=b.max;}
export function splitPrice(price:number){if(!Number.isSafeInteger(price)||price<20||price>MAX_GOLD)throw Error('Invalid price');const tax=Math.ceil(price*MARKET_TAX/100);return {price,tax,net:price-tax};}
export function nextBid(price:number,hasBid:boolean){return hasBid?price+Math.max(1,Math.ceil(price*.05)):price;}

export const MATERIAL_LOT_CAP=99;
export function materialPriceBounds(itemId:string,quantity:number){
 const i=itemById(itemId);if(!i||i.kind!=='material'||!Number.isSafeInteger(quantity)||quantity<1||quantity>MATERIAL_LOT_CAP)return null;
 return {min:Math.max(20,Math.floor(i.price*.4)*quantity),max:i.price*quantity};
}
export function validMaterialPrice(itemId:string,quantity:number,price:unknown):price is number{
 const b=materialPriceBounds(itemId,quantity);return !!b&&typeof price==='number'&&Number.isSafeInteger(price)&&price>=b.min&&price<=b.max;
}
