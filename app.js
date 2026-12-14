import {appendVisit,familyVisits} from './care-history.js';
import {familyFollow,results} from './care-views.js';
import { addGrant, contributionPages, kinds, quantity, keyOf, kindOf } from './contributions.js';
import { CARE20, importCare20 } from './care20.js';
import {
  loadStageSession, saveStageSession, renderStage, stageSend, stageOffer, stageReply, stageDefer, stageApprove, holdNotice, releaseNoticeHold, STAGE_PERSON,
} from './stage.js';

const seed = await fetch('/data/demo/seed.json').then(r=>r.json());
const extra = await fetch('/data/demo/extra.json').then(r=>r.json());
const KEY='care-dao-demo-v1', app=document.querySelector('#app');
const CARE20_KEY = KEY + '-care20', MODE_KEY = KEY + '-mode';
let care20Seed;
async function loadState(mode = localStorage.getItem(MODE_KEY)) {
  if (mode !== '') {
    if (!care20Seed) {
      const folder = '/docs/roi-simulator/data/demo/';
      const [source, assets] = await Promise.all(['seed.json', 'assets.json']
        .map(file => fetch(folder + file).then(response => response.json())));
      care20Seed = importCare20(source, assets);
    }
    const stored = JSON.parse(localStorage.getItem(CARE20_KEY) || 'null');
    if (!stored) return structuredClone(care20Seed);
    stored.events = care20Seed.events;
    for (const diary of stored.records.filter(r => (r.diary || r.medium === '日記') && r.share !== '自分だけ')) {
      if (!stored.records.some(r => r.sourceDiary === diary.id)) {
        stored.records.push({...diary,id:diary.id+'-report',sourceDiary:diary.id,diary:false,
          medium:diary.medium==='日記'?'文字':diary.medium,purpose:'家族からの報告'});
      }
      diary.share='自分だけ';
    }
    stored.grants = stored.grants.map(g => {
      const initial = care20Seed.grants.find(x => x.id === g.id);
      return initial ? {...g, ...initial} : g;
    });
    return stored;
  }
  return JSON.parse(localStorage.getItem(KEY) || 'null') || structuredClone(seed);
}
let state=await loadState(), person='', draft={type:'',text:'',file:null,preview:'',sample:false}, step='choose', sim=0, consent=false, verified=false, recorder=null, chunks=[], recordingStart=0, recordingTimer=null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isCare20 = () => state.scenario === CARE20;
const familyIds = () => isCare20() ? state.people.filter(p => p.role === '家族').map(p => p.id) : ['miki','kazuko','ken'];
const personKey = () => isCare20() ? 'care-person-care20' : 'care-person';
function restorePerson() {
  const ids = familyIds();
  const saved = sessionStorage.getItem(personKey());
  person = ids.includes(saved) ? saved : ids[0];
}
restorePerson();
const familyHousehold = () => state.people.find(p => p.id === person).household;
const manager = () => isCare20() ? 'XS01' : 'sato';
const managerName = () => isCare20() ? '橋本' : '佐藤';
const familyShare = () => isCare20() ? 'ケアチーム' : '佐藤';
const save=()=>localStorage.setItem(isCare20() ? CARE20_KEY : KEY,JSON.stringify(state));
const name=id=>id==='device'?'見守り機器':(state.people.find(p=>p.id===id)?.name||id).replace(/さん$/, '');
const records=()=>state.records.filter(r=>r.share!=='自分だけ');
const pending=()=>state.reviews.filter(r=>r.status==='確認待ち');
const points=(household,who)=>state.grants.filter(g=>(!household||g.household===household)&&(!who||g.person===who)).reduce((n,g)=>n+g.points,0);
const route=()=>location.pathname;
const carePages=()=>contributionPages(state,esc,recordHTML);
const careReadKey = id => CARE20_KEY + '-read-' + id;
const ownDiaries=()=>state.records.filter(r=>(r.diary||r.medium==='日記')&&r.household===familyHousehold()&&r.author===person);
const attachmentHTML = r => !r.attachment ? '' : r.attachment.startsWith('data:audio/')
  ? `<audio controls preload="metadata" src="${esc(r.attachment)}"></audio>`
  : r.attachment.startsWith('data:video/')
  ? `<video controls playsinline preload="auto" class="photo" src="${esc(r.attachment)}"></video>`
  : `<img class="photo" src="${esc(r.attachment)}" alt="記録の添付">`;
async function careTransaction(change) {
  return navigator.locks.request(CARE20_KEY, async () => {
    const next = await loadState(CARE20);
    const changed = change(next);
    if (changed) localStorage.setItem(CARE20_KEY,JSON.stringify(next));
    state=next;
    return changed;
  });
}
const careEntry=(kind, origin, person, household, fields={})=>({kind,origin,person,household,...fields});
function go(path){if(recorder?.state==='recording')recorder.stop();history.pushState({},'',path);step='choose';render();window.scrollTo(0,0)}
window.addEventListener('popstate',()=>{if(recorder?.state==='recording')recorder.stop();step='choose';render()});window.addEventListener('storage', async e => {
  if (e.key === MODE_KEY) {
    state = await loadState();
    restorePerson();
    draft={type:'',text:'',file:null,preview:'',sample:false};
    sim=0;consent=false;verified=false;
    step = 'choose';
    render();
  } else if (e.key === (isCare20() ? CARE20_KEY : KEY)) {
    state = await loadState();
    render();
  }
});
document.addEventListener('click',e=>{const a=e.target.closest('a[data-link]');if(a){e.preventDefault();go(a.getAttribute('href'))}});
const iconPaths={mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6"/>',pen:'<path d="m4 16-1 5 5-1L20 8l-4-4ZM14 6l4 4"/>',clip:'<path d="M9 15 16 8a2.1 2.1 0 0 0-3-3l-8 8a4 4 0 0 0 6 6l9-9"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/>',profile:'<circle cx="12" cy="7" r="4"/><path d="M3 21c0-5 4-8 9-8s9 3 9 8Z"/>',bell:'<path d="M5 17h14l-2-4V9A5 5 0 0 0 7 9v4Zm5 3h4"/>',book:'<path d="M12 5c-3-2-7-2-10-1v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1v15"/>',flask:'<path d="M9 3h6m-5 0v7L4 19a1 1 0 0 0 1 2h14a1 1 0 0 0 1-2l-6-9V3M7 15h10"/>',home:'<path d="m3 10 9-7 9 7v10H3z M9 20v-6h6v6"/>',report:'<path d="m21 3-6 18-4-8-8-5 18-5zm0 0L11 13"/>',diary:'<rect x="5" y="3" width="15" height="18" rx="3"/><path d="M9 3v18m3-13h5m-5 4h5"/>',chat:'<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.5-4A8.5 8.5 0 1 1 21 11.5ZM8 10h9m-9 4h6"/>',thanks:'<path d="M20.8 5.7a5.2 5.2 0 0 0-7.4 0L12 7l-1.4-1.3a5.2 5.2 0 0 0-7.4 7.4L12 21l8.8-8a5.2 5.2 0 0 0 0-7.3Z"/>',camera:'<rect x="3" y="6" width="14" height="12" rx="2"/><path d="m17 10 4-2v8l-4-2"/>',users:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m2-15a3 3 0 0 1 0 6m4 9v-2a5 5 0 0 0-4-5"/>',logo:'<path d="M12 20v-7m0 2C7 15 4 12 4 7c5 0 8 3 8 8Zm0 0c0-5 3-8 8-8 0 5-3 8-8 8Z"/>'};
const ico=n=>`<svg aria-hidden="true" class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${iconPaths[n]||iconPaths.diary}</svg>`;
const iconByUrl={'/family/report':'report','/family/diary':'diary','/family/chat':'chat','/family/thanks':'thanks','/family/camera':'camera'};
const link=(url,title,sub,cls='')=>`<a data-link class="action ${cls}" href="${url}"><span class="action-icon">${ico(iconByUrl[url])}</span><span class="action-copy"><b>${title}</b><span>${sub}</span></span><span class="action-arrow" aria-hidden="true">›</span></a>`;
const back=(to='/family')=>`<a data-link href="${to}" class="back">← ${to==='/'?'入口へ':'ホームへ'}</a>`;
function demoControls(){return `<details class="demo-tools"><summary title="${isCare20()?'試演設定':'デモ操作'}" aria-label="${isCare20()?'試演設定':'デモ操作'}">${ico('profile')}</summary><div class="demo-body"><label for="person">家族画面で表示する人</label><select id="person">${familyIds().map(id=>`<option value="${id}" ${person===id?'selected':''}>${esc(name(id))}さん</option>`).join('')}</select>${isCare20()?'<p>20人のサンプル</p><div class="demo-actions"><button data-reset-care>20人のデモを初期化する</button><button data-do="switch-care20">既存デモに戻る</button></div>':`<p>試演を始めると、現在のデモ内の投稿や確認結果は初期化されます。</p><div class="demo-actions"><button data-do="scenario">写真を送るところから試す</button><button data-do="reset">基準状態に戻す</button><button data-do="expanded">追加サンプルで試す</button><button data-do="switch-care20">20人のサンプルで試す</button></div>`}<a href="/family" target="_blank">家族画面を開く</a>　<a href="/admin" target="_blank">管理画面を開く</a><p><a data-link href="/">入口へ戻る</a></p></div></details>`}
function family(content, title='', backTo='/family/diary') {
  const path=route();
  const items=[['/family','ホーム','home'],['/family/diary','日記','book'],['/family/chat','チャット','chat'],['/family/thanks','ねぎらい','thanks']];
  const branded=['日記','報告する'].includes(title);
  const brand=`<a data-link href="/family" class="brand"><span class="brand-mark">${ico('logo')}</span>むすぶケア</a>`;
  return `<div class="family-shell"><header class="family-top"><div class="family-top-inner ${title?'titled-header':''} ${branded?'branded-header':''}">
    ${title?`${branded?brand:`<a data-link href="${backTo}" class="header-icon" aria-label="前の画面へ戻る">‹</a>`}<h1>${title}</h1>`:brand}
    <div class="header-actions"><a data-link class="header-icon" href="/family/thanks" aria-label="届いたねぎらい">${ico('bell')}</a>${demoControls()}</div>
  </div></header><main class="family">${content}</main><footer class="family-bottom">
    <nav aria-label="家族のメニュー">${items.map(([url,label,icon])=>`<a data-link href="${url}" ${path===url?'aria-current="page"':''}>${ico(icon)}<span>${label}</span></a>`).join('')}</nav></footer></div>`;
}
function admin(content) {
  const path=route();
  const nav=isCare20()?[['/admin','登録者・世帯','users'],['/admin/points','付与履歴','diary'],['/admin/rules','ルールを試す','flask']]:
    [['/admin','概要','home'],['/admin/households','世帯','users'],['/admin/reviews','記録と判定','diary'],['/admin/points','ポイント履歴','thanks']];
  const links=nav.map(([url,label,icon])=>`<a data-link class="${path===url||(url==='/admin'&&isCare20()&&['/admin/households','/admin/reviews'].includes(path))?'active':''}" href="${url}">${ico(icon)}<span>${label}</span></a>`).join('')+'<a data-link href="/">← 入口へ</a>';
  const brand=`<a data-link href="/admin" class="admin-brand"><span class="brand-mark">${ico('logo')}</span>むすぶケア</a>`;
  return `<div class="admin ${isCare20()?'release-admin':''}"><aside class="sidebar">${brand}<nav>${links}</nav></aside>
    <div class="admin-content"><header class="admin-toolbar"><div class="admin-mobile">${brand}<details class="mobile-menu"><summary>メニュー</summary><nav>${links}</nav></details></div>${demoControls()}</header>
    <main class="adminmain">${content}</main></div></div>`;
}
function home(){if(isCare20())return careHome();let mine=state.grants.filter(g=>g.person===person&&(!isCare20()||kindOf(g)==='感謝'&&g.points>0&&!localStorage.getItem(careReadKey(g.id))));const latest=mine.at(-1);const recent=isCare20()?ownDiaries().at(-1):null;return family(`<div class="home-heading"><h1>${esc(name(person))}さん</h1><p>${esc(state.households.find(h=>h.id===familyHousehold())?.name)}</p></div><section class="home-actions" aria-label="できること">${isCare20()?`<div class="home-grid care-home-grid">${link('/family/diary','日記を残す','自分だけに保存')}${link('/family/report','報告する','ケアマネージャーへ')}</div>${recent?`<p><a data-link href="/family/diary?saved=${esc(recent.id)}">最近の日記 · ${esc(recent.time)}</a></p>`:''}`:`${link('/family/report','報告する','今日の様子をケアマネージャーへ','strong')}<div class="home-grid">${link('/family/diary','日記を残す','文字・音声・写真')}${link('/family/chat','チャット','ケアマネージャーと話す')}</div>`}${mine.length?`<a data-link href="/family/thanks${isCare20()?'?received='+encodeURIComponent(latest.id):''}" class="home-notice"><span class="notice-icon">${ico('thanks')}</span><span><b>${isCare20()?esc(name(latest.reviewer))+'さんからねぎらい':'ケアマネージャーからねぎらい'}</b><small>届いた言葉を読む</small></span><span aria-hidden="true">›</span></a>`:''}</section>${isCare20()?'':`<section class="other-actions">${link('/family/camera','見守りの記録','作動理由と共有先を確認')}</section>`}`)}
function inputScreen(diary=false){if(diary&&isCare20())return careDiaryEditor();if(isCare20()&&step==='choose')return new URLSearchParams(location.search).has('from-diary')?careReportDiaryList():careReportChoices();let title=diary?'日記を書く':'ケアマネージャーに報告する';if(step==='choose'||step==='diary-choose')return family(`${back()}<h1>${title}</h1><p>${diary?'自分だけの記録として保存します。':'伝えやすい方法を選んでください。'}</p>${isCare20()&&!diary&&ownDiaries().length?`<details><summary>日記から選ぶ</summary>${ownDiaries().map(r=>`<p><a data-link href="/family/report?diary=${esc(r.id)}">${esc(r.time)} · ${esc(r.text || r.medium)}</a></p>`).join('')}</details>`:''}<div class="stack"><button data-type="voice">話して伝える<br><span class="muted">音声を録音する</span></button><button data-type="file">${isCare20()?'ファイルを選ぶ':'写真・動画を送る'}<br><span class="muted">ファイルを選ぶ</span></button><button data-type="text">文字で伝える<br><span class="muted">内容を入力する</span></button></div>`);
if(isCare20())return step==='done'?careReportDone():careReportForm();if(step==='done')return family(`${back()}<div class="notice"><h1>${diary?'自分だけのメモに保存しました':'ケアマネージャーに送りました'}</h1><p>${esc(draft.text)||'ファイルを送信しました'}</p></div><button class="primary" data-do="home">ホームに戻る</button>`);
let media=draft.type==='voice'?`<div class="card"><p>音声はこの端末で録音できます。</p><button data-do="record">録音開始</button><button data-do="stop" id="stop-record" disabled>録音を終える</button><p id="record-status"></p>${draft.preview?`<audio controls src="${esc(draft.preview)}"></audio>`:''}<button data-do="sample-voice">見本の音声で試す</button><p class="muted">見本の実音声は制作待ちです。台本と模擬文字起こしで操作を試せます。</p></div>`:draft.type==='file'?`<label for="file">${isCare20()?'音声・写真・動画を選ぶ':'写真・動画を選ぶ'}</label><input id="file" type="file" accept="audio/*,image/*,video/*">${draft.preview?(draft.file?.startsWith('audio/')?attachmentHTML({attachment:draft.preview}):draft.file?.startsWith('video/')?`<video controls class="photo" src="${esc(draft.preview)}"></video>`:`<img class="photo" src="${esc(draft.preview)}" alt="選択した画像のプレビュー">`):''}<button data-do="sample-photo">見本の画像で試す</button><p class="muted">見本は写真の代替イラストです。動画見本は制作待ちです。</p>`:'';
return family(`<button class="form-back" data-do="input-back">← 戻る</button><h1>${step==='confirm'?(diary?'日記の内容を確認':'ケアマネージャーに送る内容'):title}</h1>${diary?'<span class="badge">自分だけ</span>':`<p>送り先：ケアマネージャー（${managerName()}さん）</p>`}${step==='edit'?`${media}<label for="text">${draft.type==='voice'?'文字起こし・説明（訂正できます）':'伝える内容'}</label><textarea id="text" aria-describedby="input-error">${esc(draft.text)}</textarea><p id="input-error" class="error" role="alert"></p><button class="primary" data-do="confirm">内容を確認する</button>`:`<div class="card"><p>${esc(draft.text)||'（説明なし）'}</p>${draft.preview&&draft.type==='file'?(draft.file?.startsWith('audio/')?attachmentHTML({attachment:draft.preview}):draft.file?.startsWith('video/')?`<video controls class="photo" src="${esc(draft.preview)}"></video>`:`<img class="photo" src="${esc(draft.preview)}" alt="送信する画像">`):draft.preview&&draft.type==='voice'?`<audio controls src="${esc(draft.preview)}"></audio>`:''}<p>共有先：${diary?'自分だけ':managerName()+'さん'}</p></div><button class="primary" data-do="submit">${diary?(isCare20()?'自分だけに保存':'保存する'):(isCare20()?'報告を送る':'ケアマネージャーに送る')}</button><p id="care-save-status" role="status"></p><button data-do="edit">内容を直す</button>`}`)}
function diaryPage(){if(isCare20())return careDiary();return family(`${back()}<h1>日記</h1><p>自分だけの記録です。選んだ日記だけ共有できます。</p><button class="primary" data-do="new-diary">日記を書く</button><div class="stack">${state.records.filter(r=>(r.medium==='日記'||r.diary)&&r.household===familyHousehold()&&r.author===person).map(r=>`<article class="card"><span class="badge">${esc(r.share)}</span><p>${esc(r.text)}</p>${assetNotice(r)}${r.share==='自分だけ'?`<button data-share="${r.id}">この日記を${managerName()}さんに共有する</button>`:''}</article>`).join('')||'<p class="empty">まだ日記はありません。</p>'}</div>`)}
function chat(){if(isCare20())return careChat();let rs=state.records.filter(r=>r.household===familyHousehold()&&r.medium==='チャット'&&r.share!=='自分だけ');return family(`${back()}<h1>ケアマネージャーとのチャット</h1><p class="muted">日々の連絡や相談はこちらから</p>${rs.map(r=>`<div class="card record"><b>${name(r.author)}さん</b> <span class="muted">${esc(r.time)}</span><p>${esc(r.text)}</p></div>`).join('')}<label for="chat-text">返信を書く</label><textarea id="chat-text" placeholder="メッセージを入力"></textarea><button class="primary" data-do="send-chat">返信を送る</button>`)}
function thanks(){if(isCare20())return careFamilyHistory();return family(`${back()}<h1>届いたねぎらい</h1><p class="muted">支えてくれたことへの感謝をお届けします。</p>${state.grants.filter(g=>g.person===person).map(g=>`<article class="notice"><span class="badge">${esc(name(g.reviewer))}さんから</span><p>${esc(g.message)}</p><hr><b>ありがとうの記録 ＋${g.points}pt</b><p class="small">${esc(g.id)} · ${esc(g.time)}</p><details><summary>出来事の要旨を見る</summary><p>${esc(state.events.find(e=>e.id===g.event)?.description)}</p></details><button data-correct="${g.id}">内容の訂正を依頼する</button></article>`).join('')||'<p class="empty">まだ届いたねぎらいはありません。</p>'}`)}
function dashboard(){let waiting=records().filter(r=>r.unanswered),reviews=pending(),latest=state.grants.at(-1),total=waiting.length+reviews.length;return admin(`<header class="admin-heading"><div><h1>ケアチームの概要</h1><p>今週の連絡と記録</p></div><span class="badge">担当　${managerName()}さん</span></header><div class="dashboard-layout"><section class="card queue-card"><div class="row queue-header"><h2>対応が必要な連絡・記録</h2><span class="badge pending">${total}件</span></div>${waiting.map(r=>`<div class="queue-item"><div><b>${esc(state.households.find(h=>h.id===r.household)?.name)}</b> <span class="badge pending">返信待ち</span><p>${esc(r.text)}</p><small>${esc(r.time)} · チャット</small></div><a data-link class="button-link" href="/admin/households?id=${encodeURIComponent(r.household)}&filter=reply">返信する</a></div>`).join('')}${reviews.map(r=>`<div class="queue-item"><div><b>${esc(state.households.find(h=>h.id===r.household)?.name)}</b> <span class="badge pending">確認待ち</span><p>${esc(state.events.find(e=>e.id===r.event)?.description||'確認が必要な記録')}</p><small>共有記録と訪問記録</small></div><a data-link class="button-link" href="/admin/reviews">記録を確認する</a></div>`).join('')}${!total?'<p>対応待ちの連絡・記録はありません。</p>':''}</section><section class="card summary-card"><h2>今週届けたねぎらい</h2>${latest?`<div class="summary-quote"><b>${esc(name(latest.person))}さんへ</b><p>${esc(state.events.find(e=>e.id===latest.event)?.description||'支えへの感謝')}</p></div>`:'<p>今週届けたねぎらいはありません。</p>'}<div class="summary-stats"><a data-link href="/admin/points"><strong>${points()} pt</strong>発行ポイント</a><a data-link href="/admin/households"><strong>${state.households.length} 世帯</strong>登録世帯</a></div><a data-link href="/admin/points" class="summary-link">ポイント履歴を見る →</a></section></div><div class="dashboard-filters"><a data-link href="/admin/households?filter=reply">返信待ち ${waiting.length}件</a><a data-link href="/admin/households?filter=review">確認待ち ${reviews.length}件</a></div>`)}
const filterLabels={reply:'返信待ち',review:'確認待ち'};
function timeOrder(r){if(r.createdAt)return Date.parse(r.createdAt)||0;let day={'月':1,'火':2,'水':3,'木':4,'金':5,'土':6,'日':7},match=(r.time||'').match(/(月|火|水|木|金|土|日)曜\s*(\d{1,2}):(\d{2})/);if(!match)return r.time==='今週'?8e6:0;return (r.time.includes('前週')?-7:0)*1e6+day[match[1]]*1e6+Number(match[2])*60+Number(match[3])}
function householdRows(filter=''){let hs=state.households.filter(h=>filter==='reply'?records().some(r=>r.household===h.id&&r.unanswered):filter==='review'?pending().some(r=>r.household===h.id):true);if(!hs.length)return `<p class="empty">${filterLabels[filter]||'該当する世帯'}はありません。</p>`;return hs.map(h=>{let rs=records().filter(r=>r.household===h.id).sort((a,b)=>timeOrder(b)-timeOrder(a)),u=rs.filter(r=>r.unanswered).length,p=pending().filter(r=>r.household===h.id).length,latest=rs[0],query=filter?'&filter='+encodeURIComponent(filter):'';return `<div class="record row"><div><b>${esc(h.name)}</b> <span>本人：${esc(h.person.replace(/さん$/,''))}さん</span><p>最新の共有記録：${esc(latest?.text||'なし')} · ${esc(latest?.time||'')}</p></div><div>${u?`<span class="badge pending">返信待ち ${u}件</span>`:''} ${p?`<span class="badge pending">確認待ち ${p}件</span>`:''} <a class="button-link" data-link href="/admin/households?id=${encodeURIComponent(h.id)}${query}">開く →</a></div></div>`}).join('')}
function households(){let params=new URLSearchParams(location.search),id=params.get('id'),filter=params.get('filter')||'',filterQuery=filter?'?filter='+encodeURIComponent(filter):'';if(!id)return admin(`<h1>世帯</h1><p>共有された連絡と対応状況</p><div class="tabs filter-tabs"><a data-link href="/admin/households" ${!filter?'aria-current="page"':''}>すべて</a><a data-link href="/admin/households?filter=reply" ${filter==='reply'?'aria-current="page"':''}>返信待ち</a><a data-link href="/admin/households?filter=review" ${filter==='review'?'aria-current="page"':''}>確認待ち</a></div><div class="card"><h2>${filterLabels[filter]||'すべての世帯'}</h2>${householdRows(filter)}</div>`);let h=state.households.find(h=>h.id===id);if(!h)return admin('<p>世帯が見つかりません。</p>');return admin(`<a data-link href="/admin/households${filterQuery}">← ${filterLabels[filter]||'世帯一覧'}に戻る</a><h1>${esc(h.name)}</h1><p>${state.people.filter(p=>p.household===id).map(p=>`${esc(p.name)}（${esc(p.role)}）`).join(' ／ ')}</p>${pending().some(r=>r.household===id)?'<p><a data-link href="/admin/reviews">確認待ちの根拠を見る →</a></p>':''}<div class="grid"><div class="card"><h2>共有された記録</h2>${records().filter(r=>r.household===id).sort((a,b)=>timeOrder(b)-timeOrder(a)).map(recordHTML).join('')}</div><div class="card"><h2>ねぎらいの履歴</h2><p>合計 ${points(id)} pt</p>${state.grants.filter(g=>g.household===id).map(g=>`<p>${esc(name(g.person))}さん · ${esc(g.id)} · ${g.points}pt</p>`).join('')||'<p>まだありません</p>'}</div></div>`)}
function assetNotice(r) {
  return r.assetStatus ? `<p class="muted">${esc(r.assetStatus)}</p>` : '';
}
function recordHTML(r){return `<div class="record"><span class="badge">${esc(r.medium)}${isCare20()?'':' · '+esc(r.id)}</span> <span class="muted">${esc(r.time)} ${esc(name(r.author))}</span><p>${esc(r.text)}</p>${assetNotice(r)}${isCare20()?attachmentHTML(r):r.attachment?(r.medium==='動画'?`<video class="photo" controls src="${esc(r.attachment)}"></video>`:r.medium==='音声'?`<audio controls src="${esc(r.attachment)}"></audio>`:`<img class="photo" src="${esc(r.attachment)}" alt="共有された画像">`):''}${r.unanswered?`<button data-reply="${r.id}">返信する</button>`:''}</div>`}
function reviews(){if(isCare20())return admin(carePages().activity() || carePages().roster());let g=state.reviews.find(r=>r.id==='G02'), h=state.reviews.find(r=>r.id==='H02');return admin(`<h1>記録と判定</h1><p>元の記録を確認し、届ける前に人が判断します。</p>${g?`<div class="card"><div class="row"><h2>外出前の持ち物確認</h2><span class="badge pending">${esc(g.status)}</span></div><div class="grid"><div><h3>P01 写真の代替図版</h3><img class="photo" src="/demo/p01.svg" alt="玄関の紺色のバッグと9時30分のメモ"><p><b>写っているもの：</b>紺色のバッグと迎え時刻のメモ</p><p><b>美紀さんの添え文：</b>${esc(state.records.find(r=>r.id==='P01')?.text||'')}</p><p class="muted">写真だけでは準備した人は分かりません。</p></div><div><h3>V02 訪問記録</h3><p>「朝、美紀が一緒に持ち物を確かめてくれたから、今日は慌てずに済んだ」</p><p>記録者：高橋さん ／ 発言者：和子さん</p></div></div><h3>確認できた行動</h3><p>美紀さんが一緒に持ち物を確かめた</p><label for="message-g02">届ける言葉</label><textarea id="message-g02">${esc(g.message)}</textarea><div class="tabs"><button class="primary" data-approve="G02" ${g.status==='発行済み'?'disabled':''}>この内容で届ける</button><button data-review="G02:保留">確認を保留</button><button data-review="G02:対象外">候補から外す</button><button data-review="G02:確認待ち">確認待ちに戻す</button></div></div>`:'<div class="card"><h2>確認待ちの記録はありません</h2><p>家族からの報告を待っています。</p></div>'}<div class="card"><h2>C01 · 安全確認</h2><p>木曜 14:22 ／ 物音により作動 ／ 許可された確認担当</p><p>箱を拾う手元。人物は不明。安全確認は完了し、個人への付与はありません。</p><p class="muted">動画は制作待ちのため再生できません。</p></div><div class="card"><h2>C02 · 判定シミュレーション</h2><p>動画は制作待ちです。以下は再生ではなく、判定時刻を確かめるための模擬タイムラインです。</p><label><input id="consent" type="checkbox" style="width:auto" ${consent?'checked':''}> 行動判定の目的別同意あり</label><label for="sim">模擬時刻：<span id="sim-time">${sim}</span>秒 / 12秒</label><input class="timeline" id="sim" type="range" min="0" max="12" value="${sim}"><p>${sim>=9&&consent?'予定表を本人の手元へ移した ／ 行為者は確認待ち':'9秒で行動候補を表示します。'}</p>${h?`<p><span class="badge pending">${esc(h.status)}</span> H02 · 根拠 C02</p><button data-do="verify-v03">V03 の訪問記録を照合</button>${verified?`<p>V03：健さんが「この位置で読める？」と確認していた。</p><p>根拠：C02 + V03 ／ 受取人：健さん</p><button class="primary" data-approve="G03" ${state.grants.some(g=>g.id==='G03')?'disabled':''}>確認して健さんへ届ける</button>`:''}`:''}</div><div class="card"><h2>共有された記録</h2>${records().map(recordHTML).join('')}</div>`)}
function pointPage(){if(isCare20())return admin(carePages().history());return admin(`<h1>ポイント履歴</h1><p class="muted">言葉とともに届けた支えの記録です。</p><div class="card">${state.grants.map(g=>`<div class="record"><div class="row"><b>${name(g.person)}さん · ${g.points}pt</b><span class="badge">${g.id}</span></div><p>${esc(g.message)}</p><p class="muted">確認：${name(g.reviewer)}さん ／ ${esc(g.time)} ／ 根拠：${g.evidence.join(' + ')}</p><a data-link href="/admin/reviews">根拠を確認する →</a></div>`).join('')}</div>`)}
async function ensureCare20ForStage() {
  if (isCare20()) return true;
  try {
    state = await loadState(CARE20);
    localStorage.setItem(MODE_KEY, CARE20);
    restorePerson();
    return true;
  } catch {
    return false;
  }
}
function render(){
  let p=route();
  if(p==='/stage'){
    if(!isCare20()){
      app.innerHTML=`<main class="intro"><p>体験画面を準備しています。</p></main>`;
      ensureCare20ForStage().then(ok=>{
        if(route()!=='/stage')return;
        if(!ok){
          app.innerHTML=`<main class="intro"><p>20人のサンプルを読み込めませんでした。</p><p><a data-link href="/">入口へ</a></p></main>`;
          return;
        }
        person=STAGE_PERSON;
        sessionStorage.setItem(personKey(),STAGE_PERSON);
        app.innerHTML=renderStage(state,{esc,ico});
      });
      return;
    }
    person=STAGE_PERSON;
    sessionStorage.setItem(personKey(),STAGE_PERSON);
    app.innerHTML=renderStage(state,{esc,ico});
    return;
  }
  app.innerHTML=p==='/'?`<header class="family-top"><div class="family-top-inner"><span class="brand"><span class="brand-mark">${ico('logo')}</span>むすぶケア</span></div></header><main class="intro"><section class="hero"><div><h1><span>いつもの暮らしに、</span><span>ありがとうを。</span></h1></div><svg class="hero-art" aria-hidden="true" viewBox="0 0 360 180" fill="none"><path d="M16 121C69 69 104 67 145 108c42 43 99 21 112-25 11-41-40-56-58-27-16 26 15 62 57 76 32 11 62 10 91-12" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M87 84C69 83 58 69 56 53c17 1 32 12 31 31Zm3 0c5-19 17-27 34-28-5 19-18 28-34 28Z" fill="currentColor"/></svg></section><div class="intro-entries"><a data-link href="/stage" class="intro-entry"><span class="action-icon">${ico('flask')}</span><span><b>体験を始める</b><small>スマホで送ると、右で確認する</small></span><span class="action-arrow">›</span></a><a data-link href="/family" class="intro-entry"><span class="action-icon">${ico('home')}</span><span><b>本人・ご家族の方</b><small>日々の様子を伝える・記録する</small></span><span class="action-arrow">›</span></a><a data-link href="/admin" class="intro-entry"><span class="action-icon">${ico('users')}</span><span><b>ケアチームの方</b><small>活動と付与履歴を見る</small></span><span class="action-arrow">›</span></a></div></main>`:p==='/family'?home():p==='/family/report'?(isCare20()&&new URLSearchParams(location.search).has('diary')?careDiaryReport():inputScreen()):p==='/family/diary'?(step==='choose'?diaryPage():inputScreen(true)):p==='/family/chat'?chat():p==='/family/thanks'?thanks():p==='/family/camera'&&!isCare20()?family(`${back()}<h1>見守りの記録</h1><div class="card"><h2>物音を確認しました</h2><p>木曜 14:22 ／ 作動理由：物音</p><p>共有先：許可された確認担当</p><p>映像は制作待ちです。箱を拾う手元を確認し、安全確認を完了しました。</p></div>`):p==='/admin'?(isCare20()?admin(carePages().roster()):dashboard()):p==='/admin/households'?(isCare20()?admin(carePages().roster()):households()):p==='/admin/rules'&&isCare20()?admin(carePages().rules()):p==='/admin/reviews'?reviews():p==='/admin/points'?pointPage():family(`${back('/')}<h1>ページが見つかりません</h1>`);
}
document.addEventListener('input',e=>{if(e.target.id==='text')draft.text=e.target.value;if(e.target.id==='sim'){sim=Number(e.target.value);if(sim>=9&&consent&&!state.reviews.some(r=>r.id==='H02')){state.reviews.push({id:'H02',household:'Y',event:'E03',evidence:['C02'],person:null,reviewer:'sato',status:'保留',reason:'行為者は未確認'});save()}render()}});
document.addEventListener('change',e=>{if(e.target.id==='person'){person=e.target.value;sessionStorage.setItem(personKey(),person);if(isCare20()){draft={type:'',text:'',file:null,preview:'',sample:false};step='choose'}render()}if(e.target.id==='consent'){consent=e.target.checked;sim=0;render()}if(e.target.id==='file'&&e.target.files[0]){let f=e.target.files[0],r=new FileReader(),editing=draft;r.onload=()=>{if(draft!==editing)return;draft.preview=r.result;draft.file=f.type;draft.filename=f.name;render()};r.readAsDataURL(f)}});
document.addEventListener('click',async e=>{let t=e.target.closest('button');if(!t)return;let type=t.dataset.type,act=t.dataset.do;if(recorder?.state==='recording'&&(type||act==='confirm'||act==='submit')){recorder.stop();return}
if (act === 'switch-care20') {
  const nextMode = isCare20() ? '' : CARE20;
  try {
    state = await loadState(nextMode);
  } catch {
    alert('20人のサンプルを読み込めませんでした。');
    return;
  }
  localStorage.setItem(MODE_KEY, nextMode);
  restorePerson();
  draft={type:'',text:'',file:null,preview:'',sample:false};
  sim=0;consent=false;verified=false;
  go(route().startsWith('/admin') ? '/admin' : '/family');
  return;
}if(type){draft=isCare20()&&route()==='/family/diary'?{...draft,type}:{type,text:'',file:null,preview:'',sample:false};step='edit';render();return}if(t.dataset.house){go('/admin/households?id='+t.dataset.house);return}if(t.dataset.share){const diary=state.records.find(r=>r.id===t.dataset.share&&r.author===person&&r.household===familyHousehold()&&r.share==='自分だけ');if(diary&&confirm('この日記を'+managerName()+'さんに共有します。よろしいですか？')){diary.share=familyShare();save();render()}return}if(t.dataset.correct){let text=prompt('訂正したい内容を入力してください');if(text?.trim()){state.records.push({id:'R'+Date.now(),household:familyHousehold(),author:person,time:'今週',medium:'訂正依頼',text,share:familyShare(),purpose:'ねぎらいの訂正',grantId:t.dataset.correct});save();alert('訂正依頼を送りました。')}return}if(t.dataset.reply&&isCare20()){void replyCareChat(t);return}if(t.dataset.reply){let text=prompt('返信を入力してください');if(text?.trim()){let r=state.records.find(r=>r.id===t.dataset.reply);r.unanswered=false;state.records.push({id:'T'+Date.now(),household:r.household,author:manager(),time:'今週',medium:'チャット',text,share:'家族',purpose:'日程調整'});save();render()}return}if(t.dataset.review){let [id,status]=t.dataset.review.split(':');let r=state.reviews.find(x=>x.id===id);if(r.status!=='発行済み'){r.status=status;save();render()}return}if(t.dataset.approve){let id=t.dataset.approve,r=state.reviews.find(x=>x.id===(id==='G03'?'H02':id));if(!r||id==='G03'&&!verified)return;let who=id==='G03'?'ken':r.person,event=id==='G03'?'E03':r.event;if(state.grants.some(g=>g.event===event&&g.person===who))return;let message=id==='G03'?'和子さんに読みやすい位置を確かめながら、予定表を手元に寄せてくださったんですね。ありがとうございます。':document.querySelector('#message-g02').value;if(!message.trim())return;r.status='発行済み';state.grants.push({id,household:'Y',event,evidence:id==='G03'?['C02','V03']:r.evidence,person:who,reviewer:'sato',message,points:1,time:'今週',correctionOf:null});save();render();return}
if(act==='reset'||act==='scenario'||act==='expanded'){if(confirm('現在のデモ内の投稿・確認・付与を消して、'+(act==='scenario'?'写真を送る前の状態にします':act==='expanded'?'追加サンプルの状態にします':'基準状態に戻します')+'。よろしいですか？')){state=structuredClone(seed);if(act==='scenario'){state.records=state.records.filter(r=>r.id!=='P01');state.reviews=state.reviews.filter(r=>r.id!=='G02');state.scenario='photo'}if(act==='expanded'){for(const key of ['households','people','records','reviews','grants'])state[key].push(...structuredClone(extra[key]));state.scenario='expanded'}save();sim=0;consent=false;verified=false;draft={type:'',text:'',file:null,preview:'',sample:false};go(act==='scenario'?'/family':route())}return}if(act==='home'){draft={type:'',text:'',file:null,preview:'',sample:false};go('/family');return}if(act==='choose-report-diary'){go('/family/report?from-diary=1');return}if(act==='write-journal'){go('/family/diary');act='new-diary'}if(act==='new-diary'){draft={type:'text',text:'',file:null,preview:'',sample:false};if(isCare20())draft.type='voice';step='diary-choose';render();return}if(act==='input-back'){step=step==='confirm'?'edit':(route()==='/family/diary'?'diary-choose':'choose');render();return}if(act==='confirm'){if(!draft.text.trim()&&!draft.preview){document.querySelector('#input-error').textContent='伝える内容またはファイルを入力してください。';document.querySelector('#text').focus();return}step='confirm';render();return}if(act==='edit'){step='edit';render();return}if(act==='submit'&&isCare20()){if(!draft.text.trim()&&!draft.preview){document.querySelector('#care-save-status').textContent='文字を入力するか、録音・ファイルを追加してください。';return}void saveCareInput(t);return}if(act==='submit'){t.disabled=true;try{let isScenario=state.scenario==='photo'&&person==='miki'&&route()==='/family/report'&&draft.type==='file'&&draft.preview==='/demo/p01.svg';state.records.push({id:isScenario?'P01':'R'+Date.now(),household:familyHousehold(),author:person,time:'今週',createdAt:new Date().toISOString(),medium:route()==='/family/diary'?'日記':draft.type==='file'?(draft.file?.startsWith('video/')?'動画':draft.file?.startsWith('audio/')?'音声':'写真'):draft.type==='voice'?'音声':'文章',text:draft.text,share:route()==='/family/diary'?'自分だけ':familyShare(),purpose:route()==='/family/diary'?'個人メモ':'家族からの報告',attachment:draft.preview||null,newReport:route()!=='/family/diary'});if(isScenario){state.reviews.push(structuredClone(seed.reviews.find(r=>r.id==='G02')));state.scenario='photo-sent'}save();step='done';render()}catch(err){state.records.pop();t.disabled=false;alert('保存できませんでした。内容を保持しています。容量を確認して再試行してください。')}return}if(act==='sample-photo'){draft.preview='/demo/p01.svg';draft.file='image/svg+xml';if(state.scenario==='photo'&&!draft.text)draft.text='今日はこちらを持って出ますね';render();return}if(act==='sample-voice'){draft.sample=true;draft.text='うん、今は朝ごはんのときに見えるよ。県がね、そこならどうって。火曜日のお迎えも書いてあるよ';render();return}if(act==='send-chat'&&isCare20()){void sendCareChat(t);return}if(act==='send-chat'){let el=document.querySelector('#chat-text');if(el.value.trim()){state.records.push({id:'T'+Date.now(),household:familyHousehold(),author:person,time:'今週',createdAt:new Date().toISOString(),medium:'チャット',text:el.value,share:familyShare(),purpose:'連絡',unanswered:true});save();render()}return}if(act==='verify-v03'){verified=true;render();return}if(act==='record'&&recorder?.state==='recording'){recorder.stop();return}if(act==='record'){const editing=draft;try{let stream=await navigator.mediaDevices.getUserMedia({audio:true});if(draft!==editing){stream.getTracks().forEach(track=>track.stop());return}chunks=[];recorder=new MediaRecorder(stream);recorder.ondataavailable=x=>chunks.push(x.data);recorder.onstop=()=>{let reader=new FileReader();reader.onload=()=>{if(draft!==editing)return;draft.preview=reader.result;draft.file=recorder.mimeType;draft.filename='';if(step!=='choose')render()};reader.readAsDataURL(new Blob(chunks,{type:recorder.mimeType}));stream.getTracks().forEach(x=>x.stop());clearInterval(recordingTimer)};recorder.start();recordingStart=Date.now();const stop=document.querySelector('#stop-record');if(stop){t.disabled=true;stop.disabled=false}else{t.setAttribute('aria-label','録音を終える');t.classList.add('recording')}const stopped=t;const previousStop=recorder.onstop;recorder.onstop=e=>{previousStop(e);stopped.disabled=false};recordingTimer=setInterval(()=>{let el=document.querySelector('#record-status');if(el)el.textContent='録音中 '+Math.floor((Date.now()-recordingStart)/1000)+'秒'},500)}catch{const status=document.querySelector('#record-status');if(status)status.textContent='録音を開始できませんでした。戻って文字入力またはファイルを選べます。'}return}if(act==='stop'&&recorder?.state==='recording'){recorder.stop();return}});
function careChat() {
  const entries=records().filter(r=>r.household===familyHousehold()&&r.medium==='チャット'&&
    (r.author===person||r.recipient===person||r.share==='家族'||r.share.split('・').includes(name(person))))
    .sort((a,b)=>timeOrder(a)-timeOrder(b));
  return family(`${back()}<h1>ケアマネージャーと話す</h1><div class="care-chat">${entries.map(r=>
    `<article class="chat-bubble ${r.author===person?'chat-mine':''}"><small>${esc(name(r.author))}さん · ${esc(r.time)}</small>
    <p>${esc(r.text)}</p></article>`).join('')}</div>
    <label for="chat-text">メッセージ</label><textarea id="chat-text"></textarea>
    <button class="primary" data-do="send-chat">送る</button><p id="chat-status" role="status"></p>`);
}
function careChatRecord(household, author, text, fields) {
  const at=new Date();
  return {id:crypto.randomUUID(),household,author,text,medium:'チャット',
    time:at.toLocaleString('ja-JP'),createdAt:at.toISOString(),purpose:'連絡',...fields};
}
async function sendCareChat(button) {
  const text=document.querySelector('#chat-text').value.trim();
  if(!text||button.disabled)return;
  button.disabled=true;
  const record=careChatRecord(familyHousehold(),person,text,{share:'ケアチーム',unanswered:true});
  try {
    await careTransaction(next=>{next.records.push(record);return true;});
    render();
  } catch {
    button.disabled=false;
    document.querySelector('#chat-status').textContent='送れませんでした。入力を保持しています。';
  }
}
async function replyCareChat(button) {
  const text=prompt('返信を入力してください')?.trim();
  if(!text)return;
  try {
    await careTransaction(next=>{
      const record=next.records.find(r=>r.id===button.dataset.reply&&r.share!=='自分だけ'&&r.unanswered);
      if(!record)return false;
      record.unanswered=false;
      next.records.push(careChatRecord(record.household,manager(),text,{share:'ケアチーム・'+name(record.author),recipient:record.author}));
      return true;
    });
    render();
  } catch { alert('返信を保存できませんでした。'); }
}
const tokyoDate = (value, options) => new Intl.DateTimeFormat('ja-JP', {timeZone:'Asia/Tokyo', ...options}).format(new Date(value));
const flowerPhoto = '/demo/flower-shop.png';

function familyActivities(store, household) {
  const reversed = new Set(store.grants.filter(g=>g.points<0).map(g=>g.correctionOf));
  return store.grants.filter(g=>g.household===household && !g.private && g.points>0 &&
    g.event && kindOf(g)==='支援' && !reversed.has(g.id) &&
    store.events.some(e=>e.id===g.event&&e.household===household))
    .sort((a,b)=>Date.parse(b.at || 0)-Date.parse(a.at || 0));
}
function careHome() {
  const household=familyHousehold();
  const activities=familyActivities(state,household);
  const visible=records().filter(r=>r.household===household&&(r.author===person||r.share==='家族'||r.share.split('・').includes(name(person))));
  const recent=activities.find(g=>g.person===person);
  const event=state.events.find(e=>e.id===recent?.event);
  const latestVisible=[...visible].sort((a,b)=>timeOrder(b)-timeOrder(a))[0];
  const latestEvent=state.events.find(e=>e.household===household&&e.recordIds?.includes(latestVisible?.id));
  const useEvent=event&&(!latestVisible||Date.parse(recent.at)>=timeOrder(latestVisible));
  const photo=useEvent&&event.id==='XE004'?flowerPhoto:!useEvent&&latestVisible?.attachment?.startsWith('data:image/')?latestVisible.attachment:null;
  const headline=useEvent?event.description:latestEvent?.description||latestVisible?.purpose||'最近の出来事';
  const body=useEvent?recent.message:latestVisible?.text;
  const unread=state.grants.findLast(g=>g.person===person&&g.household===household&&kindOf(g)==='感謝'&&g.points>0&&!localStorage.getItem(careReadKey(g.id)));
  return family(`<section class="today-home">
    <h1>今日 <time datetime="${tokyoDate(Date.now(),{year:'numeric',month:'2-digit',day:'2-digit'}).replaceAll('/','-')}">${tokyoDate(Date.now(),{month:'long',day:'numeric',weekday:'short'})}</time></h1>
    <div class="home-quick"><button data-do="write-journal">${ico('book')}<span>日記を残す<small>自分だけに保存</small></span></button>
      <a data-link href="/family/report">${ico('report')}<span>報告する<small>ケアマネージャーへ</small></span></a></div>
    <a class="consult-link" data-link href="/family/chat">ケアマネージャーと話す　›</a>
    ${unread?`<a class="home-notice" data-link href="/family/thanks?received=${encodeURIComponent(unread.id)}">${ico('thanks')} ${esc(name(unread.reviewer))}さんからねぎらい</a>`:''}
    <article class="recent-event ${photo?'with-photo':''}"><div><h2>${esc(headline)}</h2>
    <p>${esc(body||'共有された記録が届くと、ここに表示されます。')}</p></div>
    ${photo?`<figure><img src="${esc(photo)}" alt="${photo===flowerPhoto?'住宅街の花屋':'共有記録の写真'}">${photo===flowerPhoto?'<figcaption>サンプル画像</figcaption>':''}</figure>`:''}</article>
    <section class="family-movement"><h2>${ico('users')} 家族の動き</h2>
      ${activities.slice(0,4).map(g=>{
        const action=state.events.find(e=>e.id===g.event);
        const sent=state.grants.some(x=>kindOf(x)==='感謝'&&x.event===g.event&&x.person===g.person&&x.reviewer===person);
        return `<article class="movement-row"><span class="movement-avatar">${ico('profile')}</span><div>
          <b>${esc(name(g.person))}さん</b><p>${esc(action.description)}</p><small>${esc(g.time)}</small></div>
          ${g.person===person?'':sent?'<span class="movement-sent" role="status">感謝を送りました</span>':`<button data-family-thanks="${esc(g.id)}">${ico('thanks')} 助かった</button>`}</article>`;
      }).join('')||'<p>共有された活動はまだありません。</p>'}
    </section></section>`);
}
function careReportChoices() {
  const choices=[
    ['voice','mic','音声を録る','その場の様子や気づきを音声で伝える'],
    ['text','pen','文字で書く','できごとや気になったことを文章で伝える'],
    ['file','clip','ファイルを選ぶ','写真・動画・音声'],
    ['diary','book','日記から選ぶ','保存した日記の内容を報告に使う'],
  ];
  return family(`<section class="report-methods"><p class="report-address">宛先 <b>ケアマネージャー</b></p>
    ${choices.map(([type,icon,title,description])=>`<button class="report-choice" ${type==='diary'?'data-do="choose-report-diary"':`data-type="${type}"`}>
      <span class="report-icon ${type}">${ico(icon)}</span><span><b>${title}</b><small>${description}</small></span><span aria-hidden="true">›</span></button>`).join('')}
    </section>`,'報告する','/family');
}
function careReportDiaryList() {
  return family(`<section class="report-methods"><p>報告に使う日記を選んでください。</p>
    ${[...ownDiaries()].reverse().map(r=>`<a data-link class="report-choice" href="/family/report?diary=${esc(r.id)}">
      <span class="report-icon">${ico('book')}</span><span><b>${esc(r.title||r.text?.slice(0,35)||r.medium)}</b><small>${esc(r.time)}</small></span><span aria-hidden="true">›</span></a>`).join('')||
      '<p>日記はまだありません。</p><a data-link href="/family/diary">日記を開く</a>'}</section>`,'日記から選ぶ','/family/report');
}
function careReportDone() {
  return family(`<section class="diary-sheet"><h2>報告を送りました</h2><p>宛先　ケアマネージャー（${esc(managerName())}さん）</p>
    ${attachmentHTML({attachment:draft.preview})}<p>${esc(draft.text)}</p>
    <a data-link href="/family">ホームへ戻る</a></section>`,'報告する','/family');
}
function careReportForm() {
  const previous=state.records.filter(r=>r.author===person&&r.household===familyHousehold()&&
    r.share!=='自分だけ'&&r.purpose==='家族からの報告'&&!r.continuation);
  const isVoice=draft.type==='voice';
  const isFile=draft.type==='file';
  const confirming=step==='confirm';
  const title=confirming?'共有する内容を確認':isVoice?'音声を録る':isFile?'ファイルを選ぶ':'文字で書く';
  return family(`<section class="report-methods report-editor">
    <p class="report-address">宛先 <b>ケアマネージャー</b><small>（${esc(managerName())}さん）</small></p>
    ${confirming?`<div class="diary-sheet">${draft.thread?'<b>前の報告への追記</b>':''}${attachmentHTML({attachment:draft.preview})}<p>${esc(draft.text||draft.filename||'添付のみ')}</p></div>
      <button class="diary-primary" data-do="submit">報告を送る</button><button data-do="edit">内容を直す</button><p id="care-save-status" role="status"></p>`:
    `${isVoice?`<section class="diary-sheet"><div class="report-controls"><button data-do="record">録音開始</button>
      <button data-do="stop" id="stop-record" disabled>停止</button></div><p id="record-status" role="status"></p>
      ${draft.preview?`<b>聞き直す</b>${attachmentHTML({attachment:draft.preview})}`:''}</section>`:''}
      ${isFile?`<label class="diary-file"><span>${ico('clip')} ${draft.preview?'ファイルを取り替える':'写真・動画・音声を選ぶ'}</span><input id="file" type="file" accept="image/*,video/*,audio/*"></label>
      ${draft.filename?`<p>${esc(draft.filename)}</p>`:''}${attachmentHTML({attachment:draft.preview})}`:''}
      ${draft.preview?'<button data-discard-file>添付を取り消す</button>':''}
      <div><label for="text">${isVoice||isFile?'補足（任意）':'伝える内容'}</label><textarea id="text" aria-describedby="input-error">${esc(draft.text)}</textarea></div>
      ${previous.length?`<label>どの報告ですか<select id="report-thread"><option value="">新しい報告</option>
        ${previous.slice().reverse().map(r=>`<option value="${esc(r.id)}" ${r.id===draft.thread?'selected':''}>追記　${esc(r.time)}　${esc(r.text?.slice(0,15)||r.medium)}</option>`).join('')}
        </select></label><small>同じ出来事の続きは、前の報告に追記できます。件数は増えません。</small>`:''}
      <p id="input-error" class="error" role="alert"></p><button class="diary-primary" data-do="confirm">内容を確認する</button>`}
    </section>`,title,'/family/report');
}
function careDiary() {
  const diaries = [...ownDiaries()].sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));
  const params=new URLSearchParams(location.search);
  const selected=diaries.find(r=>r.id===(params.get('entry')||params.get('saved')));
  const day=r=>r.createdAt?tokyoDate(r.createdAt,{month:'long',day:'numeric',weekday:'short'}):r.time;
  const diaryTitle=r=>r.title||(r.assetStatus?`${r.medium}の日記`:r.text?.split(/[。！？\n]/)[0].slice(0,26))||r.medium;
  const heading=r=>`<div class="diary-date"><strong>${esc(day(r))}</strong>
    <span class="diary-private">${ico('lock')}${state.records.some(x=>x.sourceDiary===r.id)?'報告済み':'自分だけ'}</span></div>`;
  const body=r=>`${attachmentHTML(r)}${assetNotice(r)}${r.text?`<p class="diary-text">${esc(r.text)}</p>`:''}`;
  if(selected)return family(`<article class="diary-sheet diary-detail-sheet">
    ${heading(selected)}${body(selected)}
    <details class="diary-edit-menu"><summary>本文を編集</summary><form data-diary-edit="${esc(selected.id)}">
      <label>本文<textarea name="text">${esc(selected.text)}</textarea></label><button>変更を保存</button><p role="status"></p>
    </form></details>
    <a data-link class="diary-primary" href="/family/report?diary=${esc(selected.id)}">${ico('diary')} この日記から報告</a>
    </article>`,'日記の詳細');
  const groups=new Map();
  for(const r of diaries) {
    const key=r.createdAt?tokyoDate(r.createdAt,{year:'numeric',month:'2-digit',day:'2-digit'}):r.time;
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(r);
  }
  return family(`<div class="diary-list-header"><span class="diary-private">${ico('lock')} 自分だけ</span>
    <button class="diary-primary" data-do="new-diary">${ico('pen')} 書く</button></div>
    <div class="diary-stream">${[...groups.values()].map(group=>`<section><h2>${esc(day(group[0]))}</h2>
      ${group.map(r=>`<article class="diary-timeline-entry"><time>${esc(r.createdAt?tokyoDate(r.createdAt,{hour:'2-digit',minute:'2-digit'}):r.time)}</time>
      <h3><a data-link href="/family/diary?entry=${esc(r.id)}">${esc(diaryTitle(r))}</a></h3>${body(r)}</article>`).join('')}</section>`).join('')||
    '<section class="diary-empty"><p>まだ日記はありません。今日のことをひとつ残してみませんか。</p><button class="diary-primary" data-do="new-diary">最初の日記を書く</button></section>'}</div>`,'日記','/family');
}
function careDiaryEditor() {
  const tabs=[['voice','録音','mic'],['text','文字','pen'],['file','ファイル','clip']];
  const recording=recorder?.state==='recording';
  return family(`<section class="diary-sheet diary-editor">
    <div class="diary-input-tabs" aria-label="入力方法">${tabs.map(([type,label,icon])=>
      `<button data-type="${type}" aria-pressed="${draft.type===type}">${ico(icon)}${label}</button>`).join('')}</div>
    ${draft.type==='voice'?`<div class="diary-recorder">
      <button data-do="record" class="${recording?'recording':''}" aria-label="${recording?'録音を終える':'録音開始'}">${ico('mic')}</button><p id="record-status" role="status"></p>
      </div>`:''}
    ${draft.preview?attachmentHTML({attachment:draft.preview}):''}
    ${draft.preview?'<button data-discard-file>添付を取り消す</button>':''}
    <label class="diary-file"><span>${ico('clip')} ${esc(draft.filename||'音声・写真・動画を添付')} <b aria-hidden="true">›</b></span>
      <input id="file" type="file" accept="audio/*,image/*,video/*">
    </label>
    ${draft.type==='text'||draft.text?`<label for="text">本文</label><textarea id="text" placeholder="今日のことを残す">${esc(draft.text)}</textarea>`:''}
    <p class="diary-privacy-row"><span class="diary-private">${ico('lock')} 自分だけ</span></p>
    <button class="diary-primary" data-do="submit">日記に保存</button><p id="care-save-status" role="status"></p>
    </section>`,'日記を残す');
}
function careDiaryReport() {
  const r = ownDiaries().find(x=>x.id===new URLSearchParams(location.search).get('diary'));
  if (!r) return inputScreen();
  const sent = state.records.find(x=>x.sourceDiary===r.id);
  const shown = sent || r;
  return family(`<a data-link href="/family/diary">← 日記へ戻る</a><h1>${sent?'報告を送りました':'共有する内容を確認'}</h1>
    ${sent?`<section class="card"><p>宛先　${esc(sent.share)}</p><p>${esc(shown.time)}</p><p>${esc(shown.text)}</p>${attachmentHTML(shown)}</section>`:
    `<form class="follow card" data-diary-report="${esc(r.id)}">
      <label>宛先<select name="audience"><option value="manager">ケアマネージャー（${managerName()}さん）</option><option value="team">ケアチーム全員</option></select></label>
      <label>送る本文<textarea name="excerpt" rows="5">${esc(r.text)}</textarea></label>
      <small>ここで本文を変えても元の日記は変わりません。送信後に日記へ書き足した内容も共有されません。</small>
      ${r.attachment?attachmentHTML(r)+'<label class="choice"><input type="checkbox" name="attach">このファイルも送る</label>':''}
      <button class="primary">報告を送る</button><p role="status"></p></form>`}`);
}
function careFamilyHistory() {
  const mine=state.grants.filter(g=>g.person===person&&g.household===familyHousehold());
  const params=new URLSearchParams(location.search), selected=params.get('kind');
  const shared=state.events.filter(e=>!selected&&!params.has('received')&&e.household===familyHousehold()&&
    familyVisits(state,person,e.id).length&&!mine.some(g=>g.event===e.id&&['支援','感謝'].includes(kindOf(g))));
  const received=mine.find(g=>g.id===params.get('received')&&kindOf(g)==='感謝');
  if(received) localStorage.setItem(careReadKey(received.id),'1');
  return family(`${back()}<h1>届いたお礼と活動の履歴</h1><div class="tabs">
    <a data-link href="/family/thanks">すべて</a>${kinds.map(k=>`<a data-link href="/family/thanks?kind=${encodeURIComponent(k)}" ${k===selected?'aria-current="page"':''}>${k} ${quantity(mine,k)}</a>`).join('')}</div>
    ${[...mine].reverse().sort((a,b)=>Number(kindOf(b)==="感謝")-Number(kindOf(a)==="感謝")).filter(g=>received?g.id===received.id:!selected||kindOf(g)===selected).map(familyGrant).join('')||(shared.length?'':'<p>この種類の履歴はまだありません。</p>')}
    ${shared.map(e=>`<article class="card"><h2>${esc(e.description)}</h2>${familyFollow(state,person,e.id,esc)}</article>`).join('')}`);
}
function familyGrant(grant) {
  const kind=kindOf(grant);
  const source=state.records.find(r=>grant.evidence?.includes(r.id)&&r.id==='XR008'&&r.share!=='自分だけ');
  const showWords=source&&grant.event==='XE007'&&grant.person==='XF03'&&kind==='感謝'&&grant.points>0;
  const words=grant.message?`<p>${esc(grant.message)}</p>`:'';
  const basis=state.records.filter(record=>grant.evidence?.includes(record.id)&&record.household===familyHousehold()&&
    (record.author===person||record.share==='家族'||record.share.split('・').includes(name(person))));
  return `<article class="${kind==='感謝'?'notice':'card'}">
    ${kind==='感謝'?' <strong>届いたお礼</strong>'+words:''}<b>${kind} ${grant.points>0?'+':''}${grant.points}</b>
    <p>${esc(state.events.find(event=>event.id===grant.event)?.description||grant.title||kind)}</p>
    <small>${grant.reviewer?`${esc(name(grant.reviewer))}さん · `:''}${esc(grant.time)} · ${esc(grant.method||'職員確認')}</small>
    ${kind!=='感謝'?words:''}
    ${showWords?`<details open><summary>お礼のきっかけ</summary>
      <p>${esc(source.time)}　千代さんの言葉</p>
      <blockquote>${esc(source.text?.match(/「.*」/)?.[0])}</blockquote>
      <small>訪問職員（${esc(name(source.author))}さん）の記録より</small></details>`:''}
    ${grant.points>0&&grant.event&&(kind==='感謝'||(kind==='支援'&&!state.grants.some(g=>g.event===grant.event&&g.person===person&&kindOf(g)==='感謝')))?familyFollow(state,person,grant.event,esc):''}
    ${grant.private?`<a data-link href="/family/diary?saved=${esc(grant.origin)}">自分の日記を開く</a>`:''}
    ${basis.length?`<details><summary>この履歴の根拠と共有先</summary>
      ${basis.map(record=>`<p>${esc(name(record.author))} · ${esc(record.time)} · ${esc(record.share)}</p><p>${esc(record.text)}</p>`).join('')}</details>`:''}</article>`;
}
async function saveCareInput(button) {
  if (button.disabled) return;
  button.disabled=true;
  const diary=route()==='/family/diary', id=draft.id ||= crypto.randomUUID();
  const who=person, household=familyHousehold(), at=new Date();
  const media=draft.file?.split('/')[0];
  const entry={id,author:who,household,diary,createdAt:at.toISOString(),time:at.toLocaleString('ja-JP'),
    medium:media==='video'?'動画':media==='image'?'写真':media==='audio'||draft.type==='voice'&&draft.preview?'音声':'文字',
    text:draft.text,attachment:draft.preview||null,share:diary?'自分だけ':'ケアマネージャー',purpose:diary?'私的な日記':'家族からの報告'};
  try {
    const thread=diary?null:draft.thread;
    await careTransaction(next=>{
      if(next.records.some(r=>r.id===id)) return false;
      const previous=!diary&&next.records.find(r=>r.author===who&&r.household===household&&
        r.purpose==='家族からの報告'&&r.share!=='自分だけ'&&!r.continuation&&
        (thread?r.id===thread:(r.text||'').trim()===entry.text.trim()&&(r.attachment||null)===entry.attachment&&
          r.createdAt?.slice(0,10)===entry.createdAt.slice(0,10)));
      if(thread&&!previous)throw Error('missing report');
      if(previous){
        if(next.records.some(r=>(r.id===previous.id||r.continuation===previous.id)&&(r.text||'').trim()===entry.text.trim()&&
          (r.attachment||null)===entry.attachment))return false;
        next.records.push({...entry,continuation:previous.id,purpose:'報告への追記'});
        return true;
      }
      next.records.push(entry);
      addGrant(next,careEntry(diary?'記録':'報告',id,who,household,{
        evidence:[id],private:diary,method:diary?'日記の保存':'報告の送信',title:diary?'日記を保存':'家族からの報告',
      }));
      return true;
    });
    if(diary) go('/family/diary');
    else { step='done';render(); }
  } catch {
    button.disabled=false;
    document.querySelector('#care-save-status').textContent='保存できませんでした。入力内容を保持しています。再試行してください。';
  }
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const openSettings = document.querySelector('.demo-tools[open]');
  if (!openSettings) return;
  openSettings.open = false;
  openSettings.querySelector('summary').focus();
});
document.addEventListener('click', e => {
  const openSettings = document.querySelector('.demo-tools[open]');
  if (openSettings && !openSettings.contains(e.target)) openSettings.open = false;
});
document.addEventListener('click', async e => {
  if (route() !== '/stage') return;
  const tab = e.target.closest('[data-stage-tab]');
  if (tab) {
    const session = loadStageSession();
    session.tab = tab.dataset.stageTab;
    if (session.tab === 'thanks') session.noticeSeen = true;
    saveStageSession(session);
    render();
    return;
  }
  const openThanks = e.target.closest('[data-stage-open-thanks]');
  if (openThanks) {
    const session = loadStageSession();
    session.tab = 'thanks';
    session.noticeSeen = true;
    session.pane = 'phone';
    saveStageSession(session);
    render();
    return;
  }
  const draft = e.target.closest('[data-stage-draft]');
  if (draft) {
    const session = loadStageSession();
    session.draft = draft.dataset.stageDraft || '';
    session.phase = 'idle';
    saveStageSession(session);
    render();
    return;
  }
  const pane = e.target.closest('[data-stage-pane]');
  if (pane) {
    const session = loadStageSession();
    session.pane = pane.dataset.stagePane;
    saveStageSession(session);
    render();
    return;
  }
  const select = e.target.closest('[data-stage-select]');
  if (select) {
    const session = loadStageSession();
    session.selected = select.dataset.stageSelect;
    session.flash = false;
    saveStageSession(session);
    render();
    return;
  }
  if (e.target.closest('[data-stage-chat]')) {
    const session = loadStageSession();
    if (session.chatSent) return;
    session.draft = 'return';
    session.phase = 'sending';
    session.tab = 'chat';
    saveStageSession(session);
    render();
    window.setTimeout(() => {
      if (route() !== '/stage') return;
      stageOffer(loadStageSession(), 'return');
      render();
    }, 500);
    return;
  }
  const reply = e.target.closest('[data-stage-reply]');
  if (reply) {
    const id = reply.dataset.stageReply;
    window.setTimeout(() => {
      if (route() !== '/stage') return;
      const next = stageReply(loadStageSession(), id);
      if (window.matchMedia('(max-width: 1099px)').matches) next.pane = 'phone';
      saveStageSession(next);
      render();
    }, 400);
    return;
  }
  const skip = e.target.closest('[data-stage-skip]');
  if (skip) {
    const session = loadStageSession();
    session.acts = {...(session.acts || {}), [skip.dataset.stageSkip]: 'deferred'};
    saveStageSession(session);
    render();
    return;
  }
  const adminTab = e.target.closest('[data-stage-admin]');
  if (adminTab) {
    const session = loadStageSession();
    session.admin = adminTab.dataset.stageAdmin;
    saveStageSession(session);
    render();
    return;
  }
  const house = e.target.closest('[data-stage-house]');
  if (house) {
    const session = loadStageSession();
    session.house = house.dataset.stageHouse;
    saveStageSession(session);
    render();
    return;
  }
  const rule = e.target.closest('[data-stage-rule]');
  if (rule) {
    const session = loadStageSession();
    session.rule = rule.dataset.stageRule;
    saveStageSession(session);
    render();
    return;
  }
  if (e.target.closest('[data-stage-send]')) {
    const button = e.target.closest('[data-stage-send]');
    const id = button.dataset.stageAct || loadStageSession().draft || 'photo';
    const session = loadStageSession();
    session.phase = 'sending';
    session.draft = id;
    session.pane = 'phone';
    saveStageSession(session);
    render();
    window.setTimeout(() => {
      if (route() !== '/stage') return;
      if (id === 'photo') stageSend(loadStageSession());
      else stageOffer(loadStageSession(), id);
      render();
      if (window.matchMedia('(max-width: 1099px)').matches) {
        window.setTimeout(() => {
          if (route() !== '/stage') return;
          const next = loadStageSession();
          next.pane = 'admin';
          saveStageSession(next);
          render();
        }, 800);
      }
    }, 640);
    return;
  }
  if (e.target.closest('[data-stage-defer]')) {
    stageDefer(loadStageSession());
    render();
    return;
  }
  const approve = e.target.closest('[data-stage-approve]');
  if (!approve || approve.disabled) return;
  approve.disabled = true;
  try {
    const changed = await careTransaction(next => stageApprove(next));
    if (!changed) {
      approve.disabled = false;
      return;
    }
    const session = loadStageSession();
    session.deferred = false;
    session.flash = false;
    session.selected = 'live';
    session.tab = 'home';
    session.notice = 'wait';
    session.noticeId = 'photo';
    session.noticeSeen = false;
    holdNotice();
    saveStageSession(session);
    render();
    window.setTimeout(() => {
      if (route() !== '/stage') return;
      const next = loadStageSession();
      next.notice = 'show';
      if (window.matchMedia('(max-width: 1099px)').matches) next.pane = 'phone';
      saveStageSession(next);
      releaseNoticeHold();
      render();
    }, 700);
  } catch {
    approve.disabled = false;
  }
});
document.addEventListener('input',e=>{
  if(e.target.id!=='roster-search') return;
  const query=e.target.value.replace(/\s/g,'').trim();
  document.querySelectorAll('[data-roster]').forEach(section=>{
    section.hidden=!section.dataset.roster.replace(/\s/g,'').includes(query);
    section.querySelector('.roster-members').hidden=!query&&!section.querySelector('.roster-house[aria-current]');
  });
});
document.addEventListener('change',e=>{
  if(e.target.id==='report-thread')draft.thread=e.target.value;
  const form=e.target.closest('#trial');
  if(form)document.querySelector('#trial-result').innerHTML=results(state,form.dataset.event,form.elements.until.value,form.elements.rule.value==='report',esc,recordHTML);
  if(e.target.matches('[data-care-thanks] select')){
    const first=name(e.target.value)?.split(/\s+/).at(-1);
    e.target.form.querySelector('[data-send-thanks]').textContent=(e.target.value?first+'さんに':'')+'お礼を送る';
    e.target.form.elements.message.value='';
  }
});
document.addEventListener('click',async e=>{
  const thanks=e.target.closest('[data-family-thanks]');
  if(thanks&&isCare20()&&route()==='/family'&&!thanks.disabled) {
    thanks.disabled=true;
    const sender=person, household=familyHousehold();
    try {
      await careTransaction(next=>{
        const target=familyActivities(next,household).find(g=>g.id===thanks.dataset.familyThanks&&g.person!==sender);
        if(!target)return false;
        return addGrant(next,careEntry('感謝',target.event,target.person,household,{
          event:target.event,evidence:target.evidence,reviewer:sender,method:'家族からの感謝',message:'助かりました。',
        }));
      });
      render();
    } catch {
      thanks.disabled=false;
      thanks.textContent='再試行';
    }
    return;
  }
  const button=e.target.closest('[data-care-support]');
  if(route()!=='/admin/reviews'||!button || !isCare20() || button.disabled) return;
  button.disabled=true;
  try {
    await careTransaction(next=>{
      const review=next.reviews.find(r=>r.id===button.dataset.careSupport);
      if(!review?.person||review.status!=='確認待ち'||!review.evidence.every(id=>next.records.some(r=>r.id===id&&r.share!=='自分だけ'&&r.household===review.household))) return false;
      const reason=review.event==='XE007'
        ? '千代さんが選びやすいよう写真を大きくし、一緒に飾る一枚を選んだことを、訪問職員の記録から確認しました。'
        : '職員が共有記録から、行動と支援した人を確認しました。';
      if(!addGrant(next,careEntry('支援',review.event,review.person,review.household,{
        event:review.event,evidence:review.evidence,reviewer:manager(),method:'職員確認',message:reason,
      }))) return false;
      review.status='発行済み';review.reviewer=manager();
      const grant=next.grants.at(-1);
      grant.confirmedAt=grant.at;
      return true;
    });
    render();
  } catch { button.disabled=false; alert('保存できませんでした。再試行してください。'); }
});
document.addEventListener('submit',async e=>{
  const form=e.target;
  if(!isCare20()||!form.matches('[data-ledger-filters],[data-care-thanks],[data-care-correct],[data-diary-edit],[data-diary-report]'))return;
  e.preventDefault();
  if((form.dataset.careThanks||form.dataset.careCorrect)&&!route().startsWith('/admin/'))return;
  if((form.dataset.diaryReport||form.dataset.diaryEdit)&&!route().startsWith('/family/'))return;
  const values=new FormData(form);
  if(form.matches('[data-ledger-filters]')) {
    go('/admin/points?'+new URLSearchParams([...values].filter(([,value])=>value)));
    return;
  }
  const button=form.querySelector('button'), status=form.querySelector('[role=status]');
  if(button.disabled)return;
  button.disabled=true;
  const who=person, household=familyHousehold();
  try {
    const changed=await careTransaction(next=>{
      if(form.dataset.diaryEdit||form.dataset.diaryReport) {
        const r=next.records.find(r=>r.id===(form.dataset.diaryEdit||form.dataset.diaryReport)&&r.author===who&&r.household===household&&(r.diary||r.medium==='日記'));
        if(!r)return false;
        if(form.dataset.diaryEdit){r.text=values.get('text').trim();return true;}
        if(next.records.some(x=>x.sourceDiary===r.id))return false;
        const id=crypto.randomUUID(), at=new Date();
        const text=values.get('excerpt').trim(), attachment=values.has('attach')?r.attachment:null;
        if(!text&&!attachment)return false;
        next.records.push({id,author:who,household,sourceDiary:r.id,diary:false,text,attachment,
          medium:attachment?r.medium:'文字',share:values.get('audience')==='team'?'ケアチーム':'ケアマネージャー',
          purpose:'家族からの報告',time:at.toLocaleString('ja-JP'),createdAt:at.toISOString()});
        return addGrant(next,careEntry('報告',r.id,who,household,{evidence:[id],method:'報告の送信',title:'日記から報告'}));
      }
      const recipient=next.people.find(p=>p.id===values.get('recipient')&&p.role==='家族');
      if(form.dataset.careThanks) {
        const event=next.events.find(x=>x.id===form.dataset.careThanks);
        const message=values.get('message').trim();
        if(!event||recipient?.household!==event.household||!message)return false;
        const evidence=event.recordIds.filter(id=>next.records.some(r=>r.id===id&&r.household===event.household&&r.share!=='自分だけ'));
        if(!evidence.length)return false;
        return addGrant(next,careEntry('感謝',event.id,recipient.id,event.household,{
          event:event.id,evidence,message,reviewer:manager(),method:'職員からの感謝',
        }));
      }
      const original=next.grants.find(g=>g.id===form.dataset.careCorrect), reason=values.get('reason').trim();
      if(!original||original.private||!['支援','感謝'].includes(kindOf(original))||original.points!==1||recipient?.household!==original.household||recipient.id===original.person||!reason||
        next.grants.some(g=>g.correctionOf===original.id))return false;
      const corrected={...original,kind:kindOf(original),origin:original.origin||original.event,person:recipient.id,reviewer:manager()};
      if(next.grants.some(g=>g.points>0&&(g.key||keyOf({...g,kind:kindOf(g),origin:g.event}))===keyOf(corrected)))return false;
      const at=new Date(), details={at:at.toISOString(),time:at.toLocaleString('ja-JP'),reviewer:manager(),
        message:reason,rule:'ルール1',correctionOf:original.id};
      next.grants.push({...original,...details,id:crypto.randomUUID(),key:null,points:-1,method:'取消'},
        {...corrected,...details,id:crypto.randomUUID(),key:keyOf(corrected),method:'訂正'});
      return true;
    });
    if(changed)render();
    else if(form.dataset.diaryReport){status.textContent='送る本文かファイルを選んでください。送信済みの場合は日記を開き直してください。';button.disabled=false;}
    else { status.textContent='すでに確定済みか、対象を確認できません。';button.disabled=false; }
  } catch { status.textContent='保存できませんでした。入力を保持しています。';button.disabled=false; }
});
render();


document.addEventListener('submit',async e=>{
  const f=e.target;
  if(f.id==='trial'){e.preventDefault();return;}
  if(!f.matches('[data-visit]'))return;
  e.preventDefault();
  if(!isCare20()||route()!=='/admin/reviews'||f.querySelector('button').disabled)return;
  const button=f.querySelector('button'), status=f.querySelector('[role=status]');
  button.disabled=true;
  const input={...Object.fromEntries(new FormData(f)),id:crypto.randomUUID(),
    type:f.dataset.visit,event:f.dataset.event,other:!!f.elements.other?.checked};
  try{
    const saved=await careTransaction(next=>appendVisit(next,input,manager(),addGrant));
    if(saved){
      render();
      const panel=document.querySelector('.follow');
      panel?.scrollIntoView({block:'start'});
      return;
    }
    status.textContent='同じ記録がないか、訪問日と確認内容を確認してください。';
  }catch{status.textContent='保存できませんでした。入力内容を確認してもう一度お試しください。';}
  button.disabled=false;
});
document.addEventListener('click',async e=>{
  if(!isCare20())return;
  if(e.target.closest('[data-discard-file]')){
    draft={...draft,preview:'',file:null,filename:''};render();
  }
  if(e.target.closest('[data-reset-care]')&&confirm('20人のデモで追加した記録、報告、履歴を消して最初の状態に戻しますか？')){
    await navigator.locks.request(CARE20_KEY,()=>{
      localStorage.removeItem(CARE20_KEY);
      for(const k of Object.keys(localStorage))if(k.startsWith(CARE20_KEY+'-read-'))localStorage.removeItem(k);
    });
    location.replace(route().startsWith('/admin')?'/admin':'/family');
  }
});
