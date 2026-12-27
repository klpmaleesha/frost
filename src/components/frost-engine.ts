import {FrostEdgeLayer} from './frost-edge';
import {LiquidField,LiquidLayer} from './frost-fluid';
import { clamp, MotionPredictor, resist, springStep, type SpringState } from './frost-physics';
import { FrostOpticsRenderer } from './frost-optics';
import {materialMetrics,lightingEnvironment,rgbColor,materialPresets,type FrostLighting,type FrostMaterial,type FrostDiagnostic} from './frost-material';

export interface FrostConfig {
  material:FrostMaterial; lighting:Partial<FrostLighting>; diagnostic:FrostDiagnostic;
  blur:number; opacity:number; saturation:number; roughness:number; thickness:number;
  stiffness:number; damping:number; mass:number; resistance:number; prediction:number;
  displacement:number; tilt:number; motion:boolean; tint:string;
  edge:number; glow:number; shadow:number; quality:'full'|'economy'|'solid'; settling:number;
  edgeDiffusion:number; innerShade:number; lightAngle:number;
  deformation:number; maxDeformation:number; timeScale:number; liquid:boolean; liquidStrength:number; liquidDamping:number;
}
export const defaultFrostConfig:FrostConfig={material:'frost',lighting:{},diagnostic:'none',blur:24,opacity:.12,saturation:1.15,roughness:.2,thickness:1,stiffness:240,damping:26,mass:1,resistance:1.4,prediction:20,displacement:5,tilt:2,motion:true,tint:'#ffffff',edge:.7,glow:.45,shadow:.65,quality:'full',settling:.12,edgeDiffusion:.35,innerShade:.16,lightAngle:135,deformation:.45,maxDeformation:3,timeScale:1,liquid:true,liquidStrength:1.15,liquidDamping:7};
export function normalizeFrostConfig(value:Partial<FrostConfig>={},base:FrostConfig=defaultFrostConfig):FrostConfig{
 const result={...base,...value};
 const ranges:Partial<Record<keyof FrostConfig,[number,number]>>={blur:[0,60],opacity:[0,.95],saturation:[0,3],roughness:[0,1],thickness:[.2,3],stiffness:[20,1200],damping:[1,150],mass:[.05,10],resistance:[.1,6],prediction:[0,60],displacement:[0,16],tilt:[0,8],edge:[0,1],glow:[0,1],shadow:[0,1],settling:[.001,1],edgeDiffusion:[0,1.5],innerShade:[0,.48],lightAngle:[-360,360],deformation:[0,1],maxDeformation:[0,12],timeScale:[.1,1],liquidStrength:[0,2],liquidDamping:[1,30]};
 for(const[key,range]of Object.entries(ranges)){const name=key as keyof FrostConfig,next=result[name];Object.assign(result,{[name]:typeof next==='number'&&Number.isFinite(next)?clamp(next,...range):base[name]})}
 for(const key of ['motion','liquid'] as const)if(typeof result[key]!=='boolean')result[key]=base[key];
 if(!['frost','clear','dense'].includes(result.material))result.material=base.material;
 if(!['full','economy','solid'].includes(result.quality))result.quality=base.quality;
 if(!['none','normals','curvature','thickness','lighting','pointer'].includes(result.diagnostic))result.diagnostic=base.diagnostic;
 if(!/^#[\da-f]{6}$/i.test(result.tint))result.tint=base.tint;
 const lighting={...base.lighting,...value.lighting};result.lighting=Object.keys(lighting).length?lightingEnvironment(lighting):{};return result;
}
export const frostPresets:Record<'still'|'subtle'|'expressive',Partial<FrostConfig>>={still:{motion:false,deformation:0,maxDeformation:0},subtle:{motion:true,deformation:.45,maxDeformation:3,stiffness:240,damping:26,mass:1},expressive:{motion:true,deformation:.8,maxDeformation:5,liquidStrength:1.8,liquidDamping:5,stiffness:210,damping:21,mass:1.05}};
interface DragState {pointer:number;dragging:boolean;x:SpringState;y:SpringState;targetX:number;targetY:number;startX:number;startY:number;originX:number;originY:number;minX:number;maxX:number;minY:number;maxY:number;vx:number;vy:number;lastX:number;lastY:number;lastTime:number}
interface SurfaceGeometry {width:number;height:number;radius:number}
export interface FrostTelemetry { surfaces:number; active:number; fps:number; velocity:number; prediction:number; reducedMotion:boolean }
interface Surface {
  el:HTMLElement; original:Map<string,string>;attributes:Map<string,string|null>;rect:DOMRect; dirty:boolean;materialDirty?:boolean; visible:boolean; hover:boolean; pressed:boolean;
  x:SpringState;y:SpringState;rx:SpringState;ry:SpringState;scale:SpringState;
  lightX:number;lightY:number;light:SpringState;statePosition:SpringState;stateTarget:number;pulse:SpringState;
  flexX:SpringState;flexY:SpringState;flexTwist:SpringState;fluid:LiquidField;liquidLayer:LiquidLayer;edgeLayer:FrostEdgeLayer;pointerId:number|null;config:FrostConfig;lastFluidTime:number;loadingTime:number;travel?:{x:SpringState;y:SpringState;targetX:number;targetY:number};force:number;shape?:{width:SpringState;height:SpringState;radius:SpringState;target:{width:number;height:number;radius:number}};drag?:DragState;
}
const selectors='.av-skeleton,.av-spinner,.av-badge,.av-avatar,.av-chart,.av-resizable-group,.av-native-select-wrap,.av-progress,.av-table-surface,.av-button,.av-card,.av-input-wrap,.av-textarea-wrap,.av-switch,.av-checkbox,.av-radio,.av-toggle,.av-select-trigger,.av-tabs-list,.av-dialog-content,.av-select-content,.av-popover-content,.av-menu-content,.av-alert,.av-command,.av-calendar,.av-toast,.av-sheet-content,.av-input-otp-slot,.av-sidebar,.av-tooltip,.frost-surface';
const ownedAttributes=['data-frost','data-frost-quality','data-frost-motion','data-frost-diagnostic','data-frost-renderer','data-frost-nesting','data-frost-compositor','data-frost-anchor','data-frost-focused','data-frost-keyboard','data-dragging'];
const saveProperties=(el:HTMLElement)=>new Map([...el.style].filter(key=>key.startsWith('--frost-')).map(key=>[key,el.style.getPropertyValue(key)]));
const restoreProperties=(el:HTMLElement,original:Map<string,string>)=>{for(const key of [...el.style])if(key.startsWith('--frost-'))el.style.removeProperty(key);for(const[key,value]of original)el.style.setProperty(key,value)};
const zero=():SpringState=>({position:0,velocity:0});

/** One scheduler and one pointer pipeline for every surface, including portals. */
export class FrostEngine {
  config:FrostConfig;
  private scopes=new Map<string,{root:HTMLElement;config:FrostConfig}>();
  predictor=new MotionPredictor();
  private surfaces=new Map<HTMLElement,Surface>();
  private active=new Set<Surface>();
  private frame=0;private lastFrame=0;private lastReport=0;private hitTestPending=false;
  private pointer={x:-99999,y:-99999};private predicted={x:-99999,y:-99999};private predictionSample={x:-99999,y:-99999,time:0,horizon:0};
  private trackPrediction(point:{x:number;y:number},horizon=0){this.predicted=point;this.predictionSample={...point,time:performance.now(),horizon}}
  private listeners=new Set<(stats:FrostTelemetry)=>void>();
  private observer:MutationObserver|null=null;private resize:ResizeObserver|null=null;private intersection:IntersectionObserver|null=null;
  private transparency:MediaQueryList|null=null;private media:MediaQueryList|null=null;private root:HTMLElement|null=null;private reduced=false;
  private stats:FrostTelemetry={surfaces:0,active:0,fps:0,velocity:0,prediction:24,reducedMotion:false};
  private optics:FrostOpticsRenderer|null=null;
  private rootOriginal=new Map<string,string>();private rootAttributes=new Map<string,string|null>();
  private dragged:Surface|null=null;private modality:'pointer'|'keyboard'='keyboard';
  constructor(config:Partial<FrostConfig>={}){this.config=normalizeFrostConfig(config);}
  setScope(id:string,root:HTMLElement,config:Partial<FrostConfig>){const previous=this.scopes.get(id)?.config||this.config;const resolved=normalizeFrostConfig(config,previous);if(this.scopes.get(id)?.root===root&&JSON.stringify(this.scopes.get(id)?.config)===JSON.stringify(resolved))return;this.scopes.set(id,{root,config:resolved});if(!root.parentElement?.closest('[data-frost-scope]'))this.update(resolved);else{for(const surface of this.surfaces.values())this.materialize(surface);this.optics?.refresh();}this.scan(root);}
  removeScope(id:string){for(const [el] of this.surfaces)if(el.closest<HTMLElement>('[data-frost-scope]')?.dataset.frostScope===id)this.unregister(el);this.scopes.delete(id);}
  scopeConfig(id:string){return this.scopes.get(id)?.config||this.config;}
  private configOf(el:HTMLElement){const id=el.closest<HTMLElement>('[data-frost-scope]')?.dataset.frostScope;return id?this.scopes.get(id)?.config||this.config:this.config;}
  mount(root:HTMLElement=document.documentElement){
    this.root=root;this.rootOriginal=saveProperties(root);this.rootAttributes=new Map(ownedAttributes.map(key=>[key,root.getAttribute(key)]));this.optics=new FrostOpticsRenderer();this.media=matchMedia('(prefers-reduced-motion: reduce)');this.reduced=this.media.matches;
    this.media.addEventListener('change',this.onPreference);this.transparency=matchMedia('(prefers-reduced-transparency: reduce)');this.transparency.addEventListener('change',this.onPreference);
    this.resize=new ResizeObserver(entries=>{for(const e of entries){const surface=this.surfaces.get(e.target as HTMLElement);if(surface){surface.dirty=true;surface.materialDirty=true;if(surface.config.motion&&!this.reduced){this.active.add(surface);this.wake()}else{surface.fluid.resize(surface.el.offsetWidth,surface.el.offsetHeight);this.materialize(surface);this.optics?.resizeSurface(surface.el);surface.materialDirty=false}}}});
    this.intersection=new IntersectionObserver(entries=>{for(const e of entries){const s=this.surfaces.get(e.target as HTMLElement);if(s){s.visible=e.isIntersecting;if(!s.visible){s.hover=false;s.pressed=false;this.active.delete(s);this.resetSurface(s);}else s.edgeLayer.render({x:.5,y:.3,light:0,pressure:0});}}},{rootMargin:'60px'});
    this.scan(root);
    this.observer=new MutationObserver(mutations=>{this.optics?.prune();for(const mutation of mutations){if(mutation.type==='attributes'&&mutation.target instanceof HTMLElement){if(mutation.attributeName?.startsWith('data-frost-')||mutation.attributeName==='data-theme'){if(mutation.attributeName==='data-frost-scene'||mutation.attributeName==='data-frost-image'){this.optics?.registerScenes(mutation.target);for(const surface of this.surfaces.values())if(mutation.target.contains(surface.el))this.optics?.register(surface.el)}this.optics?.refresh();for(const surface of this.surfaces.values())this.materialize(surface);}const s=this.surfaces.get(mutation.target);if(s){if(mutation.attributeName==='data-state'&&s.el.dataset.state==='open')this.ripple(s,50,45,.95);if(mutation.attributeName==='data-state'&&s.el.dataset.state==='closed')this.ripple(s,50,55,-1);if(mutation.attributeName==='data-mounted'&&s.el.dataset.mounted==='true')this.ripple(s,45,48,.8);if(mutation.attributeName==='data-removed'||mutation.attributeName==='data-swiping')this.ripple(s,60,50,-.8);if(mutation.attributeName==='aria-valuenow')this.ripple(s,70,50,.15);if(mutation.attributeName==='aria-busy')this.ripple(s,50,50,.6);const target=this.stateOf(s.el);if(s.stateTarget!==target){s.stateTarget=target;s.pulse={position:s.pulse.position,velocity:clamp(s.pulse.velocity+2,0,4)};this.active.add(s);if(!s.config.motion||this.reduced)this.writeState(s,true);else{this.ripple(s,50,50,.35);this.wake();}}}}for(const node of mutation.addedNodes)if(node instanceof HTMLElement)this.scan(node);}for(const [el] of this.surfaces)if(!el.isConnected)this.unregister(el);});
    this.observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['data-mounted','data-removed','data-swiping','aria-busy','value','aria-valuenow','data-state','aria-selected','aria-checked','data-frost-scene','data-frost-image','data-frost-light','data-frost-material','data-frost-elevation','data-frost-thickness','data-theme']});
    root.addEventListener('focusin',this.onFocus);root.addEventListener('focusout',this.onFocus);root.addEventListener('keydown',this.onKey);root.addEventListener('keyup',this.onKey);
    root.addEventListener('pointermove',this.onPointer,{passive:true});root.addEventListener('pointerover',this.onOver,{passive:true});root.addEventListener('pointerout',this.onOut,{passive:true});root.addEventListener('pointerdown',this.onDown,{passive:true});
    window.addEventListener('pointerup',this.onUp,{passive:true});window.addEventListener('pointercancel',this.onUp,{passive:true});window.addEventListener('blur',this.releaseAll);window.addEventListener('scroll',this.invalidate,{passive:true,capture:true});window.addEventListener('resize',this.invalidate,{passive:true});document.addEventListener('visibilitychange',this.onVisibility);
    this.update(this.config);return ()=>this.destroy();
  }
  update(config:Partial<FrostConfig>){
    this.config=normalizeFrostConfig(config,this.config);const style=this.root?.style;if(!style)return;
    const c=this.config,env=lightingEnvironment(c.lighting);
    this.optics?.configure({lighting:env,diagnostic:c.diagnostic,quality:this.transparency?.matches?'solid':c.quality});
    style.setProperty('--frost-environment-color',env.color);style.setProperty('--frost-edge-highlight',rgbColor(env.color).map(v=>Math.round(v*255)).join(' '));style.setProperty('--frost-environment-x',`${50+env.direction[0]*38}%`);style.setProperty('--frost-environment-y',`${50+env.direction[1]*38}%`);style.setProperty('--frost-environment-intensity',`${env.intensity}`);style.setProperty('--frost-environment-ambient',`${env.ambient}`);style.setProperty('--frost-light-angle',`${Math.atan2(-env.direction[0],env.direction[1])*180/Math.PI}deg`);
    style.setProperty('--frost-blur',`${clamp(c.blur,0,60)}px`);style.setProperty('--frost-opacity',`${clamp(c.opacity,.02,.8)}`);style.setProperty('--frost-saturation',`${clamp(c.saturation,0,3)}`);style.setProperty('--frost-roughness',`${clamp(c.roughness,0,1)}`);style.setProperty('--frost-thickness',`${clamp(c.thickness,.1,4)}px`);style.setProperty('--frost-tint',c.tint);style.setProperty('--frost-edge',`${clamp(c.edge,0,1)}`);style.setProperty('--frost-glow',`${clamp(c.glow,0,1)}`);style.setProperty('--frost-shadow',`${clamp(c.shadow,0,1)}`);this.root?.setAttribute('data-frost-quality',this.transparency?.matches?'solid':c.quality);
    style.setProperty('--frost-edge-diffusion',`${clamp(c.edgeDiffusion,0,1.5)}px`);style.setProperty('--frost-inner-shade',`${clamp(c.innerShade,0,1)}`);if(c.lightAngle!==135&&!Object.keys(c.lighting).length)style.setProperty('--frost-light-angle',`${c.lightAngle}deg`);
    style.setProperty('--frost-motion-strength',`${c.motion&&!this.reduced?c.deformation:0}`);this.root?.setAttribute('data-frost-motion',c.motion&&!this.reduced?'on':'off');
    if(this.reduced){this.active.clear();for(const s of this.surfaces.values())this.resetSurface(s);if(this.frame)cancelAnimationFrame(this.frame);this.frame=0;}
    for(const s of this.surfaces.values())this.materialize(s);
    this.report(0);
    this.optics?.refresh();
  }
  register(el:HTMLElement){
    if(this.surfaces.has(el)||el.closest('[data-frost-ignore]'))return;
    const target=this.stateOf(el);const s:Surface={el,original:saveProperties(el),attributes:new Map(ownedAttributes.map(key=>[key,el.getAttribute(key)])),rect:el.getBoundingClientRect(),dirty:true,visible:true,hover:false,pressed:false,x:zero(),y:zero(),rx:zero(),ry:zero(),scale:{position:1,velocity:0},lightX:50,lightY:25,light:zero(),statePosition:{position:target,velocity:0},stateTarget:target,pulse:zero(),flexX:zero(),flexY:zero(),flexTwist:zero(),fluid:new LiquidField(Math.max(12,el.offsetWidth),Math.max(12,el.offsetHeight)),liquidLayer:new LiquidLayer(el),edgeLayer:new FrostEdgeLayer(el,(canvas,settings,contact,shape)=>this.optics?.renderEdge(canvas,settings,contact,shape)??false),pointerId:null,config:this.configOf(el),lastFluidTime:0,loadingTime:0,force:1};
    this.surfaces.set(el,s);el.dataset.frost='';el.dataset.frostRenderer='css';this.materialize(s);this.writeState(s,true);this.resize?.observe(el);this.intersection?.observe(el);this.optics?.register(el);if(s.rect.bottom>0&&s.rect.top<innerHeight)this.ripple(s,50,45,el.matches('.av-dialog-content,.av-popover-content,.av-menu-content,.av-sheet-content,.av-toast')?.9:.28);
  }
  excite(el:HTMLElement,strength=1,x=.5,y=.5){const s=this.surfaces.get(el);if(s)this.ripple(s,clamp(x,0,1)*100,clamp(y,0,1)*100,clamp(strength,-2,2));}
  private ripple(s:Surface,x:number,y:number,force:number){const c=s.config;if(!c.liquid||!c.motion||c.quality==='solid'||this.reduced)return;s.flexX.velocity=clamp(s.flexX.velocity+force*c.liquidStrength*22,-110,110);s.flexY.velocity=clamp(s.flexY.velocity-force*c.liquidStrength*32,-110,110);s.flexTwist.velocity=clamp(s.flexTwist.velocity+(x/100-.5)*force*c.liquidStrength*32,-80,80);s.fluid.impulse(s.fluid.width*x/100,s.fluid.depth*y/100,force*c.liquidStrength,Math.min(58,Math.max(20,s.fluid.depth*.35)),{x:this.predictor.velocity.x/1600,y:this.predictor.velocity.y/1600});this.active.add(s);this.wake();}
  unregister(el:HTMLElement){const s=this.surfaces.get(el);if(s){this.resetSurface(s);this.active.delete(s);}s?.liquidLayer.destroy();s?.edgeLayer.destroy();this.optics?.unregister(el);this.surfaces.delete(el);this.resize?.unobserve(el);this.intersection?.unobserve(el);if(s)this.restoreSurface(s);}
  private restoreSurface(s:Surface){restoreProperties(s.el,s.original);for(const[key,value]of s.attributes)if(value===null)s.el.removeAttribute(key);else s.el.setAttribute(key,value);}
  subscribe(listener:(stats:FrostTelemetry)=>void){this.listeners.add(listener);listener(this.stats);return()=>{this.listeners.delete(listener)};}
  getTelemetry(){return this.stats;}
  getResources(){return this.optics?.resources()||{scenes:0,surfaces:0,contextLost:false};}
  startDrag(el:HTMLElement,event:PointerEvent){
    const s=this.surfaces.get(el);if(!s)return;const c=s.config;const box=el.getBoundingClientRect();const parent=el.parentElement!.getBoundingClientRect();const x=s.drag?.x||zero(),y=s.drag?.y||zero();const bounds={minX:parent.left-box.left+x.position+12,maxX:parent.right-box.right+x.position-12,minY:parent.top-box.top+y.position+12,maxY:parent.bottom-box.bottom+y.position-12};
    s.drag={pointer:event.pointerId,dragging:true,x,y,targetX:x.position,targetY:y.position,startX:event.clientX,startY:event.clientY,originX:x.position,originY:y.position,...bounds,vx:0,vy:0,lastX:event.clientX,lastY:event.clientY,lastTime:event.timeStamp};this.dragged=s;s.el.dataset.dragging='true';this.active.add(s);
  }
  moveDrag(el:HTMLElement,dx:number,dy:number){const s=this.surfaces.get(el);if(!s)return;const box=el.getBoundingClientRect(),parent=el.parentElement!.getBoundingClientRect();const x=s.drag?.x||zero(),y=s.drag?.y||zero();const tx=clamp(x.position+dx,parent.left-box.left+x.position+12,parent.right-box.right+x.position-12),ty=clamp(y.position+dy,parent.top-box.top+y.position+12,parent.bottom-box.bottom+y.position-12);s.drag={pointer:-1,dragging:false,x,y,targetX:tx,targetY:ty,startX:0,startY:0,originX:0,originY:0,minX:tx,maxX:tx,minY:ty,maxY:ty,vx:0,vy:0,lastX:0,lastY:0,lastTime:0};if(!s.config.motion||this.reduced){s.drag.x={position:tx,velocity:0};s.drag.y={position:ty,velocity:0};this.paintDrag(s);}else{this.active.add(s);this.wake();}}
  glide(el:HTMLElement,x:number,y:number){const s=this.surfaces.get(el);if(!s)return;s.travel={x:s.travel?.x||{position:x,velocity:0},y:s.travel?.y||{position:y,velocity:0},targetX:x,targetY:y};if(!s.config.motion||this.reduced){s.travel.x={position:x,velocity:0};s.travel.y={position:y,velocity:0};el.style.left=x+'px';el.style.top=y+'px'}else{this.active.add(s);this.ripple(s,50,50,.25);this.wake()}}
  morph(el:HTMLElement,target:{width:number;height:number;radius:number}){const s=this.surfaces.get(el);if(!s)return;const box=el.getBoundingClientRect();s.shape={width:s.shape?.width||{position:box.width,velocity:0},height:s.shape?.height||{position:box.height,velocity:0},radius:s.shape?.radius||{position:parseFloat(getComputedStyle(el).borderRadius)||16,velocity:0},target};if(!s.config.motion||this.reduced){el.style.width=target.width+'px';el.style.height=target.height+'px';el.style.borderRadius=target.radius+'px';s.shape=undefined;this.materialize(s);this.optics?.refresh();}else{this.active.add(s);this.wake();}}
  inspect(el:HTMLElement){const s=this.surfaces.get(el);if(!s)return null;return {pointer:{x:s.lightX,y:s.lightY,influence:s.light.position},pressure:(1-s.scale.position)/.025,velocity:{...this.predictor.velocity},active:this.active.has(s),liquid:{energy:s.fluid.energy,shape:[s.flexX.position,s.flexY.position,s.flexTwist.position],columns:s.fluid.columns,rows:s.fluid.rows,maxDisplacement:s.config.maxDeformation},material:s.el.dataset.frostMaterial||this.config.material,edge:s.edgeLayer.inspect(),resources:this.getResources(),optics:this.optics?.inspect(el)||null};}
  private materialize(s:Surface,resized?:SurfaceGeometry){
    const el=s.el,parent=el.parentElement?.closest('[data-frost]'),c=resized?s.config:this.configOf(el);
    const computed=resized?null:getComputedStyle(el);
    const {width:localWidth,height:localHeight,radius}=resized||{
      width:el.offsetWidth,height:el.offsetHeight,radius:parseFloat(computed!.borderTopLeftRadius)||12
    };
    const anchored=computed?computed.position!=='static':el.dataset.frostAnchor!=='static';
    const box=resized?s.rect:el.getBoundingClientRect();
    if(!resized){s.config=c;this.applySurfaceConfig(el,c);}
    const material=(el.closest<HTMLElement>('[data-frost-material]')?.dataset.frostMaterial||c.material) as FrostMaterial;
    const level=Number(el.dataset.frostElevation??(el.matches('.av-dialog-content,.av-sheet-content')?4:el.matches('.av-popover-content,.av-menu-content,.av-select-content')?3:el.matches('.av-card,.frost-surface')?2:el.matches('.av-input-wrap,.av-textarea-wrap')?.3:1));
    const thick=Number(el.dataset.frostThickness||c.thickness),m=materialMetrics(localWidth,localHeight,thick,material,level,parent?1:0),style=el.style;
    for(const [key,val] of Object.entries({'rim':m.rim,'refraction':m.refraction,'absorption':m.absorption,'material-body':m.body,'grain':m.grain,'inner-shade':m.shade*clamp(c.innerShade/.16,0,3),'surface-thickness':m.thickness}))style.setProperty('--frost-'+key,String(val));
    style.setProperty('--frost-shape-radius',radius+'px');style.setProperty('--frost-contact-radius',`${Math.min(112,Math.max(48,62*m.size))*(1+c.roughness*.3)}px`);style.setProperty('--frost-face-alpha',String(Math.min(.95,.35+m.body*.85)));style.setProperty('--frost-edge-width',m.edge+'px');style.setProperty('--frost-elevation',String(level));style.setProperty('--frost-shadow-y',m.shadowY+'px');style.setProperty('--frost-shadow-blur',m.shadowBlur+'px');style.setProperty('--frost-contact-alpha',String(m.contact));
    style.setProperty('--frost-effective-blur',(c.blur/24*m.blur)+'px');style.setProperty('--frost-transmission',String(materialPresets[material]?.transmission??.6));style.setProperty('--frost-effective-roughness',String(c.roughness*(materialPresets[material]?.roughness??.2)/.2));
    s.edgeLayer.configure({width:localWidth,height:localHeight,radius,rim:m.rim,diffusion:c.edgeDiffusion,roughness:c.roughness,intensity:c.edge,shade:m.shade,lighting:lightingEnvironment(c.lighting),quality:el.dataset.frostQuality||c.quality},!this.active.has(s)&&box.bottom>0&&box.top<innerHeight+60);
    el.dataset.frostNesting=parent?'nested':'root';el.dataset.frostAnchor=anchored?'positioned':'static';
  }
  private applySurfaceConfig(el:HTMLElement,c:FrostConfig){const env=lightingEnvironment(c.lighting),style=el.style;const properties:Record<string,string>={'blur':clamp(c.blur,0,60)+'px','opacity':String(clamp(c.opacity,0,.95)),'saturation':String(clamp(c.saturation,0,3)),'roughness':String(clamp(c.roughness,0,1)),'thickness':clamp(c.thickness,.1,4)+'px','tint':/^#[\da-f]{6}$/i.test(c.tint)?c.tint:'#ffffff','edge':String(clamp(c.edge,0,1)),'glow':String(clamp(c.glow,0,1)),'shadow':String(clamp(c.shadow,0,1)),'edge-diffusion':clamp(c.edgeDiffusion,0,1.5)+'px','environment-color':env.color,'environment-intensity':String(env.intensity),'environment-ambient':String(env.ambient),'environment-lx':String(env.direction[0]),'environment-ly':String(env.direction[1]),'environment-lz':String(env.direction[2]),'environment-x':(50+env.direction[0]*38)+'%','environment-y':(50+env.direction[1]*38)+'%','edge-highlight':rgbColor(env.color).map(v=>Math.round(v*255)).join(' '),'light-angle':Math.atan2(-env.direction[0],env.direction[1])*180/Math.PI+'deg'};for(const[key,value]of Object.entries(properties))style.setProperty('--frost-'+key,value);el.dataset.frostCompositor=typeof CSS!=='undefined'&&(CSS.supports('backdrop-filter','blur(1px)')||CSS.supports('-webkit-backdrop-filter','blur(1px)'))?'backdrop':'solid';el.dataset.frostQuality=this.transparency?.matches?'solid':c.quality;el.dataset.frostMotion=c.motion&&!this.reduced?'on':'off';el.dataset.frostDiagnostic=c.diagnostic;if(!c.motion||c.quality==='solid')this.resetSurfaceForConfig(el);}
  private resetSurfaceForConfig(el:HTMLElement){const s=this.surfaces.get(el);if(s){this.resetSurface(s);this.active.delete(s)}}
  private onFocus=(event:FocusEvent)=>{const s=this.find(event.target);if(!s)return;if(event.type==='focusout'&&event.relatedTarget instanceof Node&&s.el.contains(event.relatedTarget))return;const focused=event.type==='focusin';s.el.style.setProperty('--frost-focus',focused?'1':'0');s.el.dataset.frostFocused=focused?'true':'false';s.el.dataset.frostKeyboard=focused&&this.modality==='keyboard'?'true':'false';if(focused&&!s.pressed)this.ripple(s,50,50,.65);};
  private onKey=(event:KeyboardEvent)=>{this.modality='keyboard';if(event.type==='keydown'){const list=this.find(event.target)?.el;if(list?.matches('.av-tabs-list'))list.dataset.frostKeyboard='true';}if(event.type==='keyup'&&[' ','Enter'].includes(event.key))for(const held of this.surfaces.values())if(held.pressed&&held.pointerId===null){held.pressed=false;this.ripple(held,50,50,-.35);this.active.add(held);this.wake()}if(![' ','Enter'].includes(event.key))return;const s=this.find(event.target);if(!s||this.disabled(s,event.target)||!s.el.matches('.av-button,.av-switch,.av-checkbox,.av-toggle,.av-tabs-list'))return;if(event.type==='keydown')this.claimPointer(undefined);s.pressed=event.type==='keydown';if(s.pressed&&!event.repeat)this.ripple(s,50,50,.55);else if(!s.pressed)this.ripple(s,50,50,-.35);s.force=.55;s.lightX=50;s.lightY=50;this.pointer={x:s.rect.left+s.rect.width/2,y:s.rect.top+s.rect.height/2};this.trackPrediction(this.pointer);this.active.add(s);this.wake();};
  private paintDrag(s:Surface){if(!s.drag)return;s.el.style.setProperty('--frost-drag-x',`${s.drag.x.position.toFixed(2)}px`);s.el.style.setProperty('--frost-drag-y',`${s.drag.y.position.toFixed(2)}px`);s.el.style.setProperty('--frost-drag-stretch',`${s.config.motion&&!this.reduced?clamp(Math.hypot(s.drag.vx,s.drag.vy)/1800,0,.12)*s.config.deformation:0}`);s.dirty=true;}
  private scan(root:HTMLElement){this.optics?.registerScenes(root);if(root.matches(selectors))this.register(root);root.querySelectorAll<HTMLElement>(selectors).forEach(el=>this.register(el));}
  private stateOf(el:HTMLElement){return ['checked','indeterminate','on','active'].includes(el.dataset.state||'')||el.getAttribute('aria-selected')==='true'||el.getAttribute('aria-checked')==='true'?1:0;}
  private writeState(s:Surface,immediate=false){if(immediate){s.statePosition={position:s.stateTarget,velocity:0};s.pulse=zero();}const style=s.el.style;style.setProperty('--frost-state',`${clamp(s.statePosition.position,-.06,1.06).toFixed(4)}`);style.setProperty('--frost-stretch',`${clamp(Math.abs(s.statePosition.velocity)*.025+s.pulse.position*.08,0,.22).toFixed(4)}`);style.setProperty('--frost-wobble',`${clamp(s.statePosition.velocity*.22,-2,2).toFixed(3)}deg`);style.setProperty('--frost-state-pulse',`${clamp(s.pulse.position,0,1).toFixed(3)}`);}
  private find(target:EventTarget|null){return target instanceof Element?this.surfaces.get(target.closest<HTMLElement>('[data-frost]')!):undefined;}
  private disabled(s:Surface,target?:EventTarget|null){return !!(target instanceof Element&&target.closest(':disabled,[aria-disabled=true],[inert]'))||!!s.el.closest(':disabled,[aria-disabled=true],[inert]')||!!s.el.querySelector(':scope > input:disabled,:scope > textarea:disabled,:scope > select:disabled')}
  private claimPointer(target:Surface|undefined){if(target&&this.disabled(target))target=undefined;for(const s of this.surfaces.values())if(s.hover&&s!==target){s.hover=false;s.light=zero();s.el.style.setProperty('--frost-light','0');this.optics?.render(s.el,{x:s.lightX,y:s.lightY,light:0,pressure:Math.max(0,(1-s.scale.position)/.025)});this.active.add(s);}if(target&&target.visible){target.hover=true;this.active.add(target);}this.wake();}
  private onPointer=(event:PointerEvent)=>{
    const moved=this.dragged;if(moved?.drag&&moved.drag.pointer===event.pointerId){const d=moved.drag,dt=Math.max(.001,(event.timeStamp-d.lastTime)/1000);d.vx=clamp((event.clientX-d.lastX)/dt,-2400,2400);d.vy=clamp((event.clientY-d.lastY)/dt,-2400,2400);d.lastX=event.clientX;d.lastY=event.clientY;d.lastTime=event.timeStamp;const tx=d.originX+event.clientX-d.startX,ty=d.originY+event.clientY-d.startY;const bx=clamp(tx,d.minX,d.maxX),by=clamp(ty,d.minY,d.maxY);d.x={position:bx+(moved.config.motion&&!this.reduced?resist(tx-bx,12,moved.config.resistance):0),velocity:d.vx*.1};d.y={position:by+(moved.config.motion&&!this.reduced?resist(ty-by,12,moved.config.resistance):0),velocity:d.vy*.1};d.targetX=bx;d.targetY=by;this.paintDrag(moved);this.active.add(moved);this.wake();}
    const contact=this.find(event.target);if(contact?.pressed&&contact.pointerId===event.pointerId&&event.timeStamp-contact.lastFluidTime>24){const r=contact.el.getBoundingClientRect();this.ripple(contact,(event.clientX-r.left)/Math.max(1,r.width)*100,(event.clientY-r.top)/Math.max(1,r.height)*100,.13);contact.lastFluidTime=event.timeStamp;}if(event.pointerType==='touch'){this.pointer={x:event.clientX,y:event.clientY};this.trackPrediction(this.pointer);if(contact?.pressed){const r=contact.el.getBoundingClientRect();contact.lightX=clamp((event.clientX-r.left)/Math.max(1,r.width)*100,0,100);contact.lightY=clamp((event.clientY-r.top)/Math.max(1,r.height)*100,0,100);}return;}
    const batch=event.getCoalescedEvents?.();for(const point of batch?.length?batch:[event])this.predictor.update({x:point.clientX,y:point.clientY,time:point.timeStamp});
    this.pointer={x:event.clientX,y:event.clientY};
    const prediction=contact?.config.prediction??this.config.prediction;const native=event.getPredictedEvents?.().find(p=>p.timeStamp-event.timeStamp>=prediction);
    const fallback=this.predictor.predict(prediction);
    this.trackPrediction(prediction===0?this.pointer:native?{x:event.clientX+clamp(native.clientX-event.clientX,-70,70),y:event.clientY+clamp(native.clientY-event.clientY,-70,70)}:fallback,prediction);
    this.claimPointer(this.find(event.target));
  };
  private onOver=(e:PointerEvent)=>{if(e.pointerType==='touch')return;this.pointer={x:e.clientX,y:e.clientY};this.trackPrediction(this.pointer);const s=this.find(e.target);if(s)s.dirty=true;this.claimPointer(s);};
  private onOut=(e:PointerEvent)=>{const s=this.find(e.target);if(s&&!s.el.contains(e.relatedTarget as Node)){s.hover=false;if(s.pressed&&!s.el.hasPointerCapture(e.pointerId)&&!this.dragged){s.pressed=false;s.pointerId=null;this.ripple(s,s.lightX,s.lightY,-.4);}this.active.add(s);this.wake();}};
  private onDown=(e:PointerEvent)=>{this.modality='pointer';this.predictor.update({x:e.clientX,y:e.clientY,time:e.timeStamp});this.pointer={x:e.clientX,y:e.clientY};this.trackPrediction(this.pointer);const s=this.find(e.target);if(s&&!this.disabled(s,e.target)){if(s.el.matches('.av-tabs-list'))s.el.dataset.frostKeyboard='false';s.pointerId=e.pointerId;this.ripple(s,(e.clientX-s.rect.left)/Math.max(1,s.rect.width)*100,(e.clientY-s.rect.top)/Math.max(1,s.rect.height)*100,.85);s.force=e.pointerType==='mouse'?1:clamp(e.pressure||.5,.15,1);s.pressed=true;this.active.add(s);this.wake();}};
  private onUp=(event?:PointerEvent)=>{if(event?.type==='pointercancel')this.claimPointer(undefined);if(this.dragged?.drag&&(!event||this.dragged.drag.pointer===event.pointerId)){const s=this.dragged,d=s.drag!;d.dragging=false;d.x.velocity=event?.type==='pointercancel'?0:clamp(d.vx*.1,-180,180);d.y.velocity=event?.type==='pointercancel'?0:clamp(d.vy*.1,-180,180);delete s.el.dataset.dragging;this.active.add(s);this.dragged=null;if(!s.config.motion||this.reduced){d.x={position:d.targetX,velocity:0};d.y={position:d.targetY,velocity:0};d.vx=0;d.vy=0;this.paintDrag(s);}}for(const s of this.surfaces.values())if(s.pressed&&(!event||s.pointerId===event.pointerId)){s.pointerId=null;this.ripple(s,s.lightX,s.lightY,-.5);s.pressed=false;if(event?.pointerType==='touch')s.hover=false;this.active.add(s);}this.wake();};
  private releaseAll=()=>{this.onUp();this.predictor.reset();for(const s of this.surfaces.values())if(s.hover||s.pressed){s.hover=false;s.pressed=false;this.active.add(s);}this.wake();};
  private invalidate=()=>{
    for(const s of this.surfaces.values())s.dirty=true;
    this.hitTestPending=true;
    this.optics?.refresh();
    this.wake();
  };
  private onPreference=()=>{this.reduced=this.media?.matches||false;this.update({});};
  private onVisibility=()=>{if(document.hidden){if(this.frame)cancelAnimationFrame(this.frame);this.frame=0;this.releaseAll();}else{this.lastFrame=0;this.wake();}};
  private wake(){for(const s of this.active)if(!s.config.motion||this.reduced){this.resetSurface(s);this.active.delete(s);}if(!this.frame&&!this.reduced&&!document.hidden&&(this.active.size||this.hitTestPending)){this.lastFrame=0;this.frame=requestAnimationFrame(this.tick);}}
  private tick=(now:number)=>{
    const rawDt=this.lastFrame?clamp((now-this.lastFrame)/1000,.001,.064):1/60;this.lastFrame=now;const clockDt=rawDt;const sample=this.predictionSample,remaining=sample.horizon?clamp(1-(now-sample.time)/sample.horizon,0,1):0;this.predicted={x:this.pointer.x+(sample.x-this.pointer.x)*remaining,y:this.pointer.y+(sample.y-this.pointer.y)*remaining};
    if(this.hitTestPending){
      this.hitTestPending=false;
      this.claimPointer(this.find(document.elementFromPoint(this.pointer.x,this.pointer.y)));
    }
    // Morphs and their children can resize in the same frame. Measure them
    // together before any material writes invalidate the next measurement.
    const resized=new Map<Surface,SurfaceGeometry>();
    for(const s of this.active){
      if(s.dirty){const r=s.el.getBoundingClientRect();s.rect=new DOMRect(r.x-s.x.position,r.y-s.y.position,r.width,r.height);s.dirty=false;}
      if(s.materialDirty&&s.visible)resized.set(s,{
        width:s.el.offsetWidth,height:s.el.offsetHeight,radius:parseFloat(getComputedStyle(s.el).borderTopLeftRadius)||12
      });
    }
    for(const s of this.active){
      const geometry=resized.get(s);
      if(geometry){s.fluid.resize(geometry.width,geometry.height);this.materialize(s,geometry);s.materialDirty=false;}
      const c=s.config,dt=clockDt*clamp(c.timeScale,.1,1);
      if(!s.el.isConnected||!s.visible||!c.motion||s.el.dataset.frostQuality==='solid'||this.reduced){this.resetSurface(s);this.active.delete(s);continue;}
      const loading=s.el.getAttribute('aria-busy')==='true'||s.el.matches('.av-skeleton,.av-spinner');if(loading&&now-s.loadingTime>1100){s.loadingTime=now;this.ripple(s,35+(Math.sin(now*.001)*.5+.5)*30,50,.22)}
      if(c.liquid&&s.fluid.energy>0){s.fluid.step(dt,Math.max(0,Math.min(c.maxDeformation,Math.min(s.fluid.width,s.fluid.depth)*.065)),c.liquidDamping,c.resistance);s.liquidLayer.paint(s.fluid,3);}else s.liquidLayer.clear();
      const liquidLimit=c.liquid?Math.max(0,Math.min(c.maxDeformation,Math.min(s.fluid.width,s.fluid.depth)*.075)):0,heavy=s.el.matches('.av-dialog-content,.av-sheet-content,.av-card')?1.7:1;
      const liquidSpring={stiffness:190/heavy,damping:Math.max(6,c.liquidDamping*1.5),mass:1};
      for(const key of ['flexX','flexY','flexTwist'] as const){
        if(liquidLimit===0){s[key]=zero();continue;}
        const target=s.pressed?(key==='flexX'?liquidLimit*.8*s.force:key==='flexY'?-liquidLimit*.9*s.force:(s.lightX/100-.5)*liquidLimit*.9):0;
        const axis=key==='flexX'?1:key==='flexY'?.77:1.24;
        s[key]=springStep(s[key],target,dt,{...liquidSpring,stiffness:liquidSpring.stiffness*axis*s.fluid.lastVariation.gain,damping:liquidSpring.damping/axis});
        if(Math.abs(s[key].position)>liquidLimit){
          s[key].position=clamp(s[key].position,-liquidLimit,liquidLimit);
          s[key].velocity*=.35;
        }
      }
      const flex=s.el.style,x=s.flexX.position,y=s.flexY.position,twist=s.flexTwist.position,field=s.fluid,cols=field.columns,rows=field.rows,topWave=field.height[Math.floor(cols/2)]*.65,bottomWave=field.height[(rows-1)*cols+Math.floor(cols/2)]*.65,leftWave=field.height[Math.floor(rows/2)*cols]*.65,rightWave=field.height[Math.floor(rows/2)*cols+cols-1]*.65;
      for(const [key,value]of Object.entries({left:.6-x*.5+twist*.25+leftWave,right:.6-x*.5-twist*.25+rightWave,top:.6-y*.5-twist*.35+topWave,bottom:.6-y*.5+twist*.35+bottomWave}))flex.setProperty('--frost-fluid-'+key,Math.max(0,value).toFixed(3)+'px');
      flex.setProperty('--frost-corner-a',(twist+y*.6+topWave-leftWave).toFixed(3)+'px');flex.setProperty('--frost-corner-b',(-twist+x*.6+rightWave-bottomWave).toFixed(3)+'px');
      s.edgeLayer.render({x:s.lightX/100,y:s.lightY/100,light:clamp(s.light.position,0,1),pressure:clamp((1-s.scale.position)/.025,0,1),flex:[x,y,twist],waves:[topWave,rightWave,bottomWave,leftWave]});
      const rect=s.rect;const nx=(this.predicted.x-rect.left-rect.width/2)/Math.max(1,rect.width/2);const ny=(this.predicted.y-rect.top-rect.height/2)/Math.max(1,rect.height/2);
      // Controls with text editing/scrolling keep their geometry still.
      const staticSurface=!s.el.hasAttribute('data-frost-physical');
      const displacement=staticSurface?0:c.displacement;
      const hover=s.hover?1:0;
      s.x=springStep(s.x,resist(nx*displacement*hover,displacement||1,c.resistance),dt,c);s.y=springStep(s.y,resist(ny*displacement*hover,displacement||1,c.resistance),dt,c);
      s.rx=springStep(s.rx,staticSurface?0:-resist(ny*c.tilt*hover,c.tilt||1,c.resistance),dt,c);s.ry=springStep(s.ry,staticSurface?0:resist(nx*c.tilt*hover,c.tilt||1,c.resistance),dt,c);
      s.scale=springStep(s.scale,s.pressed ? 1-.025*s.force : 1,dt,{...c,stiffness:c.stiffness*.7,damping:c.damping*.9});s.light=springStep(s.light,s.hover||s.pressed?1:0,dt,{...c,mass:c.mass*.6,stiffness:c.stiffness*2.2,damping:c.damping*1.1});
      if(s.drag&&!s.drag.dragging){const d=s.drag;d.x=springStep(d.x,d.targetX,dt,{...c,mass:c.mass*1.8,damping:c.damping*1.3});d.y=springStep(d.y,d.targetY,dt,{...c,mass:c.mass*1.8,damping:c.damping*1.3});d.vx=d.x.velocity;d.vy=d.y.velocity;this.paintDrag(s);}
      s.statePosition=springStep(s.statePosition,s.stateTarget,dt,{stiffness:c.stiffness*1.7,damping:c.damping*.9,mass:c.mass*.75});s.pulse=springStep(s.pulse,0,dt,{stiffness:c.stiffness*1.3,damping:c.damping*.85,mass:c.mass});this.writeState(s);
      s.lightX+=(clamp((this.predicted.x-rect.left)/Math.max(1,rect.width)*100,0,100)-s.lightX)*Math.min(1,dt*42);s.lightY+=(clamp((this.predicted.y-rect.top)/Math.max(1,rect.height)*100,0,100)-s.lightY)*Math.min(1,dt*42);
      const style=s.el.style;
      if(s.travel){const t=s.travel;t.x=springStep(t.x,t.targetX,dt,{...c,stiffness:420,damping:30});t.y=springStep(t.y,t.targetY,dt,{...c,stiffness:420,damping:30});style.left=t.x.position+'px';style.top=t.y.position+'px';s.flexTwist.velocity+=clamp(t.x.velocity/900,-.15,.15);}
      if(s.shape){const sh=s.shape;for(const key of ['width','height','radius'] as const)sh[key]=springStep(sh[key],sh.target[key],dt,{...c,mass:c.mass*.9,stiffness:c.stiffness*1.8,damping:c.damping*1.2});style.width=sh.width.position+'px';style.height=sh.height.position+'px';style.borderRadius=sh.radius.position+'px';s.dirty=true;}

      this.optics?.render(s.el,{x:s.lightX,y:s.lightY,light:clamp(s.light.position,0,1),pressure:clamp((1-s.scale.position)/.025,0,1),velocityX:s.drag?.vx||this.predictor.velocity.x,velocityY:s.drag?.vy||this.predictor.velocity.y,deformation:c.liquid?Math.min(clamp(c.deformation,0,1),Math.max(0,c.maxDeformation)):0,field:s.fluid,maxDeformation:c.maxDeformation,flex:[s.flexX.position,s.flexY.position,s.flexTwist.position]});
      // Individual transform properties preserve Radix's positioning transform.
      style.setProperty('--frost-x',`${s.x.position.toFixed(3)}px`);style.setProperty('--frost-y',`${s.y.position.toFixed(3)}px`);style.setProperty('--frost-rx',`${s.rx.position.toFixed(3)}deg`);style.setProperty('--frost-ry',`${s.ry.position.toFixed(3)}deg`);style.setProperty('--frost-scale',`${s.scale.position.toFixed(4)}`);style.setProperty('--frost-light-x',`${s.lightX.toFixed(1)}%`);style.setProperty('--frost-light-y',`${s.lightY.toFixed(1)}%`);style.setProperty('--frost-light',`${clamp(s.light.position,0,1).toFixed(3)}`);style.setProperty('--frost-pressure',`${clamp((1-s.scale.position)/.025,0,1.2).toFixed(3)}`);
      const dragEnergy=s.drag?Math.abs(s.drag.x.velocity)+Math.abs(s.drag.y.velocity)+Math.abs(s.drag.x.position-s.drag.targetX)+Math.abs(s.drag.y.position-s.drag.targetY):0;const shapeEnergy=s.shape?(['width','height','radius'] as const).reduce((sum,k)=>sum+Math.abs(s.shape![k].velocity)+Math.abs(s.shape![k].position-s.shape!.target[k]),0):0;const energy=(Math.abs(s.flexX.position-(s.pressed?liquidLimit*.8*s.force:0))+Math.abs(s.flexY.position-(s.pressed?-liquidLimit*.9*s.force:0))+Math.abs(s.flexTwist.position-(s.pressed?(s.lightX/100-.5)*liquidLimit*.9:0))+Math.abs(s.flexX.velocity)+Math.abs(s.flexY.velocity)+Math.abs(s.flexTwist.velocity))+s.fluid.energy*12+shapeEnergy+Math.abs(s.x.velocity)+Math.abs(s.y.velocity)+Math.abs(s.rx.velocity)+Math.abs(s.ry.velocity)+Math.abs(s.scale.velocity)*100+Math.abs(s.light.velocity)+Math.abs(s.statePosition.velocity)+Math.abs(s.pulse.velocity)+dragEnergy;
      const lightTarget=s.hover||s.pressed?1:0;
      if(!loading&&!s.drag?.dragging&&energy<c.settling&&Math.abs(s.scale.position-(s.pressed?1-.025*s.force:1))<.0005&&Math.abs(s.light.position-lightTarget)<.005&&Math.abs(s.statePosition.position-s.stateTarget)<.001&&Math.abs(s.pulse.position)<.002){if(!s.hover&&!s.pressed){this.resetSurface(s);this.active.delete(s);}else{if(!s.pressed)this.calmLiquid(s);this.active.delete(s);}}
    }
    if(now-this.lastReport>120){this.report(Math.round(1/rawDt));this.lastReport=now;}
    this.frame=this.active.size?requestAnimationFrame(this.tick):0;
    if(!this.frame)this.report(0);
  };
  private calmLiquid(s:Surface){s.flexX=zero();s.flexY=zero();s.flexTwist=zero();s.fluid.clear();s.liquidLayer.clear();s.edgeLayer.render({x:s.lightX/100,y:s.lightY/100,light:clamp(s.light.position,0,1),pressure:0});for(const key of ['left','right','top','bottom'])s.el.style.removeProperty('--frost-fluid-'+key);for(const key of ['a','b'])s.el.style.removeProperty('--frost-corner-'+key);this.optics?.render(s.el,{x:s.lightX,y:s.lightY,light:clamp(s.light.position,0,1),pressure:0,field:s.fluid,maxDeformation:s.config.maxDeformation,flex:[0,0,0]});}
  private resetSurface(s:Surface){if(s.travel){s.travel.x={position:s.travel.targetX,velocity:0};s.travel.y={position:s.travel.targetY,velocity:0};s.el.style.left=s.travel.targetX+'px';s.el.style.top=s.travel.targetY+'px'}s.flexX=zero();s.flexY=zero();s.flexTwist=zero();for(const side of ['left','right','top','bottom'])s.el.style.removeProperty('--frost-fluid-'+side);s.el.style.removeProperty('--frost-corner-a');s.el.style.removeProperty('--frost-corner-b');s.fluid.clear();s.liquidLayer.clear();s.edgeLayer.render({x:.5,y:.3,light:0,pressure:0});if(s.shape){const t=s.shape.target;s.el.style.width=t.width+'px';s.el.style.height=t.height+'px';s.el.style.borderRadius=t.radius+'px';s.shape=undefined;}s.x=zero();s.y=zero();s.rx=zero();s.ry=zero();s.scale={position:1,velocity:0};s.light=zero();this.writeState(s,true);this.optics?.render(s.el,{x:s.lightX,y:s.lightY,light:0,pressure:0});for(const key of ['x','y','rx','ry','scale','light','pressure'])s.el.style.removeProperty(`--frost-${key}`);}
  private report(fps:number){this.stats={surfaces:this.surfaces.size,active:this.active.size,fps,velocity:Math.round(Math.hypot(this.predictor.velocity.x,this.predictor.velocity.y)),prediction:this.config.prediction,reducedMotion:this.reduced};this.listeners.forEach(f=>f(this.stats));}
  destroy(){
    if(this.frame)cancelAnimationFrame(this.frame);this.frame=0;this.observer?.disconnect();this.resize?.disconnect();this.intersection?.disconnect();this.media?.removeEventListener('change',this.onPreference);this.transparency?.removeEventListener('change',this.onPreference);this.optics?.destroy();this.optics=null;
    const root=this.root;root?.removeEventListener('focusin',this.onFocus);root?.removeEventListener('focusout',this.onFocus);root?.removeEventListener('keydown',this.onKey);root?.removeEventListener('keyup',this.onKey);root?.removeEventListener('pointermove',this.onPointer);root?.removeEventListener('pointerover',this.onOver);root?.removeEventListener('pointerout',this.onOut);root?.removeEventListener('pointerdown',this.onDown);window.removeEventListener('pointerup',this.onUp);window.removeEventListener('pointercancel',this.onUp);window.removeEventListener('blur',this.releaseAll);window.removeEventListener('scroll',this.invalidate,true);window.removeEventListener('resize',this.invalidate);document.removeEventListener('visibilitychange',this.onVisibility);
    for(const [el,s] of this.surfaces){this.resetSurface(s);s.liquidLayer.destroy();s.edgeLayer.destroy();this.restoreSurface(s);}if(root){restoreProperties(root,this.rootOriginal);for(const[key,value]of this.rootAttributes)if(value===null)root.removeAttribute(key);else root.setAttribute(key,value)}this.surfaces.clear();this.scopes.clear();this.active.clear();this.listeners.clear();this.root=null;
  }
}
