const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const file=pathToFileURL(path.join(__dirname,'index.html')).href;

(async()=>{
 const browser=await chromium.launch();
 try {
  for(const width of [390,1440]){
   const p=await browser.newPage({viewport:{width,height:900}});
   p.setDefaultTimeout(4000);
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
   const open=(params='')=>p.goto(file+'?'+params);
   const click=name=>p.getByRole('button',{name,exact:true}).click();
   const field=p.getByLabel('Search titles',{exact:true});
   const count=text=>p.locator('#count').getByText(text,{exact:true}).waitFor();
   const list=()=>p.locator('li span').allTextContents();
   const all=['Buy milk','Call Sam','MILK again','Write report'];
   const search=async(q,n)=>{await field.fill(q);await count(n)};
   const enter=async title=>{await click('New note');await p.getByLabel('Title',{exact:true}).fill(title);await click('Add note')};
   await open();
   assert.deepEqual(await list(),all);
   await p.keyboard.press('/');assert.ok(await field.evaluate(e=>e===document.activeElement));
   await field.pressSequentially('mIlK',{delay:50});
   await count('2 of 4 notes');
   assert.deepEqual(await list(),[all[0],all[2]]);
   assert.equal(await p.locator('mark').count(),2);
   await p.screenshot({path:path.join(__dirname,'proof','search-'+width+'.png')});
   await search('zebra','0 of 4 notes');await click('Show all notes');
   assert.deepEqual(await list(),all);
   await search('   ','4 notes');await search('milk','2 of 4 notes');
   await field.press('Escape');assert.equal(await field.inputValue(),'');
   await search('milk','2 of 4 notes');
   await enter(' ');await p.getByText('Enter a title.').waitFor();await click('Cancel');
   await enter('Milk powder');await count('3 of 5 notes');
   await enter('Book tickets');await count('3 of 6 notes');
   assert.equal(await field.inputValue(),'milk');
   assert.deepEqual(await list(),[all[0],all[2],'Milk powder']);
   await click('Show all');assert.deepEqual(await list(),[...all,'Milk powder','Book tickets']);
   await open();await search('milk','2 of 4 notes');
   await click('Delete Buy milk');await click('Cancel');assert.equal((await list()).length,2);
   await click('Delete Buy milk');await click('Delete note');
   assert.deepEqual(await list(),[all[2]]);
   assert.equal(await field.inputValue(),'milk');
   await click('Delete MILK again');await click('Delete note');await count('0 of 2 notes');
   await click('Clear search');assert.deepEqual(await list(),['Call Sam','Write report']);
   await open('state=empty');await click('Create a note');
   await p.getByLabel('Title',{exact:true}).fill('First');await click('Add note');await count('1 note');
   await open('fail=search');await field.fill('milk');await click('Retry');await count('2 of 4 notes');
   assert.equal(await field.inputValue(),'milk');
   await open('fail=add');await search('milk','2 of 4 notes');await enter('milk tea');
   assert.equal(await p.locator('#title').inputValue(),'milk tea');await click('Retry');await count('3 of 5 notes');
   await open('fail=delete');await search('milk','2 of 4 notes');
   await click('Delete Buy milk');await click('Delete note');await click('Retry');
   assert.deepEqual(await list(),[all[2]]);
   await open('fail=slow');await field.fill('milk');await p.locator('.placeholder').first().waitFor();
   await search('sam','1 of 4 notes');await p.waitForTimeout(950);assert.deepEqual(await list(),['Call Sam']);
   await open('state=worst');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.deepEqual(errors,[]);
   console.log(width,'px passed. Search, clear, create, cancel, delete, retry, stale response, layout and console.');
   await p.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
