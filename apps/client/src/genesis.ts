import Phaser from 'phaser';
class GenesisScene extends Phaser.Scene {
  constructor(private readonly onReady: () => void) { super('Genesis'); }
  create() {
    const g = this.add.graphics();
    g.fillGradientStyle(0x111a35,0x24244e,0x4c5e86,0x344b70,1).fillRect(0,0,800,360);
    g.fillStyle(0xffe2b1,1).fillCircle(603,93,43);
    g.fillStyle(0x686d9f,1).fillTriangle(0,282,180,72,345,282).fillTriangle(255,282,480,92,699,282);
    g.fillStyle(0x394a70,1).fillTriangle(0,330,140,180,340,330).fillTriangle(400,330,660,140,800,330);
    g.fillStyle(0x1c334a,1).fillRect(0,305,800,55);
    g.fillStyle(0x243e53,1).fillEllipse(400,318,700,80);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for(let i=0;i<16;i++) {
      const x=(i*137+31)%800, y=(i*67+22)%280;
      const star=this.add.circle(x,y, i%3===0?2:1,0xfbe1bb,.7);
      if(!reduced) this.tweens.add({targets:star,y:y-12,alpha:.2,duration:1800+i*110,yoyo:true,repeat:-1});
    }
    this.game.events.once(Phaser.Core.Events.POST_RENDER, this.onReady);
  }
}

export function mountGenesis(parent: HTMLDivElement, onReady:()=>void) {
 return new Phaser.Game({type:Phaser.AUTO,parent,width:800,height:360,backgroundColor:'#11182b',scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:[new GenesisScene(onReady)]});
}
