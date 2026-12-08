// Offline lab: same source-space mesh, premultiplied bilinear sampling.
export function createRaster(texture,w,h){
 if(texture.length!==w*h*4)throw Error('Invalid texture');
 const premul=new Float32Array(texture.length);
 for(let i=0;i<texture.length;i+=4){const a=texture[i+3]/255;premul[i]=texture[i]*a;premul[i+1]=texture[i+1]*a;premul[i+2]=texture[i+2]*a;premul[i+3]=texture[i+3];}
 return {w,h,premul,output:new Uint8ClampedArray(texture.length),covered:new Uint8Array(w*h)};
}
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
export function rasterize(r,vertices,posed,triangles){
 const {w,h,premul,output,covered}=r;
 if(vertices.length!==posed.length||posed.some(p=>!p.every(Number.isFinite)))return false;
 for(const t of triangles){const a=cross(...t.map(i=>vertices[i])),b=cross(...t.map(i=>posed[i]));if(!(a>0&&b/a>.02))return false;}
 output.fill(0);covered.fill(0);
 for(const [ia,ib,ic] of triangles){
  const a=posed[ia],b=posed[ib],c=posed[ic],s=vertices[ia],t=vertices[ib],u=vertices[ic];
  const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1],det=bx*cy-by*cx;
  const loX=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0])-.5)),hiX=Math.min(w-1,Math.floor(Math.max(a[0],b[0],c[0])-.5));
  const loY=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1])-.5)),hiY=Math.min(h-1,Math.floor(Math.max(a[1],b[1],c[1])-.5));
  const sx=t[0]-s[0],sy=t[1]-s[1],tx=u[0]-s[0],ty=u[1]-s[1];
  for(let y=loY;y<=hiY;y++){
   let d=y+.5-a[1],e=loX+.5-a[0],v=(e*cy-d*cx)/det,k=(bx*d-by*e)/det;
   for(let x=loX;x<=hiX;x++,v+=cy/det,k-=by/det){
    if(v< -1e-7||k< -1e-7||v+k>1+1e-7)continue;
    const p=y*w+x;if(covered[p])continue;covered[p]=1;
    const fx=s[0]+v*sx+k*tx-.5,fy=s[1]+v*sy+k*ty-.5,ix=Math.floor(fx),iy=Math.floor(fy),dx=fx-ix,dy=fy-iy;
    const i00=(iy*w+ix)*4,i10=i00+4,i01=i00+w*4,i11=i01+4;
    const a00=ix>=0&&ix<w&&iy>=0&&iy<h?(1-dx)*(1-dy):0,a10=ix+1>=0&&ix+1<w&&iy>=0&&iy<h?dx*(1-dy):0,a01=ix>=0&&ix<w&&iy+1>=0&&iy+1<h?(1-dx)*dy:0,a11=ix+1>=0&&ix+1<w&&iy+1>=0&&iy+1<h?dx*dy:0;
    const sample=j=>(a00?premul[i00+j]*a00:0)+(a10?premul[i10+j]*a10:0)+(a01?premul[i01+j]*a01:0)+(a11?premul[i11+j]*a11:0);
    const alpha=sample(3),o=p*4;output[o+3]=alpha;if(alpha>0.5){const f=255/alpha;output[o]=sample(0)*f;output[o+1]=sample(1)*f;output[o+2]=sample(2)*f;}
   }
  }
 }
 return true;
}
