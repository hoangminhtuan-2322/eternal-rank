import {useEffect,useId,useState} from 'react';
import {heroModels} from './hero-model.ts';
import {attackHands,solveLimb,strikeMotion} from './hero-kinematics.ts';
import {heroArtwork} from './scene-materials.ts';
import type {MotionClass,MotionWeapon} from './character-motion.ts';

const height=384,scale=106/height;
const widths={berserker:169,ranger:134,elementalist:166};
const degrees=180/Math.PI;

export function useStrikeAge(eventId:number|undefined,reduced:boolean){
 const [frame,setFrame]=useState<{id:number;age:number}>();
 useEffect(()=>{
  if(eventId===undefined||reduced)return;
  const start=performance.now();
  let token=0;
  const tick=(now:number)=>{
   const age=Math.min(430,now-start);
   setFrame({id:eventId,age});
   if(age<430)token=requestAnimationFrame(tick);
  };
  token=requestAnimationFrame(tick);
  return()=>cancelAnimationFrame(token);
 },[eventId,reduced]);
 return !reduced&&frame?.id===eventId?frame?.age??430:430;
}

export function PaintedHeroArms({kind,weapon,age,skill,guard,reduced,onError}:{kind:MotionClass;weapon:MotionWeapon;age:number;skill:boolean;guard:boolean;reduced:boolean;onError:()=>void}){
 const id=useId().replace(/:/g,'');
 const width=widths[kind];
 const limbs=heroModels[kind].arms;
 const offsets=attackHands(weapon,reduced?430:age,skill,!reduced&&guard);
 const source=heroArtwork[kind];
 const profile=limbs.map((limb,i)=>{
  const {start,joint,end}=limb;
  const delta=offsets[i];
  return solveLimb(start,joint,end,{x:end[0]+delta.x/scale,y:end[1]+delta.y/scale});
 });
 const url=(suffix:string)=>`url(#${id}-${suffix})`;
 return <g transform={`scale(${scale}) translate(${-width/2} ${-height})`}>
  <defs>
   <image id={id+'-art'} href={source} width={width} height={height} onError={onError}/>
   <mask id={id+'-core'} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
    <rect width={width} height={height} fill="white"/>
    {limbs.map((limb,i)=><polygon key={i} points={limb.outline.map(point=>point.join(',')).join(' ')} fill="black"/>)}
   </mask>
   {limbs.map(({outline,joint},i)=><g key={i}>
    <clipPath id={id+'-outline-'+i}><polygon points={outline.map(point=>point.join(',')).join(' ')}/></clipPath>
    <clipPath id={id+'-upper-'+i}><rect width={width} height={joint[1]+5}/></clipPath>
    <clipPath id={id+'-lower-'+i}><rect y={joint[1]-5} width={width} height={height-joint[1]+5}/></clipPath>
   </g>)}
  </defs>
  <use href={'#'+id+'-art'} mask={url('core')}/>
  {limbs.map(({start,joint},i)=>{
   const pose=profile[i];
   return <g key={i}>
    <g transform={`rotate(${pose.upperAngle*degrees} ${start.join(' ')})`} clipPath={url('upper-'+i)}>
     <use href={'#'+id+'-art'} clipPath={url('outline-'+i)}/>
    </g>
    <g transform={`translate(${pose.x} ${pose.y}) rotate(${pose.lowerAngle*degrees}) translate(${-joint[0]} ${-joint[1]})`} clipPath={url('lower-'+i)}>
     <use href={'#'+id+'-art'} clipPath={url('outline-'+i)}/>
    </g>
   </g>;
  })}
 </g>;
}

export function paintedGrip(kind:MotionClass,weapon:MotionWeapon,age:number,skill:boolean,guard:boolean,reduced:boolean) {
 const {start,joint,end}=heroModels[kind].arms[1];
 const effectiveAge=reduced?430:age;
 const [,delta]=attackHands(weapon,effectiveAge,skill,!reduced&&guard);
 const pose=solveLimb(start,joint,end,{x:end[0]+delta.x/scale,y:end[1]+delta.y/scale});
 const ranged=weapon==='bow'||weapon==='crossbow';
 const {draw,drive}=strikeMotion(effectiveAge,skill,ranged,weapon==='greatsword'||weapon==='staff');
 return {x:(pose.tipX-widths[kind]/2)*scale,y:(pose.tipY-height)*scale,rotation:draw*-26+drive*(ranged?6:63)};
}
