import Phaser from 'phaser';

type Stop = readonly [number, string];
const glowStops: readonly Stop[] = [
 [0,'rgba(220,239,255,.92)'],[.24,'rgba(176,212,255,.64)'],
 [.58,'rgba(126,177,248,.22)'],[1,'rgba(126,177,248,0)'],
];
const warmStops: readonly Stop[] = [
 [0,'rgba(255,225,167,.73)'],[.24,'rgba(254,203,123,.52)'],
 [.63,'rgba(229,145,75,.13)'],[1,'rgba(229,145,75,0)'],
];
const vignetteStops: readonly Stop[] = [
 [0,'rgba(6,9,27,0)'],[.46,'rgba(6,9,27,0)'],[.76,'rgba(6,9,27,.13)'],
 [1,'rgba(6,9,27,.55)'],
];

function createGradient(scene: Phaser.Scene,key:string,stops:readonly Stop[],vignette=false){
 if(scene.textures.exists(key))return key;
 const size=192;
 const texture=scene.textures.createCanvas(key,size,size);
 if(!texture)return undefined;
 const ctx=texture.context,center=size/2,radius=vignette?size*.67:center;
 const gradient=ctx.createRadialGradient(center,center,0,center,center,radius);
 for(const [offset,color] of stops)gradient.addColorStop(offset,color);
 ctx.fillStyle=gradient;
 ctx.fillRect(0,0,size,size);
 texture.refresh();
 return key;
}

export function sceneLight(scene:Phaser.Scene,kind:'cool'|'warm'){
 const key=createGradient(scene,'cinematic-light-'+kind,kind==='warm'?warmStops:glowStops);
 return key?scene.add.image(0,0,key).setBlendMode(Phaser.BlendModes.ADD):undefined;
}

export function sceneGrade(scene:Phaser.Scene,width:number,height:number,depth:number){
 const key=createGradient(scene,'cinematic-vignette',vignetteStops,true);
 if(key)scene.add.image(0,0,key).setOrigin(0).setScrollFactor(0)
  .setDisplaySize(width,height).setDepth(depth+2);
 const warm=sceneLight(scene,'warm'),cool=sceneLight(scene,'cool');
 warm?.setScrollFactor(0).setPosition(width*.16,height*.06)
  .setDisplaySize(width*1.25,height*1.4).setDepth(depth).setAlpha(.19);
 cool?.setScrollFactor(0).setPosition(width*.89,height*.58)
  .setDisplaySize(width*.82,height*1.42).setDepth(depth+1).setAlpha(.18);
 return {warm,cool};
}
