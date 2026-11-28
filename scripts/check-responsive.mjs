import {chromium,webkit} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';

// Usa el servidor local en ejecución. Prueba diseño, vectores y flujos táctiles.
const base='http://localhost:'+(process.env.PORT||4173);
await mkdir('artifacts',{recursive:true});
for(const engine of [chromium,webkit]){
 const browser=await engine.launch();
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 try{
  for(const file of ['index','nosotros','servicios','eventos','galeria','videos','promociones','contacto']){
   await page.goto(`${base}/${file}.html`);await page.locator('h1').waitFor();await page.evaluate(()=>document.fonts.ready);
   assert.ok(await page.evaluate(()=>document.fonts.check('400 16px "DM Sans"')&&document.fonts.check('italic 400 16px Lora')),'Local fonts loaded');
   assert.equal(await page.locator('svg.icon:not([aria-hidden="true"])').count(),0,'Decorative vectors are hidden from assistive technology');
   assert.ok(!await page.locator('body').evaluate(e=>/[↗→←☰×♡✧✦✳✿☆♧☀☏✉⌖◷▷●]/u.test(e.textContent)),'Icons do not use system glyphs');
   for(const width of [320,360,390,430,600,768,900,1024,1280,1440]){
    await page.setViewportSize({width,height:900});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${engine.name()} ${file} overflow at ${width}`);
   }
   await page.setViewportSize({width:390,height:844});
   await page.getByRole('button',{name:'Abrir menú'}).tap();
   assert.equal(await page.locator('.menu-toggle').getAttribute('aria-expanded'),'true');
   assert.ok(await page.locator('#main-nav').isVisible());
   await page.getByRole('button',{name:'Abrir menú'}).tap();
   if(file==='contacto')assert.ok(await page.locator('input[name=name]').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=16));
  }
  console.log(`PASS ${engine.name()}: 8 páginas × 10 anchos, fuentes locales, SVG y menú táctil.`);
  await page.goto(base+'/eventos.html');await page.locator('[data-date="2026-12-12"]').tap();
  assert.equal(await page.locator('.event-card:visible').count(),1);
  await page.locator('.event-card:visible button').tap();assert.ok(await page.locator('dialog').isVisible());
  assert.ok(await page.locator('dialog').evaluate(e=>e.scrollWidth<=e.clientWidth));await page.locator('.dialog-close').tap();
  await page.goto(base+'/galeria.html');await page.locator('[data-album]').first().tap();await page.locator('#photo-next').tap();
  assert.match(await page.locator('.lightbox-controls p').innerText(),/2 \/ 3/);await page.locator('.dialog-close').tap();
  await page.goto(base+'/contacto.html?paquete=Paquete%20Fiesta');await page.locator('input[name=name]').fill('Prueba móvil');
  await page.locator('input[name=phone]').fill('5512345678');await page.locator('input[type=checkbox]').check();
  await page.getByRole('button',{name:'Preparar mi solicitud'}).tap();assert.match(await page.locator('#form-result textarea').inputValue(),/Paquete Fiesta/);
  await page.screenshot({path:`artifacts/contacto-${engine.name()}.png`,scale:'css'});
  await page.goto(base);await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:`artifacts/movil-${engine.name()}.png`,scale:'css'});
  await page.locator('.service-grid').first().scrollIntoViewIfNeeded();await page.screenshot({path:`artifacts/servicios-${engine.name()}.png`,scale:'css'});
  assert.deepEqual(errors,[]);
  console.log(`PASS ${engine.name()}: calendario, detalles, galería y cotización mediante controles táctiles; sin errores.`);
 }finally{await browser.close();}
}
