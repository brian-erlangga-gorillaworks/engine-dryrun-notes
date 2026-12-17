// Acceptance driver for the running Notes app. It never opens the mock.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const modes = ['search','mutations','recovery','layout'];
const mode = process.argv[2];
if (!modes.includes(mode)) throw Error('Choose '+modes.join(', '));

async function exercise(browser, origin, width) {
  const p = await browser.newPage({viewport:{width,height:900}});
  p.setDefaultTimeout(3000);
  const api = origin+'/api/notes';
  const all = ['Buy milk','Call Sam','MILK again','Write report'];
  const read = async () => (await (await p.request.get(api)).json());
  for (const n of await read()) await p.request.delete(api+'/'+n.id);
  const seed = mode==='layout' ? [...all,'Weekend · '+'long title '.repeat(15)+'end'] : all;
  for (const title of seed) {
    const response = await p.request.post(api,{data:{title}});
    assert.equal(response.status(),201);
  }
  assert.deepEqual((await read()).map(n=>n.title), seed);
  const search = p.getByLabel('Search titles',{exact:true});
  const click = name=>p.getByRole('button',{name,exact:true}).click();
  const visible = text=>p.getByText(text,{exact:true}).first().waitFor();
  const absent = text=>p.getByText(text,{exact:true}).first().waitFor({state:'hidden'});
  const write = async title=>{
    await click('New note');
    await p.getByLabel('Title',{exact:true}).fill(title);
    await click('Add note');
  };
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin);
  await search.waitFor();
  if (mode==='search') {
    await search.fill('   ');await visible('4 notes');
    let slow=false;
    await p.route(/\/api\/notes(?:\/\d+)?(?:\?.*)?$/,async route=>{
      if (new URL(route.request().url()).searchParams.get('q')==='call') {
        slow=true;
        await new Promise(r=>setTimeout(r,900));
      }
      await route.continue().catch(()=>{});
    });
    await search.fill('call');
    await visible('Searching…');
    for(let i=0;!slow && i<40;i++)await p.waitForTimeout(50);
    assert.ok(slow,'Expected a search request');
    await search.fill(' mIlK ');
    await visible('Buy milk'); await visible('MILK again'); await absent('Call Sam');
    await p.waitForTimeout(1000);
    await visible('2 of 4 notes'); await absent('Call Sam');
    await search.fill('zebra');await visible('No matches');
    await search.press('Escape');await visible('Call Sam');await visible('4 notes');
    await search.fill('   ');await visible('Buy milk');
    for (const n of await read()) await p.request.delete(api+'/'+n.id);
    await p.reload();await visible('No notes yet');await click('Create a note');await click('Cancel');
  } else if (mode==='mutations') {
    await search.fill('milk'); await visible('2 of 4 notes');
    await write(' '); await visible('Enter a title.'); await click('Cancel');
    await write('Milk powder'); await visible('Milk powder');
    await write('Book tickets'); await visible('3 of 6 notes');await absent('Book tickets');
    await click('Delete Buy milk');await click('Cancel');await visible('Buy milk');
    for (const title of ['Buy milk','MILK again','Milk powder']) {
      await click('Delete '+title);await click('Delete note');await absent(title);
      assert.equal(await search.inputValue(),'milk');
    }
    await visible('No matches');await click('Clear search');
    await visible('Call Sam');await visible('Book tickets');
    assert.deepEqual((await read()).map(n=>n.title),['Call Sam','Write report','Book tickets']);
    await write('Call Sam');await visible('4 notes');
    const original=await read();
    await p.getByRole('button',{name:'Delete Call Sam',exact:true}).last().click();
    assert.ok(await p.getByRole('button',{name:'Cancel'}).evaluate(e=>e===document.activeElement));
    await click('Delete note');await visible('3 notes');
    assert.deepEqual(await read(),original.slice(0,-1));
  } else if (mode==='recovery') {
    let fail='GET';
    await p.route(/\/api\/notes(?:\/\d+)?(?:\?.*)?$/,async route=>{
      if (route.request().method()!==fail) return route.continue();
      fail=null;
      await route.fulfill({status:503,json:{error:'Test failure'}});
    });
    await search.fill('milk'); await click('Retry');await visible('2 of 4 notes');assert.ok(await search.evaluate(e=>document.activeElement===e));
    fail='POST';await write('milk tea');await visible('Retry');
    assert.equal(await p.getByLabel('Title',{exact:true}).inputValue(),'milk tea');
    await click('Retry');await visible('3 of 5 notes');
    assert.equal((await read()).filter(n=>n.title==='milk tea').length,1);
    fail='DELETE';await click('Delete Buy milk');await click('Delete note');await visible('Retry');
    assert.equal((await read()).length,5);await click('Retry');await visible('2 of 4 notes');assert.ok(await search.evaluate(e=>document.activeElement===e));
    assert.equal(await search.inputValue(),'milk');assert.deepEqual((await read()).map(n=>n.title),[...all.slice(1),'milk tea']);
  } else {
    await visible(seed.at(-1));
    const button=await p.getByRole('button',{name:'Delete '+seed.at(-1),exact:true}).boundingBox();
    assert.ok(button.x>=0 && button.x+button.width<=width);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await p.keyboard.press('/');assert.ok(await search.evaluate(e=>e===document.activeElement));
    await search.pressSequentially('milk');await visible('2 of 5 notes');
    await search.press('Escape');await visible('5 notes');
    await p.keyboard.press('Shift+Tab');await p.keyboard.press('Enter');
    await p.getByRole('dialog').waitFor();await p.keyboard.press('Escape');
    await p.getByRole('dialog').waitFor({state:'hidden'});
  }
  assert.deepEqual(errors,[]);
  await p.close();
}
(async()=>{
  const {server,notes}=await import('../server.mjs');
  const browser=await chromium.launch();
  try {
    server.listen(0,'127.0.0.1');await once(server,'listening');
    for (const width of [390,1440]) {
      notes.length=0;
      await exercise(browser,'http://127.0.0.1:'+server.address().port,width);
      console.log(mode,width,'passed');
    }
  } finally {await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
