import {chooseOption} from './choose-option';
import {test,expect} from '@playwright/test';
import {encodeWaveHeight,packWavePixels} from '../src/components/frost-wave';

test('wave textures keep exact neutral height and resolve small settling motion',()=>{
 for(const limit of [1.5,5,12]){
  const heights=new Float32Array([-.002,-.001,0,.001,.002]),pixels=packWavePixels(heights,limit,new Uint8Array(20));
  const decoded=Array.from(heights,(_,i)=>((pixels[i*4]*256+pixels[i*4+1])-32768)/32767*limit);
  expect(decoded[2]).toBe(0);for(let i=0;i<heights.length;i++){expect(Math.abs(decoded[i]-heights[i])).toBeLessThan(.0002);if(i)expect(decoded[i]).toBeGreaterThan(decoded[i-1])}
 }
 expect(encodeWaveHeight(NaN,5)).toBe(32768);expect(encodeWaveHeight(4,0)).toBe(32768);
});

test('DOM liquid shading remains low contrast and returns to a fully clear layer',async({page})=>{
 await page.route('**/wave-shading-harness/',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));await page.goto('/wave-shading-harness/');
 const result=await page.evaluate(async()=>{const path='/src/components/frost-fluid.ts';const{LiquidField,LiquidLayer}=await import(path);const element=document.createElement('div');document.body.append(element);const field=new LiquidField(280,64,123),layer=new LiquidLayer(element);field.impulse(80,30,2);field.step(1/30,5,5);layer.paint(field,3);const context=layer.canvas.getContext('2d')!,pixels=context.getImageData(0,0,280,64).data;let peak=0,count=0;for(let i=3;i<pixels.length;i+=4){peak=Math.max(peak,pixels[i]);if(pixels[i])count++}field.clear();layer.paint(field,3);const idle=context.getImageData(0,0,280,64).data;const clear=idle.every((v:number,i:number)=>i%4!==3||v===0);layer.destroy();return{peak,count,clear}});
 expect(result.count).toBeGreaterThan(0);expect(result.peak).toBeLessThanOrEqual(22);expect(result.clear).toBe(true);
});

test('photographic component optics initialize and leave no stale paint after changing backgrounds',async({page})=>{
 await page.goto('/components/alert-dialog/');await chooseOption(page,"Component preview background","Photography");const button=page.getByRole('button',{name:'Review action',exact:true});await expect(button).toHaveAttribute('data-frost-renderer','webgl');
 await button.click();const dialog=page.getByRole('alertdialog');await expect(dialog).toBeVisible();await dialog.getByRole('button',{name:'Keep it',exact:true}).click();await expect(dialog).not.toBeVisible();
 await page.screenshot({path:'test-results/photographic-curved-frost.png'});
 await chooseOption(page,"Component preview background","Application");await expect(button).toHaveAttribute('data-frost-renderer','css');await expect(page.locator('.collection-preview > .frost-scene-canvas')).toHaveCount(0);expect(await button.evaluate(el=>getComputedStyle(el).backdropFilter)).toContain('blur(');
});
