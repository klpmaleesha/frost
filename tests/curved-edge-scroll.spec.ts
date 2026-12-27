import {test,expect} from '@playwright/test';
import {edgeShape,edgeSample} from '../src/components/frost-edge';

test('curvature joins corners continuously for small radii, pills and deformed shells',()=>{
 for(const[w,h,r]of[[280,48,12],[280,48,1000],[18,18,5],[460,360,24]]){
  const shape=edgeShape(w,h,r);for(let x=1;x<w;x+=2)for(const y of [1.5,h-1.5]){const a=edgeSample(x,y,shape,4);expect([a.distance,a.nx,a.ny,a.nz,a.weight].every(Number.isFinite)).toBe(true);expect(Math.hypot(a.nx,a.ny,a.nz)).toBeCloseTo(1,5)}
  const a=edgeSample(w/2-.001,2,shape,4),b=edgeSample(w/2+.001,2,shape,4);expect(Math.abs(a.distance-b.distance)).toBeLessThan(.002);expect(Math.abs(a.nz-b.nz)).toBeLessThan(.002);
  const flex=edgeShape(w,h,r,[1,-1,.8],[.1,-.1,.2,-.2]);expect(new Set(flex.corners).size).toBeGreaterThan(1);
 }
});

test('the shared edge has resting depth, local contact and stable targets',async({page})=>{
 await page.goto('/playground/material/');const button=page.getByRole('button',{name:'Feel the difference',exact:true});await button.scrollIntoViewIfNeeded();await page.mouse.move(0,0);await page.waitForTimeout(1100);const canvas=button.locator(':scope > .frost-edge-canvas');await expect(canvas).toHaveCount(1);
 const read=()=>canvas.evaluate((el:HTMLCanvasElement)=>{const pixels=el.getContext('2d')!.getImageData(0,0,el.width,el.height).data;let top=0,bottom=0;for(let i=3;i<pixels.length;i+=4){const y=Math.floor((i/4)/el.width);if(y<el.height/2)top+=pixels[i];else bottom+=pixels[i]}return{top,bottom}});
 const rest=await read();expect(rest.top+rest.bottom).toBeGreaterThan(0);const box=(await button.boundingBox())!;await page.mouse.move(box.x+box.width/2,box.y+2,{steps:10});await page.waitForTimeout(180);const contact=await read();expect(contact.top).toBeGreaterThan(rest.top);expect(Math.abs(contact.bottom-rest.bottom)).toBeLessThan(contact.top-rest.top);expect(await button.boundingBox()).toEqual(box);
 await page.screenshot({path:'test-results/curved-edge-contact.png'});
});

test('liquid page scrollbar supports precise keys and captured dragging',async({page})=>{
 await page.setViewportSize({width:796,height:901});await page.goto('/docs/installation/');const bar=page.getByRole('scrollbar',{name:'Page scroll',exact:true});await expect(bar).toBeVisible();await bar.focus();await page.keyboard.press('End');await expect(bar).toHaveAttribute('aria-valuenow','100');await page.keyboard.press('Home');await expect(bar).toHaveAttribute('aria-valuenow','0');
 const box=(await bar.boundingBox())!;await page.mouse.move(box.x+box.width/2,box.y+10);await page.mouse.down();await page.mouse.move(box.x+box.width/2,box.y+130,{steps:12});await page.mouse.up();expect(await page.evaluate(()=>scrollY)).toBeGreaterThan(50);expect(await bar.getAttribute('aria-valuenow')).not.toBe('0');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'test-results/liquid-document-scrollbar.png'});
});
