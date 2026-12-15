import { addGrant, kindOf, quantity } from './contributions.js';

export const STAGE_PERSON = 'XF03';
export const STAGE_EVENT = 'XE007';
export const STAGE_REVIEW = 'XC007';
export const STAGE_EVIDENCE = 'XR008';
export const STAGE_HOUSEHOLD = 'XH01';
const SESSION_KEY = 'care-dao-stage-v1';
const memoryStore = new Map();

function storage() {
  try {
    if (typeof sessionStorage !== 'undefined') return sessionStorage;
  } catch {}
  return {
    getItem: key => memoryStore.has(key) ? memoryStore.get(key) : null,
    setItem: (key, value) => memoryStore.set(key, String(value)),
    removeItem: key => memoryStore.delete(key),
  };
}

const defaultSession = () => ({
  sent: false,
  deferred: false,
  tab: 'home',
  pane: 'phone',
  selected: 'ledger',
  flash: false,
  draft: '',
  phase: 'idle',
  notice: '',
  noticeSeen: false,
  admin: 'judge',
  chatSent: false,
  rule: 'support',
  house: 'XH01',
  acts: {},
  notices: [],
  noticeId: '',
});

let noticeHold = false;
export function holdNotice() { noticeHold = true; }
export function releaseNoticeHold() { noticeHold = false; }

export function loadStageSession() {
  try {
    const raw = JSON.parse(storage().getItem(SESSION_KEY) || 'null');
    return {...defaultSession(), ...(raw && typeof raw === 'object' ? raw : {})};
  } catch {
    return defaultSession();
  }
}

export function saveStageSession(session) {
  storage().setItem(SESSION_KEY, JSON.stringify(session));
}
export function resetStageSession() {
  const session = defaultSession();
  saveStageSession(session);
  return session;
}

function shortName(state, id) {
  return (state.people.find(p => p.id === id)?.name || id).replace(/さん$/, '').split(/\s+/).at(-1);
}

function honor(state, id) {
  return shortName(state, id) + 'さん';
}

function reviewOf(state) {
  return state.reviews.find(r => r.id === STAGE_REVIEW);
}

function supportGranted(state) {
  return state.grants.some(g =>
    g.event === STAGE_EVENT && g.person === STAGE_PERSON && kindOf(g) === '支援' && g.points > 0);
}

function evidenceText(state) {
  return state.records.find(r => r.id === STAGE_EVIDENCE)?.text
    || '千代さん「花が写真を大きくして、二人で飾る一枚を選んだよ」';
}

function eventTitle(state) {
  return state.events.find(e => e.id === STAGE_EVENT)?.description || '千代さんと飾る写真を選んだ';
}

function stageStatus(state, session) {
  if (supportGranted(state) || reviewOf(state)?.status === '発行済み') return 'confirmed';
  if (session.deferred) return 'deferred';
  if (session.sent) return 'pending';
  return 'hidden';
}

function actState(state, session, id) {
  if (id === 'photo') {
    const status = stageStatus(state, session);
    if (status === 'confirmed') return 'thanks';
    if (status === 'deferred') return 'deferred';
    if (status === 'pending') return 'pending';
    return 'hidden';
  }
  return session.acts?.[id] || 'hidden';
}

/** 送信だけでは支援は増えない。認める操作だけが付与する。 */
export const ACTS = [
  {id:'photo', channel:'写真', title:'千代さんと飾る写真を選んだ', detail:'飾る一枚を、千代さんと一緒に選びました。', send:'ケアマネージャーに送る'},
  {id:'medicine', channel:'音声', title:'朝の薬の時間を声で残した', detail:'千代さんが飲みやすいよう、薬を手元に置きました。', send:'この声を報告に使う', reply:'薬を手元に置いてくださったことを受け取りました。'},
  {id:'walk', channel:'動画', title:'好きな道の様子を動画で送った', detail:'花屋の角を、千代さんの好きな道で歩きました。動画 0:18', send:'この動画を送る', reply:'好きな道を歩けた様子を受け取りました。'},
  {id:'return', channel:'チャット', title:'帰りの時間をチャットで伝えた', detail:'帰りは11時になると伝えました。', send:'この連絡を送る', reply:'11時、承知しました。千代さんにも伝えます。'},
];

export function actBy(id) {
  return ACTS.find(item => item.id === id);
}

export function stageSend(session) {
  const acts = {...(session.acts || {}), photo:'pending'};
  const next = {...session, sent:true, phase:'arrived', draft:'', selected:'live', flash:true, admin:'judge', acts};
  saveStageSession(next);
  return next;
}

export function stageOffer(session, id) {
  const acts = {...(session.acts || {}), [id]:'pending'};
  const next = {...session, acts, phase:'arrived', draft:'', flash:true, admin:'judge', chatSent: id==='return' || session.chatSent};
  saveStageSession(next);
  return next;
}

export function stageReply(session, id) {
  const act = actBy(id);
  const where = act?.channel === 'チャット' ? 'chat' : 'thanks';
  const acts = {...(session.acts || {}), [id]: where === 'chat' ? 'replied' : 'thanks'};
  const notices = [...(session.notices || []), {id, text: act?.reply || act?.title || '', where}];
  const next = {...session, acts, notices, notice:'show', noticeSeen:false, noticeId:id, admin:'judge'};
  saveStageSession(next);
  return next;
}

export function stageDefer(session) {
  const next = {...session, deferred: true, selected: 'live', flash: false};
  saveStageSession(next);
  return next;
}

export function stageApprove(state, now = new Date()) {
  const review = reviewOf(state);
  if (!review || review.status !== '確認待ち') return false;
  if (!review.person || !review.evidence?.length) return false;
  const reason = '千代さんが選びやすいよう写真を大きくし、一緒に飾る一枚を選んだことを、訪問職員の記録から確認しました。';
  if (!addGrant(state, {
    kind: '支援',
    origin: STAGE_EVENT,
    person: STAGE_PERSON,
    household: STAGE_HOUSEHOLD,
    event: STAGE_EVENT,
    evidence: review.evidence,
    reviewer: 'XS01',
    method: '職員確認',
    message: reason,
  }, now)) return false;
  review.status = '発行済み';
  review.reviewer = 'XS01';
  const grant = state.grants.at(-1);
  grant.confirmedAt = grant.at;
  return true;
}

export function supportCount(state) {
  return quantity(state.grants, '支援');
}

function pastActivities(state) {
  return [...state.grants]
    .filter(g => g.household === STAGE_HOUSEHOLD && g.points > 0 && !g.private
      && !(g.event === STAGE_EVENT && g.person === STAGE_PERSON && kindOf(g) === '支援'))
    .sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))
    .slice(0, 2);
}

function pastList(state, esc) {
  const rows = pastActivities(state);
  if (!rows.length) return '';
  return `<section class="stage-past"><h2>届いている記録</h2>
    <div class="stage-record-list">${rows.map(g => {
      const title = state.events.find(e => e.id === g.event)?.description || g.title || kindOf(g);
      return `<details class="stage-record-row">
        <summary><time>${esc(g.time || '')}</time><span>${esc(title)}</span></summary>
        <p>${esc(honor(state, g.person))}　${esc(kindOf(g))}</p>
      </details>`;
    }).join('')}</div></section>`;
}

function phoneNav(ico, tab, badge) {
  const items = [
    ['home', 'ホーム', 'home'],
    ['diary', '日記', 'book'],
    ['chat', 'チャット', 'chat'],
    ['thanks', 'ねぎらい', 'thanks'],
  ];
  return `<nav class="stage-phone-nav" aria-label="家族画面のメニュー">
    ${items.map(([id, label, icon]) =>
      `<button type="button" data-stage-tab="${id}" ${tab === id ? 'aria-current="page"' : ''}>
        ${ico(icon)}<span>${label}${id === 'thanks' && badge ? `<span class="stage-badge">${badge}</span>` : ''}</span></button>`).join('')}
  </nav>`;
}

function methodPreview(session, esc) {
  const act = actBy(session.draft) || actBy('photo');
  if (act.id === 'walk') {
    return `<figure><img src="/demo/flower-shop.png" alt="住宅街の花屋"></figure>
      <div class="stage-task-body"><h3>${esc(act.title)}</h3><p class="stage-clip">動画 0:18</p><p>${esc(act.detail)}</p></div>`;
  }
  if (act.id === 'medicine') {
    return `<div class="stage-task-body"><h3>${esc(act.title)}</h3>
      <p class="stage-wave" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></p>
      <p>${esc(act.detail)}</p></div>`;
  }
  if (act.id === 'return') return `<div class="stage-task-body"><h3>${esc(act.title)}</h3><p>${esc(act.detail)}</p></div>`;
  return `<figure><img src="/demo/flower-shop.png" alt="住宅街の花屋"></figure>
    <div class="stage-task-body"><h3>${esc(act.title)}</h3><p>${esc(act.detail)}</p></div>`;
}

function phoneCompose(session, esc) {
  const sending = session.phase === 'sending';
  const act = actBy(session.draft) || actBy('photo');
  return `<h2>送る内容</h2>
    <article class="stage-task">${methodPreview(session, esc)}
      <div class="stage-task-body">
        <button type="button" class="stage-primary" data-stage-send data-stage-act="${act.id}" ${sending ? 'disabled' : ''}>${sending ? '送っています' : esc(act.send)}</button>
        ${sending ? '' : '<button type="button" class="stage-secondary" data-stage-draft="">選び直す</button>'}
      </div>
    </article>`;
}

function phoneHome(state, session, esc) {
  const notice = session.notice === 'show' && !session.noticeSeen
    ? `<button type="button" class="stage-notice" data-stage-open-thanks>${session.noticeId === 'return' ? '返信が届きました' : 'ねぎらいが届きました'}<small>${esc((actBy(session.noticeId) || {}).title || eventTitle(state))}</small></button>`
    : '';
  if (session.phase === 'sending' || session.draft) return notice + phoneCompose(session, esc);
  return `${notice}<h2>今日の世話を届ける</h2>
    <p>ケアマネージャーが受け取りたくなる様子を、種類を選んで送ります。</p>
    <div class="stage-methods">${ACTS.map(act => {
      const status = actState(state, session, act.id);
      const label = status === 'hidden' ? '未送信' : status === 'pending' ? '送りました' : status === 'replied' ? '返信が届いた' : status === 'deferred' ? '確認中' : '届きました';
      return `<button type="button" data-stage-draft="${act.id}" ${status === 'hidden' ? '' : 'disabled'}>${act.channel}で送る<small>${esc(act.title)}</small><b>${label}</b></button>`;
    }).join('')}</div>`;
}

function phoneDiary(state, session, esc) {
  const sending = session.phase === 'sending' && session.draft === 'medicine';
  const status = actState(state, session, 'medicine');
  const action = status === 'hidden'
    ? `<button type="button" class="stage-primary" data-stage-send data-stage-act="medicine" ${sending ? 'disabled' : ''}>${sending ? '送っています' : 'この日記を報告に使う'}</button>`
    : `<p class="stage-status sent" role="status">${status === 'thanks' ? 'ねぎらいが届きました' : '送りました。ケアチームが確認しています'}</p>`;
  return `<h2>日記</h2>
    <article class="stage-task"><div class="stage-task-body">
      <h3>朝の薬の時間</h3>
      <p class="stage-wave" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></p>
      <p>千代さんが飲みやすいよう、薬を手元に置きました。</p>
      ${action}
    </div></article>`;
}

function phoneChat(state, session, esc) {
  const rows = state.records
    .filter(r => r.household === STAGE_HOUSEHOLD && r.medium === 'チャット' && r.share !== '自分だけ')
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')))
    .slice(-2);
  const sending = session.phase === 'sending' && session.draft === 'return';
  const sent = actState(state, session, 'return') !== 'hidden';
  const replies = (session.notices || []).filter(item => item.where === 'chat');
  const bubble = (who, text, mine = false) => `<div class="stage-chat-row${mine ? ' is-mine' : ''}">
      <div class="stage-chat-meta"><b>${esc(who)}</b></div>
      <article class="stage-chat-bubble"><p>${esc(text || '')}</p></article>
    </div>`;
  return `<h2>チャット</h2>
    <div class="stage-chat">${rows.map(r => bubble(`${shortName(state, r.author)}さん`, r.text || '')).join('')}
    ${sent ? bubble('花さん', actBy('return').detail, true) : ''}
    ${replies.map(item => bubble('橋本さん', item.text)).join('')}</div>
    ${sent ? '' : `<form class="stage-composer"><p>${esc(actBy('return').detail)}</p>
      <button type="button" class="stage-primary" data-stage-send data-stage-act="return" ${sending ? 'disabled' : ''}>${sending ? '送っています' : 'この連絡を送る'}</button>
    </form>`}`;
}

function phoneThanks(state, session, esc) {
  const status = stageStatus(state, session);
  const grant = [...state.grants].reverse().find(g =>
    g.event === STAGE_EVENT && g.person === STAGE_PERSON && kindOf(g) === '支援' && g.points > 0);
  const letter = status === 'confirmed' && grant ? `<details class="stage-record-row" open>
      <summary><time>${esc(grant.time || '')}</time><span>${esc(eventTitle(state))}</span></summary>
      <p>橋本さんから</p>
      <p>${esc(grant.message || '')}</p>
    </details>` : '';
  const letters = (session.notices || []).filter(item => item.where === 'thanks').map(item => `<details class="stage-record-row" open>
      <summary><time>いま</time><span>${esc(actBy(item.id)?.title || '')}</span></summary>
      <p>橋本さんから</p>
      <p>${esc(item.text)}</p>
    </details>`).join('');
  return `<h2>ねぎらい</h2>
    <div class="stage-record-list">${letter}${letters}</div>
    ${pastList(state, esc) || (letter || letters ? '' : '<p class="empty-note">まだ届いたねぎらいはありません。</p>')}`;
}

function unreadCount(state, session) {
  const past = pastActivities(state).length;
  const fresh = session.notice === 'show' && !session.noticeSeen ? 1 : 0;
  return past + fresh;
}

function phoneBody(state, session, esc) {
  if (session.tab === 'diary') return phoneDiary(state, session, esc);
  if (session.tab === 'chat') return phoneChat(state, session, esc);
  if (session.tab === 'thanks') return phoneThanks(state, session, esc);
  return phoneHome(state, session, esc);
}

function judgeHeadline(state, session) {
  const status = stageStatus(state, session);
  if (status === 'pending') return '届いた記録は未確認です。人が認めるまで、貢献にはなりません。';
  const waiting = ACTS.find(act => act.id !== 'photo' && actState(state, session, act.id) === 'pending');
  if (waiting) return `${waiting.title}は届きました。人が返すまで、スマホには届きません。`;
  if (session.noticeId && session.noticeId !== 'photo' && ['thanks', 'replied'].includes(actState(state, session, session.noticeId))) {
    return 'スマホへ言葉を返しました。支援の件数は変わっていません。';
  }
  if (status === 'confirmed') return '千代さんの言葉で確認できたので、花さんに届いた。';
  if (status === 'deferred') return '今回は見送りました。花さんの写真は、まだ貢献になっていません。';
  const answered = ACTS.find(act => act.id !== 'photo' && ['thanks', 'replied'].includes(actState(state, session, act.id)));
  if (answered) return 'スマホへ言葉を返しました。支援の件数は変わっていません。';
  return '今の制度では、花さんが千代さんと選んだ写真は、まだ誰の貢献にもなっていない。';
}

function ledgerRows(state, esc) {
  return [...state.grants]
    .filter(g => !g.private && g.points > 0)
    .sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))
    .slice(0, 4)
    .map(g => {
      const title = state.events.find(e => e.id === g.event)?.description || g.title || kindOf(g);
      return `<button type="button" class="stage-log-row" data-stage-select="ledger" aria-current="false">
        <time>${esc((g.time || '').split(' ').at(-1) || g.time || '')}</time>
        <span><span class="who">${esc(honor(state, g.person))}</span>
        <span class="event">${esc(title)}</span></span>
        <span class="state done">${esc(kindOf(g))} +${g.points}</span>
      </button>`;
    }).join('');
}

function liveRow(state, session, esc) {
  const status = stageStatus(state, session);
  if (status === 'hidden') return '';
  const label = status === 'confirmed' ? '確認できた'
    : status === 'deferred' ? '見送り' : '未確認';
  const cls = status === 'confirmed' ? 'done' : status === 'deferred' ? 'skip' : 'pending';
  const current = session.selected === 'live' ? 'true' : 'false';
  const fresh = session.flash || session.notice === 'wait' ? ' fresh' : '';
  return `<button type="button" class="stage-log-row${fresh}" data-stage-select="live" aria-current="${current}">
    <time>いま</time>
    <span><span class="who">${esc(honor(state, STAGE_PERSON))}</span>
    <span class="event">${esc(eventTitle(state))}</span></span>
    <span class="state ${cls}">${label}</span>
  </button>`;
}

function chatRow(session, esc) {
  if (!session.chatSent) return '';
  return `<div class="stage-log-row static">
    <time>いま</time>
    <span><span class="who">${esc('花さん')}</span>
    <span class="event">チャットの連絡</span></span>
    <span class="state skip">連絡</span>
  </div>
  <p class="stage-chat-note">連絡は届きました。支援の対象にはしません。</p>`;
}

function adminHouse(state, session, esc) {
  const current = session.house || STAGE_HOUSEHOLD;
  const houses = state.households.map(h =>
    `<button type="button" data-stage-house="${esc(h.id)}" ${h.id === current ? 'aria-pressed="true"' : ''}>${esc(h.name)}</button>`).join('');
  const members = state.people.filter(p => p.household === current && p.role === '家族').slice(0, 6);
  const rows = members.map(p => {
    const support = state.grants.filter(g => g.person === p.id && g.points > 0 && kindOf(g) === '支援').length;
    return `<tr><th scope="row">${esc(shortName(state, p.id))}さん</th><td>${esc(p.relationship || p.role || '')}</td><td>${support}</td></tr>`;
  }).join('');
  return `<div class="stage-admin-body">
    <h2>世帯</h2>
    <div class="stage-houses">${houses}</div>
    <table class="stage-members"><thead><tr><th>名前</th><th>続柄</th><th>支援</th></tr></thead><tbody>${rows}</tbody></table>
  </div>`;
}

function adminRules(session) {
  const report = session.rule === 'report';
  return `<div class="stage-admin-body">
    <h2>ルール</h2>
    <p>森家の拡大鏡です。同じ記録で比べます。履歴は変わりません。</p>
    <div class="stage-rule-choices">
      <button type="button" data-stage-rule="support" ${session.rule === 'support' ? 'aria-pressed="true"' : ''}>確認できた支援だけを届ける</button>
      <button type="button" data-stage-rule="report" ${report ? 'aria-pressed="true"' : ''}>置き場所を伝えたことも報告に含める</button>
    </div>
    <dl class="stage-rule-result">
      <div><dt>玲奈さんの報告</dt><dd>${report ? '1件追加の見込み' : '今回の加算なし'}</dd></div>
      <div><dt>置いた人</dt><dd>未確認のまま</dd></div>
    </dl>
  </div>`;
}

function adminJudge(state, session, esc) {
  const cards = ACTS.map(act => {
    const status = actState(state, session, act.id);
    if (status === 'hidden') return '';
    const label = status === 'pending' ? '未確認' : status === 'deferred' ? '見送り' : status === 'replied' ? '返信済み' : '届いた';
    const cls = status === 'pending' ? 'pending' : status === 'deferred' ? 'skip' : 'done';
    const actions = status !== 'pending' ? '' : act.id === 'photo'
      ? `<div class="stage-actions"><button type="button" class="approve" data-stage-approve>支援として認める</button><button type="button" class="defer" data-stage-defer>見送る</button></div>`
      : act.channel === 'チャット'
        ? `<div class="stage-actions"><button type="button" class="approve" data-stage-reply="${act.id}">チャットで返す</button><button type="button" class="defer" data-stage-skip="${act.id}">支援にはしない</button></div>`
        : `<div class="stage-actions"><button type="button" class="approve" data-stage-reply="${act.id}">ねぎらいを届ける</button><button type="button" class="defer" data-stage-skip="${act.id}">見送る</button></div>`;
    return `<article class="stage-case ${session.flash && status === 'pending' ? 'fresh' : ''}">
      <button type="button" class="stage-log-row" data-stage-select="${act.id}">
        <time>いま</time>
        <span><span class="who">${esc(honor(state, STAGE_PERSON))}</span><span class="event">${esc(act.title)}</span></span>
        <span class="state ${cls}">${label}</span>
      </button>
      <p>${esc(act.detail)}</p>
      ${act.id === 'photo' && status === 'pending' ? `<p>根拠　${esc(evidenceText(state))}</p><p class="stage-review-note">ルールに基づく見本で、自動では決まりません。認めると支援が1件増えます。</p>` : ''}
      ${act.id !== 'photo' && status === 'pending' ? '<p class="stage-review-note">言葉や返信はスマホに届きます。支援の件数は増えません。</p>' : ''}
      ${actions}
    </article>`;
  }).join('');
  return `<div class="stage-admin-body">
    <h2>${esc(judgeHeadline(state, session))}</h2>
    <p class="stage-count">支援 ${supportCount(state)}件</p>
    ${cards || '<p>家族のスマホから世話が届くと、ここに判断が出ます。</p>'}
    <div class="stage-log">${ledgerRows(state, esc)}</div>
  </div>`;
}

function reviewPanel(state, session, esc) {
  const status = stageStatus(state, session);
  if (status === 'hidden' || session.selected !== 'live') return '';
  const canDecide = status === 'pending';
  const arrive = session.flash ? ' arrive' : '';
  return `<section class="stage-review${arrive}" aria-label="検討">
    <h3>検討</h3>
    <dl>
      <div><dt>いま起きていること</dt>
        <dd>写真だけでは、だれの行為か確定できません。</dd></div>
      <div><dt>判断に使う根拠</dt>
        <dd>${esc(evidenceText(state))}</dd></div>
      <div><dt>いまの制度だと</dt>
        <dd>${status === 'confirmed'
          ? '支援として確認済みです。件数は人が認めた結果です。'
          : '支援も感謝も増えません。人が認めるまで件数は変わりません。'}</dd></div>
      <div><dt>認めた場合の副作用</dt>
        <dd>ここで支援にすると、写っただけの投稿も対象になり得ます。</dd></div>
    </dl>
    <p class="stage-review-note">ルールに基づく見本で、自動では決まりません。</p>
    ${canDecide ? `<div class="stage-actions">
      <button type="button" class="approve" data-stage-approve>支援として認める</button>
      <button type="button" class="defer" data-stage-defer>見送る</button>
    </div>` : status === 'confirmed'
      ? '<p class="stage-status thanks" role="status">支援として確認できました</p>'
      : '<p class="stage-status sent" role="status">今回は見送りました。件数は増えていません</p>'}
  </section>`;
}

export function renderStage(state, {esc, ico}) {
  let session = loadStageSession();
  const confirmed = supportGranted(state) || reviewOf(state)?.status === '発行済み';
  if (confirmed) {
    if (session.deferred) session = {...session, deferred: false};
    if (session.notice === 'wait' && !noticeHold) session = {...session, notice: 'show'};
    saveStageSession(session);
  }
  const badge = unreadCount(state, session);
  const clock = new Intl.DateTimeFormat('ja-JP', {hour: '2-digit', minute: '2-digit', hour12: false}).format(new Date());
  const adminView = session.admin === 'house' ? adminHouse(state, session, esc)
    : session.admin === 'rules' ? adminRules(session)
    : adminJudge(state, session, esc);
  const adminNav = [['judge', 'いまの判断'], ['house', '世帯'], ['rules', 'ルール']].map(([id, label]) =>
    `<button type="button" data-stage-admin="${id}" ${session.admin === id ? 'aria-current="page"' : ''}>${label}</button>`).join('');
  return `<div class="stage-page" data-pane="${esc(session.pane)}">
    <div class="stage-bar">
      <div class="stage-title">
        <h1>むすぶケア</h1>
        <p>いつもの気遣いを記録し、ケアチームが確認して、ねぎらいを届ける。</p>
      </div>
    </div>
    <div class="stage-mobile-switch" role="group" aria-label="画面の切替">
      <button type="button" data-stage-pane="phone" aria-pressed="${session.pane === 'phone'}">スマホ</button>
      <button type="button" data-stage-pane="admin" aria-pressed="${session.pane === 'admin'}">管理</button>
    </div>
    <div class="stage-layout">
      <div class="stage-phone-col">
        <div class="stage-device" aria-label="花さんのスマホ">
          <div class="stage-device-status"><span>${esc(clock)}</span><span>むすぶケア</span></div>
          <div class="stage-screen">
            <header class="stage-phone-top">
              <span class="stage-phone-brand">${ico('logo')}むすぶケア</span>
              <button type="button" class="stage-bell" data-stage-open-thanks aria-label="届いたねぎらい">${ico('bell')}${badge ? `<span class="stage-badge">${badge}</span>` : ''}</button>
            </header>
            <div class="stage-phone-body">${phoneBody(state, session, esc)}</div>
            ${phoneNav(ico, session.tab, badge)}
          </div>
          <div class="stage-device-home" aria-hidden="true"></div>
        </div>
      </div>
      <div class="stage-pc" aria-label="ケアチームのパソコン">
        <div class="stage-pc-bar"><span class="stage-pc-dots" aria-hidden="true"></span><span>むすぶケア　ケアチーム</span></div>
        <section class="stage-pc-screen" aria-label="ケアチームの管理">
          <nav class="stage-admin-nav" aria-label="管理のメニュー">${adminNav}</nav>
          ${adminView}
        </section>
      </div>
    </div>
  </div>`;
}
