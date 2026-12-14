const assert=require('node:assert/strict');
const {chromium}=require('C:/Users/ryoji/AppData/Local/npm-cache/_npx/c61c9351a0dbcfa7/node_modules/playwright');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const c=await b.newContext({viewport:{width:1280,height:900}}),a=await c.newPage(),f=await c.newPage(),u='http://127.0.0.1:4175';
for(const p of [a,f])p.on('pageerror',e=>console.error(e));
const grants=()=>a.evaluate(()=>JSON.parse(localStorage.getItem('care-dao-demo-v1-care20')||'null')?.grants);
await a.goto(u+'/admin');await a.getByRole('heading',{name:'登録者・世帯'}).waitFor();await a.goto(u+'/admin/points');await a.getByRole('heading',{name:'23件'}).waitFor();await a.reload();await a.getByRole('heading',{name:'23件'}).waitFor();await a.goto(u+'/admin/reviews?event=XE005');await a.getByRole('heading',{name:'送迎車の手配'}).waitFor();assert.equal(await a.locator('.care-panel .record').count(),2);assert.equal(await a.getByText('小川 直人 · 支援 +1',{exact:true}).count(),1);await a.goto(u+'/admin');await a.locator('#roster-search').fill('小川花');await a.getByRole('link',{name:/小川 花/}).first().click();
await a.getByRole('link',{name:'千代さんと飾る写真を選んだ'}).click();await a.getByRole('button',{name:'花さんの支援として記録する'}).evaluate(button=>{button.click();button.click();});
await a.getByText('小川 花 · 支援 +1',{exact:true}).waitFor();await a.locator('[data-care-thanks] textarea').fill('一緒に写真を選んでくれてありがとう。');
await a.getByRole('button',{name:'花さんにお礼を送る'}).evaluate(button=>{button.click();button.click();});await a.getByText('小川 花 · 感謝 +1').waitFor();
assert.equal((await grants()).length,25);assert.equal(await a.locator('select[name=recipient] option[value=XF03]').evaluate(option=>option.disabled),true);assert.equal((await grants()).length,25);
await f.goto(u+'/family/thanks');await f.locator('.demo-tools summary').click();await f.locator('#person').selectOption('XF03');await f.getByText('感謝 +1',{exact:true}).waitFor();await f.getByText('支援 +1',{exact:true}).waitFor();
await a.reload();await a.getByText('小川 花 · 感謝 +1').waitFor();
const confirmed=await grants();
assert.equal(confirmed.filter(g=>!g.kind||g.kind==='支援').length,24);
assert.equal(confirmed.filter(g=>g.kind==='感謝').length,1);
await f.goto(u+'/family');await f.getByRole('link',{name:/さんからねぎらい/}).click();
await f.getByText('感謝 +1',{exact:true}).waitFor();
await f.goto(u+'/family/chat');await f.locator('#chat-text').fill('来週の送迎時刻を教えてください');
await f.getByRole('button',{name:'送る',exact:true}).click();await f.getByText('来週の送迎時刻を教えてください',{exact:true}).waitFor();
await a.goto(u+'/admin/households?id=XH01&person=XF03&view=shared');
const incoming=a.locator('.record').filter({hasText:'来週の送迎時刻を教えてください'});
a.once('dialog',dialog=>dialog.accept('午前9時のお迎えです'));
await incoming.locator('[data-reply]').click();
await f.getByText('午前9時のお迎えです',{exact:true}).waitFor();
await f.goto(u+'/family/diary');await f.locator('.demo-tools summary').click();await f.locator('#person').selectOption('XF08');
await f.getByText(/菊の名前を聞きたい/).waitFor();assert.equal(await f.locator('.diary-stream audio, .diary-stream video').count(),0);
for(const route of ['/admin/households?id=XH02','/admin/households?id=XH02&person=XF08&view=shared','/admin/reviews?event=XE014']){
  await a.goto(u+route);await a.locator('.adminmain h1').first().waitFor();
  assert.doesNotMatch(await a.locator('.adminmain').innerText(),/菊の名前を聞きたい|週末の覚え書き/);
}
await f.locator('.demo-tools summary').click();await f.locator('#person').selectOption('XF03');
const before=await grants();await a.goto(u+'/admin/rules');await a.locator('input[value=report]').check();await a.getByText(/玲奈さんに報告/).waitFor();await a.locator('input[value=support]').check();assert.equal(await a.locator('#report-estimate').isVisible(),false);assert.deepEqual(await grants(),before);
await f.goto(u+'/family/diary');await f.getByRole('button',{name:'最初の日記を書く'}).click();await f.getByRole('button',{name:'ファイル',exact:true}).click();await f.locator('#file').setInputFiles({name:'音声テスト.wav',mimeType:'audio/wav',buffer:Buffer.from('UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==','base64')});await f.locator('.diary-sheet audio').waitFor();await f.getByRole('button',{name:'文字',exact:true}).click();await f.locator('#text').fill('テスト私的日記');
await f.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='care-dao-demo-v1-care20'){Storage.prototype.setItem=original;throw new DOMException('test','QuotaExceededError')}return original.call(this,key,value)}});
await f.getByRole('button',{name:'日記に保存'}).click();
await f.getByText(/入力内容を保持しています/).waitFor();
assert.equal((await grants()).length,25);
await f.getByRole('button',{name:'日記に保存'}).click();await f.getByRole('link',{name:'テスト私的日記'}).click();await f.getByRole('link',{name:'この日記から報告'}).click();
await a.goto(u+'/admin/points');await a.getByRole('heading',{name:'25件'}).waitFor();await f.getByRole('button',{name:'報告を送る'}).click();await f.getByRole('heading',{name:'報告を送りました'}).waitFor();
await a.getByRole('heading',{name:'26件'}).waitFor();await f.goto(u+'/family/diary');await f.getByRole('link',{name:'テスト私的日記'}).first().click();await f.getByText('本文を編集').click();await f.locator('[data-diary-edit] textarea').fill('共有後の私的な追記');await f.getByRole('button',{name:'変更を保存'}).click();await f.getByText(/共有後の私的な追記/).first().waitFor();await a.goto(u+'/admin/points');await a.getByRole('link',{name:/日記から報告/}).click();await a.getByText('テスト私的日記',{exact:true}).first().waitFor();assert.equal(await a.getByText('共有後の私的な追記',{exact:true}).count(),0);
await a.goto(u+'/admin/points?grant=XG001');await a.getByText('受取人を訂正').click();await a.locator('[data-care-correct] select').selectOption('XF04');await a.locator('[data-care-correct] textarea').fill('担当者を再確認');await a.getByRole('button',{name:'訂正を確定'}).click();await a.getByRole('heading',{name:'訂正履歴'}).waitFor();await a.getByRole('link',{name:'付与履歴へ戻る'}).click();await a.getByRole('heading',{name:'28件'}).waitFor();
for(const width of [768,1280,1440]){await a.setViewportSize({width,height:900});await a.goto(u+'/admin');await a.getByRole('heading',{name:'登録者・世帯'}).waitFor();assert.equal(await a.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
for(const width of [360,388,390]){await f.setViewportSize({width,height:614});await f.goto(u+'/family');await f.getByRole('button',{name:/日記を残す/}).waitFor();assert.ok(await f.evaluate(()=>[...document.querySelectorAll('.home-quick > *')].every(el=>el.getBoundingClientRect().bottom<document.querySelector('.family-bottom').getBoundingClientRect().top)));assert.equal(await f.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
await f.goto(u+'/family/report');await f.getByRole('button',{name:/音声を録る/}).click();
await f.evaluate(()=>{navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('test','NotAllowedError'))});
await f.getByRole('button',{name:'録音開始'}).click();await f.getByText(/録音を開始できませんでした/).waitFor();
await f.getByRole('link',{name:'前の画面へ戻る',exact:true}).click();
await f.getByRole('button',{name:/文字で書く/}).click();await f.locator('#text').fill('録音できない場合の文字入力');
await f.goto(u+'/family');await f.getByRole('link',{name:/報告する/}).waitFor();
await f.setViewportSize({width:388,height:614});await f.addStyleTag({content:'html{font-size:200%} .family{font-size:2em}'});assert.equal(await f.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
console.log('支援・感謝・試算・日記共有・訂正・6画面幅 OK');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

