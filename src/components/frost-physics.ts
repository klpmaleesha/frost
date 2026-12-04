/** Pure, deterministic building blocks used by the Frost runtime. Units: px, seconds. */
export interface SpringState { position: number; velocity: number }
export interface SpringConfig { stiffness: number; damping: number; mass: number }
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export function springStep(state: SpringState, target: number, delta: number, config: SpringConfig): SpringState {
  // Closed-form integration avoids instability at small mass / high damping.
  const dt=Number.isFinite(delta)?clamp(delta,0,.064):0,mass=Number.isFinite(config.mass)?Math.max(.05,config.mass):1;
  const stiffness=Number.isFinite(config.stiffness)?Math.max(0,config.stiffness):240,damping=Number.isFinite(config.damping)?Math.max(0,config.damping):26;
  const destination=Number.isFinite(target)?target:0,position=Number.isFinite(state.position)?state.position:destination,velocity=Number.isFinite(state.velocity)?state.velocity:0;
  const y=position-destination,decay=damping/(2*mass),frequency=stiffness/mass,discriminant=decay*decay-frequency;
  if(!dt)return {position,velocity};
  if(discriminant<-.000001){const w=Math.sqrt(-discriminant),e=Math.exp(-decay*dt),c=Math.cos(w*dt),s=Math.sin(w*dt);return {position:destination+e*(y*c+(velocity+decay*y)/w*s),velocity:e*(velocity*c-(decay*velocity+frequency*y)/w*s)}}
  if(discriminant>.000001){const root=Math.sqrt(discriminant),r1=-frequency/(decay+root),r2=-decay-root,a=(velocity-r2*y)/(r1-r2),b=y-a,e1=Math.exp(r1*dt),e2=Math.exp(r2*dt);return {position:destination+a*e1+b*e2,velocity:r1*a*e1+r2*b*e2}}
  const e=Math.exp(-decay*dt),b=velocity+decay*y;return {position:destination+e*(y+b*dt),velocity:e*(velocity-decay*b*dt)};
}
export function resist(distance: number, limit: number, resistance = 1) {
  return Math.tanh(distance / Math.max(1,limit) / Math.max(.1,resistance)) * limit;
}
export interface PointerSample { x: number; y: number; time: number }
export class MotionPredictor {
  private last: PointerSample | null = null;
  velocity = {x:0,y:0};
  acceleration = {x:0,y:0};
  update(sample: PointerSample) {
    if(this.last) {
      const dt=(sample.time-this.last.time)/1000;
      if(dt>.001 && dt<.12) {
        const vx=clamp((sample.x-this.last.x)/dt,-4000,4000);
        const vy=clamp((sample.y-this.last.y)/dt,-4000,4000);
        if(vx*this.velocity.x+vy*this.velocity.y<0){this.velocity={x:0,y:0};this.acceleration={x:0,y:0};}
        this.acceleration.x = clamp((vx-this.velocity.x)/dt,-12000,12000)*.15+this.acceleration.x*.85;
        this.acceleration.y = clamp((vy-this.velocity.y)/dt,-12000,12000)*.15+this.acceleration.y*.85;
        this.velocity.x=this.velocity.x*.65+vx*.35;
        this.velocity.y=this.velocity.y*.65+vy*.35;
      } else { this.velocity={x:0,y:0};this.acceleration={x:0,y:0}; }
    }
    this.last=sample;
  }
  predict(horizonMs=24): PointerSample {
    if(!this.last) return {x:0,y:0,time:0};
    const dt=clamp(horizonMs,0,60)/1000;
    return {x:this.last.x+clamp(this.velocity.x*dt+.5*this.acceleration.x*dt*dt,-70,70),y:this.last.y+clamp(this.velocity.y*dt+.5*this.acceleration.y*dt*dt,-70,70),time:this.last.time+horizonMs};
  }
  reset(){this.last=null;this.velocity={x:0,y:0};this.acceleration={x:0,y:0};}
}
