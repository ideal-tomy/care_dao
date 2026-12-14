import {followPanel, comparison} from './care-views.js';
export const kinds = ['記録', '報告', '支援', '感謝'];
export const kindOf = grant => grant.kind || '支援';
export const quantity = (grants, kind) => grants.filter(g => kindOf(g) === kind)
  .reduce((sum, g) => sum + g.points, 0);
export const keyOf = ({kind, origin, person, reviewer}) =>
  JSON.stringify([origin, person, kind, kind === '感謝' ? reviewer : null]);

export function addGrant(state, entry, now = new Date()) {
  if (!entry.origin || !entry.person || !kinds.includes(entry.kind)) return false;
  if(entry.kind==='支援' && (entry.reviewer!=='XS01'||!entry.message?.trim()))return false;
  if(entry.event){
    const event=state.events.find(e=>e.id===entry.event&&e.household===entry.household);
    if(!event || !entry.evidence?.length || !entry.evidence.every(id=>event.recordIds.includes(id)&&
      state.records.some(r=>r.id===id&&r.household===entry.household&&r.share!=='自分だけ')))return false;
    if(!state.people.some(p=>p.household===entry.household&&p.id===entry.person&&p.role==='家族'))return false;
  }
  if (entry.kind==='感謝' && (entry.person===entry.reviewer ||
    state.grants.some(g=>kindOf(g)==='感謝' && g.event===entry.event &&
      g.person===entry.reviewer && g.reviewer===entry.person))) return false;
  const key = keyOf(entry);
  if (state.grants.some(g => g.key === key ||
    (!g.key && keyOf({...g, kind: kindOf(g), origin: g.event}) === key))) return false;
  state.grants.push({
    ...entry, key, id: crypto.randomUUID(), points: 1, at: now.toISOString(),
    time: now.toLocaleString('ja-JP'), rule: 'ルール1',
  });
  return true;
}

export function contributionPages(state, esc, recordHTML) {
  const params = new URLSearchParams(location.search);
  const house = params.get('id') || state.households[0].id;
  const who = params.get('person');
  const person = id => state.people.find(p => p.id === id);
  const household = id => state.households.find(h => h.id === id);
  const label = id => esc(person(id)?.name || '');
  const url = (path, values) => path + '?' + new URLSearchParams(values);
  const visible = state.records.filter(r => r.share !== '自分だけ');
  const ledger = state.grants.filter(g => !g.private && (g.evidence || [])
    .every(id => visible.some(r => r.id === id && r.household === g.household)));
  const title = g => state.events.find(e => e.id === g.event)?.description || g.title || kindOf(g);
  const method = g => g.method || '職員確認';
  const memberLink = (h, p) => url('/admin/households', {id:h, person:p});
  const activityLink = id => url('/admin/reviews', {event:id, from:location.pathname + location.search});
  const rows = (grants, chronological = false) => grants.length ? `<div class="ledger-rows">${[...grants].sort((a,b) =>
    (b.at || '').localeCompare(a.at || '') * (chronological ? -1 : 1)).map(g => `<a data-link class="ledger-row" href="${esc(url('/admin/points',{...Object.fromEntries(params),grant:g.id}))}">
    <b>${label(g.person)} · ${kindOf(g)} ${g.points > 0 ? '+' : ''}${g.points}</b>
    <span>${esc(title(g))}</span><small>${esc(household(g.household)?.name)} · ${esc(g.time)} · ${esc(method(g))}</small>
    </a>`).join('')}</div>` : '<p>該当する履歴はありません。</p>';
  function roster() {
    const h = household(house) || state.households[0];
    const members = state.people.filter(p => p.household === h.id);
    const selected = members.find(p => p.id === who);
    const view = params.get('view') || 'all';
    const entries = ledger.filter(g => g.household === h.id && (!selected || g.person === selected.id));
    const shared = visible.filter(r => r.household === h.id && (!selected || r.author === selected.id));
    const activeEvents = state.events.filter(e => e.household === h.id &&
      visible.some(r => r.household === h.id && e.recordIds?.includes(r.id)) && (!selected ||
      shared.some(r => e.recordIds?.includes(r.id)) || state.reviews.some(r => r.event === e.id && r.person === selected.id) ||
      entries.some(g => g.event === e.id)));
    const subject=h.person.split(/\s+/).at(-1);
    return `<div class="register-page ${params.has('id')?'show-house':''}"><header class="release-title"><h1>登録者・世帯</h1></header><div class="care-workspace register-workspace">
      <aside class="care-roster"><label for="roster-search">世帯を検索</label><input id="roster-search" type="search" autocomplete="off" placeholder="世帯名・登録者名で検索">
      ${state.households.map(group => {
        const people = state.people.filter(p => p.household === group.id);
        return `<section data-roster="${esc([group.name,...people.map(p=>p.name)].join(' '))}">
          <a data-link class="roster-house" href="/admin/households?id=${group.id}" ${group.id===h.id?'aria-current="page"':''}>
          <b>${esc(group.name)}</b><span aria-hidden="true">›</span></a>
          <div class="roster-members" hidden>${people.map(p=>`<a data-link href="${esc(memberLink(group.id,p.id))}" ${p.id===who?'aria-current="page"':''}>${label(p.id)} <small>${esc(p.relationship || p.role)}</small></a>`).join('')}</div>
        </section>`;
      }).join('')}</aside>
      <div class="register-detail"><a data-link class="house-list-back" href="/admin/households">‹ 世帯一覧</a>
      <section><h2>${esc(subject)}さんのご家族</h2><p class="register-tags"><span>世帯　${esc(h.name)}</span><span>登録者　${members.length}名</span></p>
        ${selected?`<p><b>${label(selected.id)}</b> ${esc(selected.relationship || selected.role)} ${esc(selected.residence)} · <a data-link href="/admin/households?id=${h.id}">選択を解除</a></p>`:''}
        <div class="register-table"><table class="care-table"><thead><tr><th>お名前</th><th>続柄</th><th>報告</th><th>支援</th><th>感謝</th></tr></thead><tbody>
        ${members.map(p=>`<tr><th scope="row"><a data-link href="${esc(memberLink(h.id,p.id))}">${label(p.id)}さん</a></th><td>${esc(p.relationship||p.role)}</td>
        ${kinds.slice(1).map(k=>`<td>${quantity(ledger.filter(g=>g.household===h.id&&g.person===p.id),k)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      ${!selected?`<section class="register-recent"><h3>最新の活動</h3>${[...entries].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).slice(0,5).map(g=>
        `<a data-link class="register-activity" href="/admin/points?grant=${esc(g.id)}"><time>${esc(g.time)}</time>
        <span class="register-kind ${kindOf(g)==='支援'?'warm':''}">${kindOf(g)} ${g.points>0?'+':''}${g.points}</span>
        <span>${label(g.person)}さん　${esc(title(g))}</span></a>`).join('')||'<p>付与された活動はまだありません。</p>'}</section>`:''}
      </section>${selected?`<nav class="tabs" aria-label="個人の活動">
        ${[['all','すべて'],['support','支えた行動'],['shared','共有した記録'],['thanks','受け取った感謝']].map(([id,name])=>
          `<a data-link href="${esc(url('/admin/households',{id:h.id,person:selected.id,view:id}))}" ${view===id?'aria-current="page"':''}>${name}</a>`).join('')}
      </nav>`:''}
      ${view!=='thanks'?`<section class="register-more"><h3>${view==='shared'?'共有した記録':'活動と共有記録'}</h3>
        ${(view==='shared'?[]:activeEvents.filter(e=>view!=='support'||entries.some(g=>g.event===e.id&&kindOf(g)==='支援')||
          state.reviews.some(r=>r.event===e.id&&r.person===selected?.id))).map(e=>{
          const waiting=state.reviews.find(r=>r.event===e.id&&r.status==='確認待ち');
          const first=visible.find(r=>r.household===h.id&&e.recordIds?.includes(r.id));
          return `<p class="activity-line"><a data-link href="${esc(activityLink(e.id))}">${esc(e.description)}</a>${waiting?' <span class="badge pending">確認待ち 1</span>':''}
            ${first?`<small> · ${esc(first.time)} · ${label(first.author)} · ${esc(first.medium)}</small>`:''}</p>`;
        }).join('')}
        ${(view==='support'?[]:shared.filter(r=>view==='shared'||!state.events.some(e=>e.recordIds?.includes(r.id)))).map(recordHTML).join('')}
      </section>`:''}${selected&&view!=='shared'?`<section class="register-more"><h3>付与履歴</h3>${rows(entries.filter(g=>view==='thanks'?kindOf(g)==='感謝':view==='support'?kindOf(g)==='支援':true))}</section>`:''}</div></div></div>`;
  }
  function activity() {
    const requested=visible.find(r=>r.id===params.get('record'));
    if(requested)return `<div class="release-panel"><h1>共有記録</h1><section class="care-panel">${recordHTML(requested)}</section></div>`;
    const e = state.events.find(e => e.id === params.get('event'));
    if (!e) return '';
    const evidence = visible.filter(r => r.household === e.household && e.recordIds.includes(r.id));
    if (!evidence.length) return '';
    const reviews = state.reviews.filter(r => r.event === e.id);
    const entries = ledger.filter(g => g.event === e.id);
    const from = params.get('from');
    const suggested = reviews.find(r=>r.person)?.person;
    const alreadyThanked = id => entries.some(g=>kindOf(g)==='感謝'&&g.person===id&&g.reviewer==='XS01'&&g.points>0);
    return `<a data-link href="${esc(from?.startsWith('/admin/') ? from : '/admin/households?id='+e.household)}">← 世帯へ戻る</a>
      <h1>${esc(e.description)}</h1><p class="care-counts">全世帯　${kinds.slice(2).map(k=>k+" "+quantity(ledger,k)+"件").join("　")}</p><div class="event-layout"><div><section class="care-panel"><h2>訪問記録と家族からの報告</h2>${evidence.map(recordHTML).join('')}</section>
      <section class="care-panel"><h2>支援の確認</h2>${reviews.map(r=>`<p>${r.person?label(r.person):'支援した人は確認待ち'} · ${esc(r.status==="発行済み"?"記録済み":r.status)}</p>
      ${r.person && r.status==='確認待ち'?`<button class="primary" data-care-support="${r.id}">${esc(person(r.person).name.split(' ').at(-1))}さんの支援として記録する</button>`:''}`).join('') || '<p>支援候補なし</p>'}</section>
      </div><section class="care-panel"><h2>お礼を送る</h2><form data-care-thanks="${e.id}"><label>受取人<select name="recipient" required>
      <option value="">家族を選ぶ</option>${state.people.filter(p=>p.household===e.household&&p.role==='家族').map(p=>`<option value="${p.id}" ${suggested===p.id&&!alreadyThanked(p.id)?'selected':''} ${alreadyThanked(p.id)?'disabled':''}>${label(p.id)}${alreadyThanked(p.id)?'（送付済み）':''}</option>`).join('')}</select></label>
      <label>届ける言葉<textarea name="message" required>${esc(reviews.find(r=>r.message)?.message || '')}</textarea></label>
      <button class="primary" data-send-thanks>${suggested&&!alreadyThanked(suggested)?esc(person(suggested).name.split(" ").at(-1))+"さんに":""}お礼を送る</button><p role="status"></p></form></section></div>
      ${followPanel(state,e.id,esc)}
      <section class="care-panel"><h2>この出来事の履歴</h2>${rows(entries)}</section>`;
  }
  function history() {
    const all = [...ledger];
    const selected = all.find(g => g.id === params.get('grant'));
    if (selected) return grantDetail(selected);
    const fields = [['house','世帯',state.households.map(h=>[h.id,h.name])],['recipient','受取人',state.people.filter(p=>p.role==='家族').map(p=>[p.id,p.name])],
      ['kind','種別',kinds.map(x=>[x,x])],['method','発行方法',[...new Set(all.map(method))].map(x=>[x,x])],
      ['period','期間',[['sample','2026年11月23〜29日'],['new','試演で追加した履歴']]]];
    const matches = all.filter(g => fields.every(([key]) => {
      const value = params.get(key);
      return !value || value === ({house:g.household,recipient:g.person,kind:kindOf(g),method:method(g),period:g.rule==='初期ルール'?'sample':'new'})[key];
    }) && (!params.get('q') || [title(g),person(g.person)?.name,household(g.household)?.name].some(s=>s?.includes(params.get('q')))));
    return `<h1>付与履歴</h1><form class="ledger-filters" data-ledger-filters>
      <label>人名・行動<input name="q" value="${esc(params.get('q'))}"></label>
      ${fields.map(([key,text,options])=>`<label>${text}<select name="${key}"><option value="">すべて</option>${options.map(([id,name])=>`<option value="${esc(id)}" ${params.get(key)===id?'selected':''}>${esc(name)}</option>`).join('')}</select></label>`).join('')}
      <button>絞り込む</button></form><div class="care-workspace history-workspace"><section class="care-panel">
      <h2>${matches.length}件</h2><p>${kinds.map(k=>k+' '+quantity(matches,k)).join(' ／ ')}</p>${rows(matches)}</section></div>`;
  }
  function grantDetail(grant) {
    const root = grant.correctionOf || grant.id;
    const evidence = visible.filter(r=>grant.evidence?.includes(r.id)&&r.household===grant.household);
    const chain = ledger.filter(g=>g.id===root||g.correctionOf===root);
    const eligible = grant.points>0&&!ledger.some(g=>g.correctionOf===grant.id)&&['支援','感謝'].includes(kindOf(grant));
    const list = new URLSearchParams(params);
    list.delete('grant');
    const source=evidence[0];
    const spoken=source?.text?.match(/^\s*([^「]+)「([^」]+)」/);
    const isStaffCheck=method(grant)==='職員確認';
    const stamp=value=>value?new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(value)):'';
    return `<article class="release-panel grant-page grant-audit"><header class="grant-breadcrumb"><a data-link href="${esc('/admin/points'+(list.size?'?'+list:''))}" aria-label="付与履歴へ戻る">‹ 付与履歴</a><span>付与の詳細</span></header>
      <div class="grant-heading"><div><h1>${esc(title(grant))}</h1><span class="grant-kind">${kindOf(grant)} ${grant.points>0?'+':''}${grant.points}</span></div>
        <p><a data-link href="${esc(memberLink(grant.household,grant.person))}">${label(grant.person)}さん</a><time>${esc(stamp(grant.at)||grant.time)}</time></p></div>
      <div class="grant-layout"><section>
        <h2>${spoken?esc(spoken[1])+'のことば':'共有記録の抜粋'}</h2>
        ${source?`<blockquote>${esc(spoken?'「'+spoken[2]+'」':source.text||source.medium)}</blockquote>
          <p class="grant-source"><span>出典</span> ${esc(source.medium)} · 記録者 ${label(source.author)}さん</p>
          <ul class="grant-source-links">${evidence.map(r=>`<li><a data-link href="${esc(url('/admin/reviews',{record:r.id}))}">${esc(r.medium)}を開く ↗</a></li>`).join('')}</ul>`:'<p>参照できる共有記録はありません。</p>'}
        ${grant.message?`<h3>${grant.correctionOf?'訂正理由':'届けたねぎらいの言葉'}</h3><p class="grant-message">${esc(grant.message)}</p>`:''}
      </section><section class="audit-column"><h2>付与の確認経緯</h2><ol class="audit-steps">
        ${source?`<li><b>共有記録</b><time>${esc(stamp(source.createdAt)||source.time)}</time><small>${esc(source.medium)}が共有されました</small></li>`:''}
        ${isStaffCheck&&grant.reviewer?`<li><b>職員確認</b>${grant.confirmedAt?`<time>${esc(stamp(grant.confirmedAt))}</time>`:''}<small>確認者　${label(grant.reviewer)}さん</small></li>`:''}
        <li><b>${grant.points<0?'取消':'付与'}</b><time>${esc(stamp(grant.at)||grant.time)}</time><small>${esc(method(grant))}${!isStaffCheck&&grant.reviewer?' · '+label(grant.reviewer)+'さん':''} · ${esc(grant.rule||'初期ルール')}</small></li>
      </ol></section></div>
      ${eligible?`<aside class="grant-correction"><details><summary>受取人を訂正</summary>
        <h3>訂正内容の確認</h3><form data-care-correct="${esc(grant.id)}">
          <p>元の受取人 <b>${label(grant.person)}さん</b></p>
          <label>新しい受取人<select name="recipient" required><option value="">選択してください</option>
          ${state.people.filter(p=>p.household===grant.household&&p.role==='家族'&&p.id!==grant.person).map(p=>`<option value="${esc(p.id)}">${label(p.id)}</option>`).join('')}</select></label>
          <label>理由<textarea name="reason" required placeholder="訂正の理由を入力してください"></textarea></label>
          <p>元の受取人から1単位を取り消し、変更先に1単位を付与します。</p>
          <button class="primary">訂正を確定する</button><p role="status"></p>
        </form></details></aside>`:''}
      ${chain.length>1?`<section class="grant-chain"><h3>訂正履歴</h3>${rows(chain,true)}</section>`:''}</article>`;
  }
  function rules() {
    return comparison(state,params.get('event')||'XE020',esc,recordHTML);
  }
  return {roster, activity, history, rules};
}
