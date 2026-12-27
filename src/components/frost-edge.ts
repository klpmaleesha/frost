import {clamp} from './frost-physics';
import type {FrostLighting} from './frost-material';

export interface EdgeShape{width:number;height:number;radius:number;insets:[number,number,number,number];corners:[number,number,number,number]}
export interface EdgeSettings{width:number;height:number;radius:number;rim:number;diffusion:number;roughness:number;intensity:number;shade:number;lighting:FrostLighting;quality:string}
export interface EdgeContact{x:number;y:number;light:number;pressure:number;flex?:[number,number,number];waves?:[number,number,number,number]}
const smooth=(v:number)=>{const t=clamp(v,0,1);return t*t*(3-2*t)};

/** Same asymmetric silhouette used by the CSS material shell. Order: top/right/bottom/left. */
export function edgeShape(width:number,height:number,radius:number,flex:[number,number,number]=[0,0,0],waves:[number,number,number,number]=[0,0,0,0]):EdgeShape{
 const[x,y,twist]=flex,[top,right,bottom,left]=waves;
 const a=twist+y*.6+top-left,b=-twist+x*.6+right-bottom;
 return{width,height,radius,insets:[Math.max(0,.6-y*.5-twist*.35+top),Math.max(0,.6-x*.5-twist*.25+right),Math.max(0,.6-y*.5+twist*.35+bottom),Math.max(0,.6-x*.5+twist*.25+left)],corners:[radius+a,radius+b,radius-a,radius-b]};
}

/** Analytic rounded-rectangle distance and orientation; corner quadrants connect continuously. */
export function edgeSample(x:number,y:number,shape:EdgeShape,rim:number){
 const[t,r,b,l]=shape.insets,w=Math.max(1,shape.width-l-r),h=Math.max(1,shape.height-t-b),px=x-l-w/2,py=y-t-h/2;
 const corner=py<0?(px<0?0:1):(px<0?3:2),radius=clamp(shape.corners[corner],0,Math.min(w,h)/2);
 const qx=Math.abs(px)-w/2+radius,qy=Math.abs(py)-h/2+radius,ox=Math.max(0,qx),oy=Math.max(0,qy),length=Math.hypot(ox,oy);
 const distance=length+Math.min(Math.max(qx,qy),0)-radius,depth=-distance;
 const gx=length>.00001?ox/length:qx>qy?1:0,gy=length>.00001?oy/length:qy>=qx?1:0;
 const progress=clamp(depth/Math.max(.5,rim),0,1),slope=(1-progress)/Math.sqrt(.04+progress*(2-progress))*.38;
 const nx=gx*Math.sign(px)*slope,ny=gy*Math.sign(py)*slope,normal=Math.hypot(nx,ny,1);
 // Scatter the reflection through the rim, with its peak inside the glass.
 const weight=smooth(progress/.36)*(1-smooth(progress));
 return{distance,depth,nx:nx/normal,ny:ny/normal,nz:1/normal,weight};
}

/** Reflections over the browser's real backdrop diffusion. Does not sample or refract arbitrary DOM. */
export class FrostEdgeLayer{
 readonly canvas:HTMLCanvasElement;
 private context:CanvasRenderingContext2D|null=null;private settings:EdgeSettings|null=null;
 private gpuKey='';private backend='cpu';private geometry='';private paintKey='';private pixels:ImageData|null=null;private points=new Float32Array(0);private count=0;private scale=1;
 constructor(private el:HTMLElement,private gpu?: (canvas:HTMLCanvasElement,settings:EdgeSettings,contact:EdgeContact,shape:EdgeShape)=>boolean){
  this.canvas=document.createElement('canvas');this.canvas.className='frost-edge-canvas';this.canvas.setAttribute('aria-hidden','true');
  try{this.context=this.canvas.getContext('2d')}catch{/* The baseline material remains usable. */}
  const face=el.querySelector(':scope > .frost-material-face');if(face)face.after(this.canvas);else el.prepend(this.canvas);
 }
 configure(settings:EdgeSettings,paint=true){
  const previous=JSON.stringify(this.settings);this.settings=settings;
  if(JSON.stringify(settings)===previous)return;this.geometry='';this.paintKey='';this.gpuKey='';
  this.canvas.style.filter=`blur(${.38+settings.roughness*.75+settings.diffusion*.55}px)`;
  if(paint)this.render({x:.5,y:.3,light:0,pressure:0});
 }
 render(contact:EdgeContact){
  const c=this.settings,ctx=this.context;if(!c||!ctx||c.width<2||c.height<2||c.quality==='solid'||this.el.dataset.frostRenderer==='webgl')return;
  if(c.intensity<=0){if(this.backend!=='none')ctx.clearRect(0,0,this.canvas.width,this.canvas.height);this.backend='none';return}
  const shape=edgeShape(c.width,c.height,c.radius,contact.flex,contact.waves);
  const depth=Math.abs(edgeSample(contact.x*c.width,contact.y*c.height,shape,c.rim).distance);const feedback=depth>64||contact.light<.001?{...contact,x:.5,y:.3,light:0,pressure:0}:contact;const gpuKey=[c.width,c.height,...shape.insets,...shape.corners,feedback.x,feedback.y,feedback.light,feedback.pressure].map(v=>v.toFixed(3)).join('|');if(this.backend==='shared-gpu'&&gpuKey===this.gpuKey)return;if(this.gpu?.(this.canvas,c,feedback,shape)){this.gpuKey=gpuKey;this.backend='shared-gpu';return}this.backend='cpu';
  const scale=Math.min(c.quality==='economy'?.75:1,600/Math.max(c.width,c.height),Math.sqrt(40000/(c.width*c.height)));
  const width=Math.max(1,Math.ceil(c.width*scale)),height=Math.max(1,Math.ceil(c.height*scale));
  const geometry=[width,height,c.rim,...shape.insets,...shape.corners].map(v=>v.toFixed(2)).join('|');
  if(geometry!==this.geometry){
   this.geometry=geometry;this.paintKey='';this.scale=scale;
   if(this.canvas.width!==width)this.canvas.width=width;if(this.canvas.height!==height)this.canvas.height=height;
   this.pixels=ctx.createImageData(width,height);
   const capacity=Math.ceil(2*(width+height)*(c.rim*scale+4))*8;if(this.points.length<capacity)this.points=new Float32Array(capacity);
   this.count=0;const exclusion=Math.min(Math.max(...shape.corners),Math.min(c.width,c.height)/2)+c.rim+4;
   for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const px=(x+.5)/scale,py=(y+.5)/scale;
    if(Math.min(px,c.width-px,py,c.height-py)>exclusion)continue;
    const sample=edgeSample(px,py,shape,c.rim);if(sample.depth<=0||sample.depth>=c.rim||this.count+8>this.points.length)continue;
    this.points.set([(y*width+x)*4,px,py,sample.nx,sample.ny,sample.nz,sample.weight,sample.depth],this.count);this.count+=8;
   }
  }
  const key=[contact.x,contact.y,contact.light,contact.pressure].map(v=>v.toFixed(3)).join('|');if(key===this.paintKey)return;this.paintKey=key;
  const pixels=this.pixels!;pixels.data.fill(0);
  const[Lx,Ly,Lz]=c.lighting.direction,pointX=contact.x*c.width,pointY=contact.y*c.height;
  const radius=clamp(Math.sqrt(c.width*c.height)*.09,14,38),proximity=Math.exp(-Math.pow(Math.abs(edgeSample(pointX,pointY,shape,c.rim).distance)/20,2));
  const rgb=[1,3,5].map(i=>parseInt(c.lighting.color.slice(i,i+2),16));
  for(let n=0;n<this.count;n+=8){
   const index=this.points[n],px=this.points[n+1],py=this.points[n+2],nx=this.points[n+3],ny=this.points[n+4],nz=this.points[n+5],weight=this.points[n+6];
   const facing=Math.max(0,nx*Lx+ny*Ly+nz*Lz),dx=px-pointX,dy=py-pointY,pool=Math.exp(-(dx*dx+dy*dy)/(2*radius*radius))*contact.light*proximity;
   const pointLength=Math.hypot(dx,dy,32),pointFacing=Math.max(0,(-nx*dx-ny*dy+nz*32)/pointLength);
   const reflection=smooth((facing-.34)/.66)*.074*c.intensity*c.lighting.intensity;
   const shade=(1-smooth(facing/.62))*.022*clamp(c.shade/.08,0,2);
   const light=(reflection-shade+pool*Math.pow(pointFacing,3)*.062*c.intensity-contact.pressure*pool*.022)*weight;
   const alpha=.12*Math.tanh(Math.abs(light)/.12),positive=light>=0;
   pixels.data[index]=positive?rgb[0]:0;pixels.data[index+1]=positive?rgb[1]:0;pixels.data[index+2]=positive?rgb[2]:0;pixels.data[index+3]=Math.round(alpha*255);
  }
  ctx.putImageData(pixels,0,0);
 }
 inspect(){return{renderer:'curved frosted edge',backend:this.backend,pixels:[this.canvas.width,this.canvas.height],samples:this.backend==='cpu'?this.count/8:null,scale:this.scale,rim:this.settings?.rim,radius:this.settings?.radius,lighting:this.settings?.lighting}}
 destroy(){this.canvas.remove();this.pixels=null;this.points=new Float32Array(0)}
}
