import {test,expect} from '@playwright/test';

test('internal pages and components change without document reloads',async({page})=>{
 await page.setViewportSize({width:796,height:901});await page.goto('/components/accordion/');
 await page.evaluate(()=>{(window as unknown as {documentMarker:string}).documentMarker='same document'});
 const requests:string[]=[];page.on('request',request=>{if(request.resourceType()==='document')requests.push(request.url())});
 await page.getByRole('button',{name:'Browse components',exact:true}).click();
 const picker=page.getByRole('dialog',{name:'Browse component reference'});await picker.getByLabel('Find a component').fill('tooltip');await picker.getByRole('link',{name:'Tooltip',exact:true}).click();
 await expect(page).toHaveURL(/\/components\/tooltip\//);await expect(page.getByRole('heading',{name:'Tooltip',exact:true})).toBeVisible();await expect(picker).not.toBeVisible();
 await page.goBack();await expect(page.getByRole('heading',{name:'Accordion',exact:true})).toBeVisible();await page.goForward();await expect(page.getByRole('heading',{name:'Tooltip',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Toggle navigation'}).click();await page.getByRole('dialog',{name:'Site navigation'}).getByRole('link',{name:'Documentation',exact:true}).click();await expect(page).toHaveURL(/\/docs\//);await expect(page.getByRole('heading',{name:/Good interfaces/})).toBeVisible();
 await page.getByRole('link',{name:/Installation/}).first().click();await expect(page.locator('.guide-article h1')).toHaveText('Installation');
 expect(requests).toEqual([]);expect(await page.evaluate(()=>(window as unknown as {documentMarker:string}).documentMarker)).toBe('same document');
});

test('reference layout fits tablet widths and the desktop rail has readable groups',async({page})=>{
 for(const width of [320,796,1000,1280]){
  await page.setViewportSize({width,height:901});await page.goto('/components/accordion/');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  const documentBox=await page.locator('.component-document').boundingBox();expect(documentBox!.width).toBeGreaterThan(width===320?270:width===1280?800:width-100);
  await expect(page.getByRole('button',{name:'Browse components',exact:true}))[width<=1000?'toBeVisible':'toBeHidden']();
  if(width===796)await page.screenshot({path:'test-results/reference-tablet-polished.png',fullPage:true});
  if(width===1280){await expect(page.locator('.component-rail-group h2')).toHaveCount(7);await expect(page.getByRole('navigation',{name:'Component library'}).getByRole('link',{name:'Accordion',exact:true})).toBeVisible()}
 }
});

test('glass stays free of perimeter strokes during hover, press and recovery',async({page})=>{
 await page.goto('/playground/material/');const button=page.getByRole('button',{name:'Feel the difference',exact:true});await button.scrollIntoViewIfNeeded();
 const assertShell=async()=>{const state=await button.evaluate(el=>{const css=getComputedStyle(el);return{border:css.borderTopColor,outline:css.outlineStyle,rim:getComputedStyle(el,'::after').display,tap:css.getPropertyValue('-webkit-tap-highlight-color')}});expect(state.border).toBe('rgba(0, 0, 0, 0)');expect(state.outline).toBe('none');expect(state.rim).toBe('none');expect(state.tap).toBe('rgba(0, 0, 0, 0)')};
 await button.hover();await assertShell();const box=(await button.boundingBox())!;await page.mouse.move(box.x+box.width*.3,box.y+box.height*.6);await page.mouse.down();await assertShell();await page.mouse.up();await page.waitForTimeout(120);await assertShell();
 await page.keyboard.press('Tab');await button.focus();await expect(button).toHaveAttribute('data-frost-keyboard','true');expect(await button.evaluate(el=>getComputedStyle(el).outlineStyle)).toBe('solid');
});

test('dark tooltips are readable on hover and keyboard focus',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('frost-theme','dark'));await page.goto('/components/tooltip/');const trigger=page.getByRole('button',{name:'Save to collection',exact:true});
 await trigger.hover();const tooltip=page.getByRole('tooltip');await expect(tooltip).toBeVisible();const shell=page.locator('.av-tooltip');await expect(shell).toHaveAttribute('data-frost','');
 const colors=await shell.evaluate(el=>({foreground:getComputedStyle(el).color,body:getComputedStyle(el,'::before').backgroundColor}));expect(colors.foreground).toBe('rgb(243, 243, 246)');expect(colors.body).not.toBe(colors.foreground);
 await page.screenshot({path:'test-results/tooltip-dark-fixed.png'});await page.mouse.move(0,0);await page.keyboard.press('Tab');await trigger.focus();await expect(tooltip).toBeVisible();await page.keyboard.press('Escape');await expect(tooltip).not.toBeVisible();
});

test('documentation tabs have no perimeter ring and still show keyboard focus',async({page})=>{
 await page.setViewportSize({width:796,height:901});
 await page.addInitScript(()=>localStorage.setItem('frost-theme','dark'));
 await page.goto('/components/input-otp/');
 const source=page.getByRole('tab',{name:'Source',exact:true});
 const readMarker=()=>source.evaluate(el=>{
  const style=getComputedStyle(el),marker=getComputedStyle(el,'::after');
  return {outline:style.outlineStyle,border:style.borderTopColor,marker:marker.content,height:marker.height};
 });
 await source.click();
 await expect(source).toHaveAttribute('aria-selected','true');
 expect(await readMarker()).toMatchObject({outline:'none',border:'rgba(0, 0, 0, 0)',marker:'none'});
 await page.keyboard.press('ArrowLeft');
 await expect(page.getByRole('tab',{name:'Usage',exact:true})).toBeFocused();
 await page.keyboard.press('ArrowRight');
 await expect(source).toBeFocused();
 expect(await readMarker()).toMatchObject({outline:'none',marker:'""',height:'2px'});
});

test('preview controls and message scrollbar use Frost surfaces',async({page})=>{
 await page.setViewportSize({width:619,height:686});
 await page.addInitScript(()=>localStorage.setItem('frost-theme','dark'));
 await page.goto('/components/message-scroller/');
 const trigger=page.getByRole('combobox',{name:'Component preview background',exact:true});
 await expect(trigger).toHaveAttribute('data-frost','');
 expect(await trigger.evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
 await trigger.press('ArrowDown');
 const menu=page.getByRole('listbox');
 await expect(menu).toHaveAttribute('data-frost','');
 await expect(menu.getByRole('option',{name:'Dark',exact:true})).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(trigger).toBeFocused();
 await trigger.click();
 await menu.getByRole('option',{name:'Dark',exact:true}).click();
 await expect(page.locator('.collection-preview')).toHaveClass(/preview-dark/);

 const log=page.getByRole('log');
 const add=page.getByRole('button',{name:'Add a message',exact:true});
 for(let i=0;i<5;i++)await add.click();
 const thumb=page.locator('.demo-message-scroller .av-scroll-thumb');
 await expect(thumb).toBeVisible();
 await expect(thumb).toHaveAttribute('data-frost','');
 await expect.poll(()=>log.evaluate(el=>el.scrollHeight-el.clientHeight-el.scrollTop)).toBeLessThanOrEqual(2);
 await log.press('Home');
 await expect.poll(()=>log.evaluate(el=>el.scrollTop)).toBe(0);
 await add.click();
 await expect.poll(()=>log.evaluate(el=>el.scrollTop)).toBe(0);
 await page.screenshot({path:'test-results/frosted-preview-controls.png'});
});

test('light scenes reset dark inherited tokens and navigation selection remains translucent',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('frost-theme','dark'));await page.setViewportSize({width:796,height:901});await page.goto('/playground/material/');
 await page.getByRole('button',{name:'Plain',exact:true}).click();const stage=page.locator('.stage');await expect(stage).toHaveAttribute('data-theme','light');
 expect(await stage.evaluate(el=>getComputedStyle(el).getPropertyValue('--av-text').trim())).toBe('#202024');
 const button=stage.getByRole('button',{name:'Feel the difference',exact:true});expect(await button.evaluate(el=>getComputedStyle(el).color)).toBe('rgb(32, 32, 36)');
 await page.getByRole('button',{name:'Toggle navigation'}).click();const selected=page.getByRole('dialog',{name:'Site navigation'}).getByRole('link',{name:'Playground',exact:true});
 const alpha=await selected.evaluate(el=>{const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')!;ctx.fillStyle=getComputedStyle(el,'::before').backgroundColor;ctx.fillRect(0,0,1,1);return ctx.getImageData(0,0,1,1).data[3]/255});expect(alpha).toBeGreaterThan(0);expect(alpha).toBeLessThan(.15);
 await page.screenshot({path:'test-results/translucent-navigation-and-light-scene.png'});
});
