const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const palette = [[24,35,43],[0,84,69],[134,40,32],[255,255,255]];
const base = process.env.CARE_DAO_URL || 'http://127.0.0.1:4175';
const root = __dirname;

function scanSources() {
  const token = /^var\(--text-(body|action|error|on-dark)\)$/;
  const permitted = new Set(['inherit','currentcolor']);
  const styleAttributes = /\bstyle\s*=\s*["']([^"']*)["']/gi;
  const failures = [];
  function check(file, source) {
    for (const match of source.matchAll(/(?<![\w-])(color|-webkit-text-fill-color|fill|stroke)\s*:\s*([^;}]+)/gi)) {
      const [original, property, raw] = match;
      const value = raw.trim().toLowerCase().replace(/\s*!important$/, '');
      if (file==='experience.css' && ['var(--ink)','var(--hint)'].includes(value)) continue;
      if (token.test(value) || permitted.has(value) || (['fill','stroke'].includes(property) && value === 'none')) continue;
      failures.push({file, declaration:original});
    }
  }
  for (const file of fs.readdirSync(root).filter(name => /\.css$/.test(name))) {
    const css = fs.readFileSync(path.join(root,file),'utf8').replace(/\/\*[\s\S]*?\*\//g,'');
    check(file,css);
    for (const [,selector,declarations] of css.matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
      if (selector.trim()==='.diary-file input') continue; // The visible file picker label is a sibling.
      for (const [,opacity] of declarations.matchAll(/(?<![\w-])opacity\s*:\s*([^;}]+)/gi)) {
        if (opacity.trim()!=='1') failures.push({file,selector:selector.trim(),opacity:opacity.trim()});
      }
    }
  }
  for (const file of ['app.js','contributions.js','care-views.js','care-history.js','stage.js','experience.js','index.html']) {
    const source = fs.readFileSync(path.join(root,file),'utf8');
    for (const [,style] of source.matchAll(styleAttributes)) check(file,style);
    for (const [,style] of source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) check(file,style);
    for (const [,svg] of source.matchAll(/<svg\b[^>]*>([\s\S]*?)<\/svg>/gi)) {
      for (const [,text] of svg.matchAll(/<(?:text|tspan)\b([^>]*)>/gi)) {
        for (const [,value] of text.matchAll(/\b(?:fill|stroke|color)=["']([^"']*)["']/gi)) {
          if (!permitted.has(value.toLowerCase()) && !token.test(value)) failures.push({file,svgTextColor:value});
        }
      }
    }
  }
  return failures;
}

function inspectText(allowed) {
  const issues = [];
  let checked = 0;
  const numberColor = value => (value.match(/[\d.]+/g) || []).map(Number);
  const luminance = color => color.slice(0,3).map(c => c/255)
    .map(c => c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4)
    .reduce((sum,c,i) => sum + c*[.2126,.7152,.0722][i],0);
  const contrast = (a,b) => {
    const values = [luminance(a),luminance(b)].sort((x,y)=>y-x);
    return (values[0]+.05)/(values[1]+.05);
  };
  const over = (cover, back) => {
    const alpha = cover[3] ?? 1;
    return cover.slice(0,3).map((value,index)=>value*alpha+back[index]*(1-alpha));
  };
  function inspect(el,style,kind,text) {
    const ancestry = [];
    for (let node=el;node;node=node.parentElement) {
      ancestry.push(getComputedStyle(node));
    }
    if (ancestry.some(s=>s.display==='none') || ['hidden','collapse'].includes(style.visibility)) return;
    if (!el.getClientRects().length && style.display!=='contents') return;
    let background = [255,255,255];
    let unknown = false;
    for (const item of (kind.startsWith('::before') || kind.startsWith('::after') ? [style,...ancestry] : ancestry).reverse()) {
      const color = numberColor(item.backgroundColor);
      if ((color[3] ?? 1) === 1) unknown = false;
      background = over(color,background);
      if (item.backgroundImage !== 'none') unknown = true;
    }
    const colorText = el instanceof SVGElement ? style.fill : style.webkitTextFillColor || style.color;
    const color = numberColor(colorText);
    const opacity = (kind.startsWith('::') ? Number(style.opacity) : 1) *
      ancestry.reduce((total,item)=>total*Number(item.opacity),1);
    const ratio = contrast(color,background);
    const reasons = [];
    if (!allowed.some(entry=>entry.every((n,i)=>n===color[i])) || (color[3] ?? 1)!==1) reasons.push('palette');
    if (opacity!==1) reasons.push('opacity');
    if (unknown) reasons.push('background image/gradient');
    if (ratio<4.5) reasons.push('contrast');
    checked++;
    if (reasons.length) issues.push({element:el.tagName.toLowerCase(),class:el.getAttribute('class'),kind,text:text.slice(0,65),color:colorText,background,ratio:Number(ratio.toFixed(2)),reasons});
  }
  for (const el of document.querySelectorAll('body *')) {
    const style = getComputedStyle(el);
    if (['SCRIPT','STYLE','TEMPLATE','NOSCRIPT'].includes(el.tagName) ||
        (el instanceof SVGElement && !['text','tspan'].includes(el.localName))) continue;
    if (el instanceof HTMLInputElement && el.type==='file' && Number(style.opacity)===0 && el.closest('.diary-file')) continue;
    if (el instanceof HTMLOptionElement && !el.selected) continue;
    const text = [...el.childNodes].filter(node=>node.nodeType===Node.TEXT_NODE).map(node=>node.textContent).join('').trim();
    if (text || ((el.matches('input:not([type=radio]):not([type=checkbox]):not([type=file]), textarea') || el.matches('option:checked')) && el.value)) {
      inspect(el,style,el.matches(':disabled')?'disabled':'text',text || el.value);
    }
    if (el.matches('input[placeholder]:placeholder-shown, textarea[placeholder]:placeholder-shown')) {
      inspect(el,getComputedStyle(el,'::placeholder'),'::placeholder',el.placeholder);
    }
    for (const pseudo of ['::before','::after']) {
      const computed=getComputedStyle(el,pseudo);
      if (/^["'](.+)["']$/.test(computed.content)) inspect(el,computed,pseudo,computed.content);
    }
  }
  return {checked,issues};
}

async function verify() {
  const violations = scanSources();
  const launchOpts = process.env.CARE_DAO_BROWSER ? {channel: process.env.CARE_DAO_BROWSER} : {};
  const browser = await chromium.launch(launchOpts);
  const reports = [];
  try {
    const fixture = await browser.newPage();
    await fixture.setContent('<body style="background:white"><p style="color:#777">gray</p><div style="opacity:.5"><p style="color:#18232b">faded</p></div><p style="color:#18232b">pass</p></body>');
    const control = await fixture.evaluate(inspectText,palette);
    assert.deepEqual(control.issues.map(issue=>issue.text),['gray','faded']);
    assert.ok(control.issues[0].reasons.includes('palette'));
    assert.ok(control.issues[1].reasons.includes('opacity'));
    await fixture.close();

    for (const width of [360,390,1280]) {
      const page = await browser.newPage({viewport:{width,height:width===1280?900:614}});
      const click = async label => page.getByRole('button',{name:label,exact:true}).first().click();
      async function go(route) {
        await page.goto(base+route);
        await page.locator('.family-shell, .adminmain, .stage-page').first().waitFor();
      }
      async function audit(state) {
        const result = await page.evaluate(inspectText,palette);
        assert.ok(result.checked>0,state);
        reports.push({width,state,...result});
      }
      await page.goto(base+'/?legacy');
      await page.locator('.stage-page').waitFor();
      await page.evaluate(() => {
        localStorage.clear();
        sessionStorage.clear();
      });
      await page.goto(base+'/?legacy');
      await page.locator('.stage-page').waitFor();
      await page.getByRole('heading',{name:'むすぶケア',exact:true}).waitFor();
      await page.getByText('いつもの気遣いを記録し、ケアチームが確認して、ねぎらいを届ける。').waitFor();
      await audit('共通入口');
      await page.getByRole('button',{name:'ホーム'}).click();
      await page.getByRole('button',{name:'写真で送る'}).click();
      await page.getByRole('button',{name:'ケアマネージャーに送る'}).waitFor();
      await audit('体験・未送信');
      await page.getByRole('button',{name:'ケアマネージャーに送る'}).click();
      await page.getByRole('button',{name:/未確認/}).waitFor({timeout:15000});
      await audit('体験・送信後');
      const approve=page.getByRole('button',{name:'支援として認める'});
      if(await approve.count()){
        await approve.click();
        await page.getByRole('button',{name:'ねぎらいが届きました'}).waitFor({timeout:15000});
      }
      await audit('体験・判断後');
      await page.goto(base+'/family');
      await page.evaluate(() => {
        localStorage.clear();
        sessionStorage.clear();
      });
      await go('/family'); await audit('家族ホーム');
      await go('/family/report'); await page.getByRole('button',{name:/音声を録る/}).click(); await audit('報告入力・録音停止無効');
      await click('内容を確認する'); await page.getByText('伝える内容またはファイルを入力してください。').waitFor(); await audit('報告入力・空欄エラー');
      await go('/family/diary'); await click('最初の日記を書く'); await audit('日記入力・録音');
      const input = page.getByRole('button',{name:'文字',exact:true});
      await input.click(); await audit('日記入力・文字');
      await page.getByRole('button',{name:'日記に保存'}).click(); await audit('日記入力・空欄エラー');
      await page.locator('#text').fill('文字色検査のサンプル');
      await page.getByRole('button',{name:'日記に保存'}).click();
      await page.getByRole('link',{name:'文字色検査のサンプル'}).first().click();
      await page.getByRole('link',{name:'この日記から報告'}).click(); await audit('報告確認');
      await click('報告を送る'); await page.getByRole('heading',{name:'報告を送りました'}).waitFor(); await audit('報告完了');
      await go('/family/chat'); await audit('チャット');
      await go('/family/thanks'); await audit('ねぎらい・空');
      await go('/admin'); await audit('世帯名簿');
      await page.locator('#roster-search').focus(); await audit('世帯名簿・検索フォーカス');
      if(width===1280){await page.locator('.sidebar nav a').filter({hasText:'付与履歴'}).hover();await audit('管理ナビ・ホバー');}
      await go('/admin/reviews?event=XE007');
      await click('花さんの支援として記録する'); await click('花さんにお礼を送る');
      await page.getByText('小川 花 · 感謝 +1').waitFor(); await audit('付与済み・無効');
      await page.getByText('訪問時の様子を追記する').click();
      await audit('訪問記録・未入力');
      const visit=page.locator('[data-visit=visit]');
      await visit.locator('textarea').fill('訪問時に会話を確認');
      await visit.locator('[name=share]').selectOption('actor');
      await visit.locator('[name=outcome]').selectOption('悪化');
      await visit.locator('button').click();
      await page.getByText('再確認が必要です',{exact:true}).waitFor();
      await audit('訪問記録・再確認');
      await go('/admin/reviews?event=XE020');
      await page.getByText('拡大鏡を置いた人を確認する').click();
      await audit('支援した人の確認');
      await go('/family/thanks'); await page.locator('.demo-tools summary').click(); await page.locator('#person').selectOption('XF03');
      await page.locator('.record-row').filter({hasText:/感謝\s*\+1/}).first().locator('summary').click();
      await page.getByText(/感謝\s*\+1/).waitFor(); await audit('ねぎらい・受信');
      await go('/admin/points'); await audit('履歴表');
      await go('/admin/rules'); await audit('試算・支援保留');
      await page.locator('input[value=report]').check(); await audit('試算・報告見込み');
      await page.close();
    }
  } finally { await browser.close(); }
  for (const result of reports) {
    for (const issue of result.issues) violations.push({width:result.width,state:result.state,...issue});
  }
  for (const issue of violations) console.error(JSON.stringify(issue));
  console.log(reports.length+'状態 / '+reports.reduce((n,r)=>n+r.checked,0)+'文字要素 / '+violations.length+'違反');
  if (violations.length) process.exitCode=1;
}
module.exports={scanSources,inspectText,palette}; if(require.main===module) verify().catch(error=>{console.error(error);process.exitCode=1;});
