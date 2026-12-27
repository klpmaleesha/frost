import {chooseOption} from './choose-option';
import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {springStep} from '../src/components/frost-physics';
import {normalizeFrostConfig} from '../src/components/frost-engine';

test('mobile site navigation exposes every link, dismisses and restores focus',async({page})=>{
 for(const width of [320,390,616,820]){
  await page.setViewportSize({width,height:893});await page.goto('/');const trigger=page.getByRole('button',{name:'Toggle navigation'});await trigger.click();
  const menu=page.getByRole('dialog',{name:'Site navigation'});await expect(menu).toBeVisible();await expect(menu.getByRole('link')).toHaveCount(4);
  for(const link of await menu.getByRole('link').all())await expect(link).toBeInViewport();
  await page.keyboard.press('Escape');await expect(menu).not.toBeVisible();await expect(trigger).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
 await page.getByRole('button',{name:'Toggle navigation'}).click();await page.setViewportSize({width:1200,height:893});await expect(page.getByRole('dialog',{name:'Site navigation'})).not.toBeVisible();await expect(page.getByRole('navigation',{name:'Main navigation'})).toBeVisible();
});

test('mobile handbook picker keeps the article visible and every guide reachable',async({page})=>{
 await page.setViewportSize({width:616,height:893});await page.goto('/docs/introduction/');const aside=page.locator('.docs-sidebar');expect((await aside.boundingBox())!.height).toBeLessThan(100);
 const article=await page.locator('.guide-article').boundingBox(),navigation=await aside.boundingBox();expect(navigation!.y+navigation!.height).toBeLessThanOrEqual(article!.y);
 const title=page.locator('.guide-article h1');await expect(title).toBeInViewport();expect((await title.boundingBox())!.y).toBeLessThan(350);
 await page.getByRole('button',{name:'Guide navigation'}).click();const menu=page.getByRole('dialog',{name:'Documentation guides'});await expect(menu).toBeVisible();await expect(menu.getByRole('link')).toHaveCount(16);
 const last=menu.getByRole('link').last(),href=await last.getAttribute('href');await last.scrollIntoViewIfNeeded();await last.click();await expect(page).toHaveURL(new RegExp(href!.replace(/\/$/,'')));await expect(page.locator('.guide-article h1')).toBeInViewport();
 await page.screenshot({path:'test-results/docs-mobile-navigation-fixed.png'});
});

test('mobile component picker searches, navigates, and supports the keyboard shortcut',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/components/accordion/');await expect(page.getByRole('heading',{name:'Accordion',exact:true})).toBeInViewport();await expect(page.locator('.component-navigation')).not.toBeVisible();
 const trigger=page.getByRole('button',{name:'Browse components',exact:true});await trigger.click();const menu=page.getByRole('dialog',{name:'Browse component reference'});await menu.getByLabel('Find a component').fill('dialog');await expect(menu.getByRole('link')).toHaveCount(2);await menu.getByRole('link',{name:'Dialog',exact:true}).click();await expect(page).toHaveURL(/\/components\/dialog\//);
 await expect(page.getByRole('heading',{name:'Dialog',exact:true})).toBeVisible();await page.keyboard.press('Control+k');await expect(page.getByRole('dialog',{name:'Browse component reference'})).toBeVisible();await expect(page.getByLabel('Find a component')).toBeFocused();await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'Browse components',exact:true})).toBeFocused();
 await page.screenshot({path:'test-results/component-picker-mobile-fixed.png'});
});

test('the animated DOM material really diffuses a fine pattern, rather than only declaring blur',async({page})=>{
 await page.route('**/__audit/blur/',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><html><head><link rel="stylesheet" href="/src/components/styles.css"><link rel="stylesheet" href="/src/components/material.css"><style>body{margin:0}.pattern{position:relative;width:330px;height:130px;background:repeating-linear-gradient(90deg,#000 0 2px,#fff 2px 4px)}.sample.av-popover-content{position:absolute;top:10px;width:140px;min-width:0;height:100px;padding:0;border-radius:12px}#glass{left:10px}#reference{left:175px;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}</style></head><body><div class="pattern" data-frost-optics="off"><div id="glass" class="sample av-popover-content" data-state="open"></div><div id="reference" class="sample av-popover-content" data-state="open"></div></div></body></html>`}));
 await page.goto('/__audit/blur/');await page.evaluate(async()=>{const source='/src/components/frost-engine.ts';const{FrostEngine}=await import(source);new FrostEngine({liquid:false,maxDeformation:0}).mount()});await page.waitForTimeout(650);
 const png=(await page.screenshot({path:'test-results/actual-frost-diffusion.png'})).toString('base64');
 const variance=await page.evaluate(async encoded=>{const image=new Image();image.src='data:image/png;base64,'+encoded;await image.decode();const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d')!;ctx.drawImage(image,0,0);const values=(x:number)=>{const pixels=ctx.getImageData(x,58,100,1).data;const samples=Array.from({length:100},(_,i)=>pixels[i*4]),mean=samples.reduce((a,b)=>a+b)/100;return samples.reduce((sum,v)=>sum+(v-mean)**2,0)/100};return {glass:values(30),reference:values(195)}},png);
 await writeFile('verification/current-audit/diffusion.json',JSON.stringify(variance,null,2));expect(variance.reference).toBeGreaterThan(100);expect(variance.glass).toBeLessThan(variance.reference*.2);
});

test('blocked graphics and unsupported backdrop effects retain a readable fallback',async({browser})=>{
 for(const unsupported of [false,true]){
  const context=await browser.newContext();await context.addInitScript(unsupported=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,...args:Parameters<typeof original>){if(String(args[0]).startsWith('webgl'))throw new DOMException('Graphics disabled','SecurityError');return original.apply(this,args)} as typeof original;if(unsupported){const supports=CSS.supports.bind(CSS);CSS.supports=((...args:string[])=>args.some(v=>v.includes('backdrop-filter'))?false:supports(...args as [string,string])) as typeof CSS.supports}},unsupported);
  const page=await context.newPage();const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/playground/liquid/');const button=page.getByRole('button',{name:'Press the glass',exact:true});await expect(button).toHaveAttribute('data-frost-renderer','css');
  if(unsupported){await expect(button).toHaveAttribute('data-frost-compositor','solid');expect(await button.evaluate(el=>getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)')}else expect(await button.evaluate(el=>getComputedStyle(el).backdropFilter)).toContain('blur(');
  await button.click();await expect(page.locator('.liquid-count')).toHaveText('1 contacts');expect(errors).toEqual([]);await context.close();
 }
});

test('invalid material configuration cannot create non-finite physics or shader settings',()=>{
 const config=normalizeFrostConfig({mass:0,stiffness:Infinity,blur:NaN,liquidStrength:1e20,damping:-4,maxDeformation:-99,lighting:{direction:[NaN,0,0],intensity:Infinity}});
 expect(config.mass).toBe(.05);expect(config.stiffness).toBe(240);expect(config.blur).toBe(24);expect(config.liquidStrength).toBe(2);expect(config.damping).toBe(1);expect(config.maxDeformation).toBe(0);expect(config.lighting.direction!.every(Number.isFinite)).toBe(true);expect(Number.isFinite(config.lighting.intensity)).toBe(true);
});

test('checkbox marks retain selected contrast in both themes and enhanced scenes',async({page})=>{
 await page.goto('/examples/dashboard/');
 for(const dark of [false,true]){if(dark)await page.getByRole('button',{name:'Switch to dark theme',exact:true}).click();const checkbox=page.getByRole('checkbox',{name:'Refine the material',exact:true});await expect(checkbox).toBeChecked();await expect(checkbox.locator('.av-checkbox-check')).toBeVisible();const contrast=await checkbox.evaluate(el=>{const canvas=document.createElement('canvas');canvas.width=1;canvas.height=1;const ctx=canvas.getContext('2d')!;const luminance=(color:string)=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);const rgb=ctx.getImageData(0,0,1,1).data;const values=[...rgb].slice(0,3).map(c=>{const n=c/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4});return values[0]*.2126+values[1]*.7152+values[2]*.0722};const foreground=luminance(getComputedStyle(el).color),background=luminance(getComputedStyle(el,'::before').backgroundColor);return(Math.max(foreground,background)+.05)/(Math.min(foreground,background)+.05)});expect(contrast).toBeGreaterThan(4.5)}
 await page.screenshot({path:'test-results/dashboard-checkbox-contrast.png'});
});

test('disabled links, mixed checkboxes, auxiliary buttons, and carousel typing stay precise',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:/A softer surface/})).toBeVisible();await page.evaluate(async()=>{const fixture='/tests/fixtures/controls.tsx';await import(fixture)});
 const mixed=page.getByRole('checkbox',{name:'Mixed checkbox'});await expect(mixed).toHaveAttribute('aria-checked','mixed');await expect(mixed.locator('.av-checkbox-mixed')).toBeVisible();await mixed.click();await expect(mixed).toBeChecked();await expect(mixed.locator('.av-checkbox-check')).toBeVisible();
 const disabled=page.getByRole('link',{name:'Disabled link'});await disabled.dispatchEvent('click');await expect(page.getByLabel('Disabled activations')).toHaveText('0');expect(new URL(page.url()).hash).toBe('');
 await page.getByRole('button',{name:'Auxiliary action'}).click();await page.getByRole('button',{name:'Name',exact:true}).click();await expect(page.getByLabel('Form submissions')).toHaveText('0');await expect(page.getByText('2 results · Page 1 of 2')).toBeVisible();
 const input=page.getByLabel('Carousel text');await input.focus();await input.evaluate((el:HTMLInputElement)=>el.setSelectionRange(3,3));const slide=page.locator('.av-carousel-content'),before=await slide.boundingBox();await input.press('ArrowLeft');expect(await input.evaluate((el:HTMLInputElement)=>el.selectionStart)).toBe(2);expect(await slide.boundingBox()).toEqual(before);
 const pressure=page.getByRole('button',{name:'Keyboard pressure'});await pressure.focus();await page.keyboard.down('Space');await page.waitForTimeout(120);await page.keyboard.press('Tab');await page.keyboard.up('Space');await expect.poll(()=>pressure.evaluate(el=>parseFloat((el as HTMLElement).style.getPropertyValue('--frost-pressure')||'0')),{timeout:4000}).toBeLessThan(.01);
 await expect(page.getByRole('checkbox',{name:'Optical checkbox'})).toHaveAttribute('data-frost-renderer','css');await expect(page.getByRole('button',{name:'Primary optical action'})).toHaveAttribute('data-frost-renderer','css');
});

test('failed photographs retain DOM frost and stale failures cannot replace a new grid',async({page})=>{
 await page.route('**/material-landscape.jpg',route=>route.fulfill({status:404,body:''}));await page.goto('/playground/liquid/');await chooseOption(page,"Liquid background","Photography");const surface=page.locator('.liquid-main-button');await expect(surface).toHaveAttribute('data-frost-renderer','css');await page.getByRole('button',{name:'Switch to dark theme',exact:true}).click();await expect(surface).toHaveAttribute('data-frost-renderer','css');expect(await surface.evaluate(el=>getComputedStyle(el).backdropFilter)).toContain('blur(');await chooseOption(page,'Liquid background','Fine grid');await expect(surface).toHaveAttribute('data-frost-renderer','webgl');
});

test('spring settings remain finite at small mass and extreme damping across frame rates',()=>{for(const config of [{stiffness:1200,damping:150,mass:.05},{stiffness:1200,damping:1,mass:.05},{stiffness:0,damping:0,mass:1}]){const results=[];for(const hz of [30,60,120]){let state={position:0,velocity:2};for(let frame=0;frame<hz*2;frame++){state=springStep(state,1,1/hz,config);expect(Number.isFinite(state.position)&&Number.isFinite(state.velocity)).toBe(true)}results.push(state.position)}expect(Math.max(...results)-Math.min(...results)).toBeLessThan(.000001)}});
