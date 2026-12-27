/** Two-channel signed height encoding keeps the resting surface exactly neutral. */
export function encodeWaveHeight(value:number,limit:number){
 if(!Number.isFinite(value)||!Number.isFinite(limit)||limit<=0)return 32768;
 return 32768+Math.round(Math.max(-1,Math.min(1,value/limit))*32767);
}
export function packWavePixels(heights:ArrayLike<number>|undefined,limit:number,pixels:Uint8Array){
 for(let i=0;i<pixels.length/4;i++){
  const value=encodeWaveHeight(heights?.[i]??0,limit);
  pixels[i*4]=value>>>8;pixels[i*4+1]=value&255;pixels[i*4+2]=0;pixels[i*4+3]=255;
 }
 return pixels;
}
