import {day, snapshot, outcomes, familyVisits} from './care-history.js';

const today=()=>day(Date.now());
const person=(s,id)=>s.people.find(p=>p.id===id)?.name.split(/\s+/).at(-1)+'さん';
const reviewLink=id=>'/admin/reviews?event='+encodeURIComponent(id);
const shareLabels={team:'ケアチームのみ',actor:'支援した人とケアチーム',family:'同じ世帯の家族とケアチーム'};

function notes(s,rows,esc,admin=false){
  return rows.length?[...rows].reverse().map(v=>`<article class="visit-note">
    <small>訪問日 ${esc(v.date)}　${esc(s.people.find(p=>p.id===v.author)?.name+'さん')}の記録</small>
    <p>${esc(v.reason)}</p>
    ${admin?`<b>${v.outcome==='未確認'?'変化は未確認':'確認結果　'+esc(v.outcome)}</b>
      ${v.recheck?'<strong>再確認が必要です</strong>':''}
      ${v.other?'ほかの要因の影響あり':''}
      <small>${shareLabels[v.share]} · 記入日 ${day(v.at)}</small>`:''}
  </article>`).join(''):'<p>その後の様子はまだ届いていません</p>';
}

export function familyFollow(s,who,id,esc){
  return `<section class="visit-list"><h3>その後の様子</h3>${notes(s,familyVisits(s,who,id),esc)}</section>`;
}

export function followPanel(s,id,esc){
  const v=snapshot(s,id,today());
  if(!v)return '';
  const {pending,supports,event}=v;
  const identify=(id==='XE020'&&pending)||id==='XE005';
  const actors=s.people.filter(p=>p.household===event.household&&p.role==='家族'&&
    !supports.includes(p.id)&&p.id!==v.reporter);
  const names=supports.map(p=>esc(person(s,p))).join('、');
  const fields=`<label>訪問日<input required name="date" type="date" min="${day(v.records[0].createdAt)}" max="${today()}" value="${today()}"></label>`;
  const save=title=>`<button class="primary">${title}</button><p role="status"></p>`;
  return `<section class="care-panel follow">
    <h2>その後の様子</h2>
    ${notes(s,v.visits,esc,true)}
    ${identify&&actors.length?`<details><summary>${id==='XE020'?'拡大鏡を置いた人を確認する':'手配とは別に送迎した人を記録する'}</summary>
      <form data-visit="identify" data-event="${id}">
      <label>支援した人<select required name="actor"><option value="">家族を選んでください</option>
      ${actors.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
      ${fields}<label>誰に何を確認しましたか<textarea name="reason" required></textarea></label>
      ${save('支援として記録する')}</form></details>`:''}
    ${!pending?`<details><summary>訪問時の様子を追記する</summary>
      <form data-visit="visit" data-event="${id}">
      ${fields}<label>訪問時に見聞きしたこと<textarea name="reason" required placeholder="ご本人の言葉や様子を記入してください"></textarea></label>
      <label>前回からの変化<select name="outcome">${outcomes.map(t=>`<option>${t}</option>`).join('')}</select></label>
      <label class="choice"><input name="other" type="checkbox">ほかの要因も考えられる</label>
      <p>変化の有無で支援の件数は変わりません。悪化やほかの要因がある場合は再確認が必要です。</p>
      <label>訪問時の様子を共有する相手<select required name="share"><option value="">共有範囲を選んでください</option>
      <option value="team">ケアチームのみ</option><option value="actor">${names}とケアチーム</option>
      <option value="family">同じ世帯の家族とケアチーム</option></select></label>
      <small>家族には訪問日、記入者、見聞きした内容だけが届きます。</small>
      ${save('選んだ範囲で記録する')}</form></details>`:'<p>支援した人を確認すると、訪問時の様子を追記できます。</p>'}
    <a data-link class="compare-link" href="/admin/rules?event=${id}">条件を変えて試す →</a>
  </section>`;
}

export function comparison(s,id,esc,recordHTML){
  const v=snapshot(s,id,today());
  if(!v)return '<p>共有された記録がありません。</p>';
  return `<article class="release-panel rule-page follow">
    <a data-link href="${reviewLink(id)}">← 支援の記録に戻る</a>
    <h1>条件を変えて試す</h1>
    <div class="rule-layout">${id==='XE020'?'<figure class="rule-illustration"><div role="img" aria-label="木の机に置かれた拡大鏡"></div><figcaption>参考画像</figcaption></figure>':''}
    <section class="rule-case"><h2>${esc(v.event.description)}</h2>
    <form id="trial" data-event="${id}">
      <label>基準日<input name="until" type="date" value="${today()}" max="${today()}" required></label>
      <small>この日までに記録した内容で比べます。</small>
      <fieldset><legend>変更案</legend>
        <label class="choice"><input type="radio" name="rule" value="support" checked>現在の条件のまま</label>
        <label class="choice"><input type="radio" name="rule" value="report">${v.reporter?'<span>置き場所を伝えた人も<wbr>報告の対象にする</span>':'その後の様子を確認するまで支援の記録を保留する'}</label>
      </fieldset>
    </form></section>
    <section class="rule-result" aria-live="polite" id="trial-result">${results(s,id,today(),false,esc,recordHTML)}</section>
    </div><a class="compare-link" data-link href="${reviewLink(id)}">試算を閉じて記録に戻る</a></article>`;
}
export function results(s,id,date,changed,esc,recordHTML){
  const before=date&&date<=today()&&snapshot(s,id,date);
  if(!before)return '<p>基準日を確認してください。この日までに共有された記録がありません。</p>';
  const after=snapshot(s,id,date,changed);
  const row=(title,a,b,why)=>`<div class="visit-note"><h3>${title}</h3>
    <div class="versus"><span>現行案<b>${a}</b></span><span>変更案<b>${b}</b></span></div><p>${why}</p></div>`;
  const actor=before.supports.map(p=>esc(person(s,p))).join('、');
  const reporter=before.reporter&&esc(person(s,before.reporter));
  const status=before.pending?'確認待ち':before.supports.length+'件';
  const delay=changed&&!reporter&&!before.pending&&(before.outcome==='未確認'||before.visits.at(-1)?.recheck);
  return `<h2>試算結果</h2><small>実際の履歴と通知は変わりません。</small>
    ${row((actor||(reporter?'拡大鏡を置いた人':'支援した人'))+'の支援',status,delay?'確認待ち':status,
      before.pending?'支援した人の確認が必要です。':delay?'その後の確認を条件にすると、すでに確認した支援まで保留になります。':
      '同じ支援について複数の記録があっても、支援した人ごとに1件です。')}
    ${reporter?`<div id="report-estimate" ${after.report?'':'hidden'}><b>${reporter}に報告1件追加の見込み</b></div>
    ${row(reporter+'の報告','今回の加算なし',after.report?'1件追加の見込み':'今回の加算なし','置き場所を知らせたことは、添えられた言葉で確認できます。')}
    ${row(reporter+'の支援','加算なし','加算なし','置き場所の報告と、実際に置いた行動は分けて扱います。')}`:''}
    <h3>その後の様子</h3>${notes(s,before.visits,esc,true)}
    <details><summary>判断に使った記録（${before.records.length}件）</summary>${before.records.map(recordHTML).join('')}
    ${before.entries.filter(g=>g.kind==='支援').map(g=>`<p>${day(g.at)}　${esc(g.message)}</p>`).join('')}</details>`;
}
