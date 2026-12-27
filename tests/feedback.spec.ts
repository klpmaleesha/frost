import {test,expect} from '@playwright/test';

test('notifications keep their own layout and glass paint while stacking and dismissing',async({page})=>{
 await page.setViewportSize({width:796,height:901});await page.goto('/components/toast/');const trigger=page.getByRole('button',{name:'Show notification',exact:true});
 for(let i=0;i<3;i++)await trigger.click();const toasts=page.locator('[data-sonner-toast].av-toast');await expect(toasts).toHaveCount(3);
 for(const toast of await toasts.all()){
  await expect(toast).toBeVisible();expect(await toast.evaluate(el=>getComputedStyle(el).position)).toBe('absolute');
  await expect(toast.locator(':scope > .frost-material-face')).toHaveCount(1);
  expect(await toast.evaluate(el=>getComputedStyle(el,'::before').backgroundImage)).toBe('none');
  await expect.poll(async()=>{const box=(await toast.boundingBox())!;return box.x>=0&&box.x+box.width<=797&&box.y+box.height<=902}).toBe(true);
 }
 await toasts.first().getByRole('button',{name:'Close toast',exact:true}).click();await expect(toasts).toHaveCount(2);
 await toasts.first().getByRole('button',{name:'Undo',exact:true}).click();await expect(page.getByText('Changes restored',{exact:true})).toBeVisible();
 await page.screenshot({path:'test-results/notifications-stacked.png'});
});
