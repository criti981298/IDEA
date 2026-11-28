import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {server} from './serve.mjs';

const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
await mkdir('artifacts',{recursive:true});
const base='http://localhost:'+(process.env.PORT||4173);
try{
 for(const file of ['index','nosotros','servicios','eventos','galeria','videos','promociones','contacto']){
  await page.goto(`${base}/${file}.html`);await page.locator('h1').waitFor();
  assert.equal(await page.locator('h1').count(),1,file+' has one main heading');
  await page.evaluate(async()=>{await Promise.all([...document.images].map(i=>{i.loading='eager';return i.decode().catch(()=>{});}));});
  assert.equal(await page.locator('img').evaluateAll(imgs=>imgs.filter(i=>!i.complete||!i.naturalWidth).length),0,file+' images load');
  const hrefs=await page.locator('a[href^="/"]').evaluateAll(els=>[...new Set(els.map(e=>e.getAttribute('href')))]);
  for(const href of hrefs)assert.equal((await page.request.get(base+href)).status(),200,href);
  for(const width of [1440,1024,768,390,320]){await page.setViewportSize({width,height:1000});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${file} overflows at ${width}`);}
  await page.setViewportSize({width:1440,height:1000});
 }
 console.log('PASS: 8 pages, images, internal links and five viewport widths.');
 await page.goto(base+'/servicios.html');await page.getByRole('button',{name:'Animación',exact:true}).click();assert.equal(await page.locator('.package-card:visible').count(),1);
 await page.locator('.package-card:visible .button').click();await page.locator('#quote-form').waitFor();assert.equal(await page.locator('select').inputValue(),'Paquete Fiesta');
 await page.locator('[name=name]').fill('María de prueba');await page.locator('[name=phone]').fill('5512345678');await page.locator('input[type=checkbox]').check();await page.getByRole('button',{name:'Preparar mi solicitud'}).click();assert.match(await page.locator('#form-result textarea').inputValue(),/María de prueba/);
 await page.getByRole('link',{name:'Aviso de privacidad'}).click();assert.ok(await page.locator('dialog').isVisible());await page.keyboard.press('Escape');
 console.log('PASS: package selection, quote form, prepared message and privacy modal.');
 await page.goto(base+'/eventos.html');await page.locator('[data-date="2026-12-12"]').click();assert.equal(await page.locator('.event-card:visible').count(),1);await page.locator('.event-card:visible button').click();assert.match(await page.locator('#dialog-content').innerText(),/16:00 a 18:00/);await page.keyboard.press('Escape');await page.locator('#reset-date').click();assert.equal(await page.locator('.event-card:visible').count(),3);await page.locator('[data-date="2026-12-01"]').click();assert.ok(await page.locator('#no-events').isVisible());await page.locator('#next-month').click();assert.match(await page.locator('#month-title').innerText(),/enero de 2027/i);
 console.log('PASS: calendar, event filtering, details, empty state and month navigation.');
 await page.goto(base+'/galeria.html');await page.locator('[data-album]').first().click();await page.locator('#photo-next').click();assert.match(await page.locator('.lightbox-controls p').innerText(),/2 \/ 3/);await page.keyboard.press('Escape');
 await page.goto(base+'/promociones.html');await page.getByRole('button',{name:'Promociones',exact:true}).click();assert.equal(await page.locator('.post-card:visible').count(),1);await page.locator('.post-card:visible button').click();assert.match(await page.locator('#dialog-content').innerText(),/no representa un descuento vigente/);await page.keyboard.press('Escape');
 await page.setViewportSize({width:390,height:844});await page.goto(base);await page.getByRole('button',{name:'Abrir menú'}).click();assert.ok(await page.locator('#main-nav').isVisible());await page.keyboard.press('Escape');assert.ok(!await page.locator('#main-nav').isVisible());
 console.log('PASS: gallery navigation, article filtering, article modal and mobile menu.');
 await page.screenshot({path:'artifacts/inicio-movil.png',fullPage:true});
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:'artifacts/inicio-escritorio.png',fullPage:true});
 assert.deepEqual(errors,[],'No browser errors or failed resources');
 console.log('PASS: no JavaScript errors or failed requests.');
}finally{await browser.close();server.close();}
