const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const base=process.env.CARE_DAO_URL||'http://127.0.0.1:4175', folder='docs/visit-checks';
fs.mkdirSync(folder,{recursive:true});
(async()=>{
const browser=await chromium.launch({channel:process.env.CARE_DAO_BROWSER||'msedge'});
try{
const ctx=await browser.newContext({viewport:{width:1280,height:900}});
const a=await ctx.newPage(),f=await ctx.newPage(),errors=[];
for(const p of [a,f]){p.setDefaultTimeout(6000);p.on('pageerror',e=>errors.push(e.message))}
const go=async(p,path)=>{await p.goto(base+path);await p.locator('.adminmain,.family-shell').first().waitFor()};
const saved=()=>a.evaluate(()=>JSON.stringify({...localStorage}));
const shoot=async(p,id)=>{
 await p.bringToFront();await p.evaluate(()=>document.fonts.ready);
 if(id==='thanks')await p.setViewportSize({width:388,height:1700});
 await p.screenshot({path:folder+'/'+id+'.png',timeout:30000,fullPage:id!=='home'});
 const extra=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 assert.equal(extra,0,id+' 横はみ出し '+extra);
};
const member=async who=>{await f.locator('.demo-tools summary').click();await f.selectOption('#person',who)};
const event=id=>go(a,'/admin/reviews?event='+id);
await f.setViewportSize({width:388,height:614});
await go(f,'/family');await member('XF03');await shoot(f,'home');
await event('XE007');await shoot(a,'photo');
await a.click('[data-care-support]');await a.getByText(/支援 24件.*感謝 0件/).waitFor();
await a.fill('[data-care-thanks] textarea','千代さんと写真を選んでくれてありがとう。');
await a.click('[data-send-thanks]');await a.getByText(/支援 24件.*感謝 1件/).waitFor();
await go(f,'/family/thanks');await f.getByText('その後の様子はまだ届いていません').waitFor();
const follow='千代さんが写真を見ながら家族の話をしていた';
async function visit(text,scope,outcome){
 await a.getByText('訪問時の様子を追記する').click();
 const form=a.locator('[data-visit=visit]');
 await form.locator('textarea').fill(text);
 await form.locator('[name=share]').selectOption(scope);
 await form.locator('[name=outcome]').selectOption(outcome);
 await form.locator('button').evaluate(b=>{b.click();b.click()});
 await a.getByText(text,{exact:true}).first().waitFor();
}
await visit('職員だけで確認するメモ','team','悪化');
await a.getByText('再確認が必要です',{exact:true}).waitFor();
await visit(follow,'actor','変化なし');
await f.getByText(follow).waitFor();await f.reload();await f.getByText(follow).waitFor();
assert.equal(await f.getByText(follow).count(),1);
assert.doesNotMatch(await f.locator('body').innerText(),/職員だけで/);
await shoot(f,'thanks');await shoot(a,'visits');
await member('XF01');assert.doesNotMatch(await f.locator('body').innerText(),/家族の話をしていた/);
const before=await saved();
await a.getByText(/条件を変えて試す/).click();await a.fill('#trial input[type=date]','2026-11-26');
await a.locator('#trial-result').getByText('その後の様子はまだ届いていません').waitFor();
assert.doesNotMatch(await a.locator('#trial-result').innerText(),/家族の話をしていた/);
await event('XE020');await a.getByText(/条件を変えて試す/).click();
await a.check('input[value=report]');await a.getByText(/玲奈さんに報告/).waitFor();
for(const width of [1280,390,360]){
 await a.setViewportSize({width,height:width===1280?900:680});await shoot(a,'trial-'+width);
}
await a.getByText('試算を閉じて記録に戻る').click();await a.reload();
await a.getByText('拡大鏡を置いた人を確認する').waitFor();
assert.equal(await saved(),before);
await a.getByText('拡大鏡を置いた人を確認する').click();
await a.selectOption('[name=actor]','XF09');
await a.fill('[data-visit=identify] textarea','訪問時に香織さん本人に確認');
await a.click('[data-visit=identify] button');await a.getByText('森 香織 · 支援 +1').waitFor();
await a.getByText(/条件を変えて試す/).click();await a.check('input[value=report]');
await a.getByText('香織さんの支援').waitFor();await shoot(a,'identified');
await a.goBack();await a.getByText('森 香織 · 支援 +1').waitFor();
await go(f,'/family/diary');await member('XF08');
await f.locator('.diary-timeline-entry').filter({hasText:'菊の名前を聞きたい'}).locator('a').first().click();
await f.getByText('この日記から報告').click();
await f.fill('[name=excerpt]','花のことを次回お聞きしたいです');
await f.selectOption('[name=audience]','manager');await f.getByText('報告を送る',{exact:true}).click();
await f.getByText('報告を送りました').waitFor();
await go(a,'/admin/households?id=XH02&person=XF08&view=shared');
await a.getByText('花のことを次回お聞きしたいです').waitFor();
assert.doesNotMatch(await a.locator('body').innerText(),/菊の名前を聞きたい/);
await f.setViewportSize({width:360,height:614});
await go(f,'/family/report');await f.getByRole('button',{name:/文字で書く/}).click();
await f.fill('#text','同じ訪問についての補足');
await f.locator('#report-thread').selectOption({index:1});
await f.getByText('内容を確認する',{exact:true}).click();
await shoot(f,'report-preview');
await f.getByText('報告を送る',{exact:true}).click();
await f.getByText('報告を送りました',{exact:true}).waitFor();
const state=await f.evaluate(()=>JSON.parse(localStorage.getItem('care-dao-demo-v1-care20')));
assert.equal(state.grants.filter(g=>g.person==='XF08'&&g.kind==='報告').length,1);
assert.ok(state.records.find(r=>r.continuation&&r.text==='同じ訪問についての補足'));
await go(f,'/family/diary');await member('XF03');
assert.doesNotMatch(await f.locator('body').innerText(),/菊の名前を聞きたい|同じ訪問についての補足/);
await a.evaluate(()=>localStorage.setItem('demo-independent','keep'));
a.once('dialog',d=>d.accept());
await a.locator('.demo-tools summary').click();await a.locator('[data-reset-care]').click();
await a.waitForURL(base+'/admin');
assert.equal(await a.evaluate(()=>localStorage.getItem('demo-independent')),'keep');
await event('XE007');await a.getByText(/支援 23件.*感謝 0件/).waitFor();
assert.deepEqual(errors,[]);console.log('訪問・非公開・基準日・置いた人・再読込・連打・試算前後の全保存値 OK');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
