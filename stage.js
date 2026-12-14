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

/** 送信だけでは支援は増えない。認める操作だけが付与する。 */
export function stageSend(session) {
  const next = {...session, sent: true, phase: 'arrived', draft: '', selected: 'live', flash: true, tab: 'home'};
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
    <div class="stage-list">${rows.map(g => {
      const title = state.events.find(e => e.id === g.event)?.description || g.title || kindOf(g);
      return `<article>
        <b>${esc(honor(state, g.person))}　${esc(kindOf(g))}</b>
        <p>${esc(title)}</p>
        <time>${esc(g.time || '')}</time>
      </article>`;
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

function methodPreview(session, state, esc) {
  const title = eventTitle(state);
  if (session.draft === 'video') {
    return `<figure><img src="/demo/flower-shop.png" alt="住宅街の花屋"></figure>
      <div class="stage-task-body">
        <h3>動画で送る</h3>
        <p class="stage-clip">動画 0:12</p>
        <p>${esc(title)}。花屋の前を歩く様子です。</p>
      </div>`;
  }
  if (session.draft === 'voice') {
    return `<div class="stage-task-body">
      <h3>音声で送る</h3>
      <p class="stage-wave" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></p>
      <p>${esc(evidenceText(state))}</p>
    </div>`;
  }
  return `<figure><img src="/demo/flower-shop.png" alt="住宅街の花屋"></figure>
    <div class="stage-task-body">
      <h3>写真で送る</h3>
      <p>${esc(title)}。千代さんと一緒に、飾る写真を選びました。</p>
    </div>`;
}

function phoneCompose(state, session, esc) {
  const sending = session.phase === 'sending';
  return `<h2>送る内容</h2>
    <article class="stage-task">${methodPreview(session, state, esc)}
      <div class="stage-task-body">
        <button type="button" class="stage-primary" data-stage-send ${sending ? 'disabled' : ''}>${sending ? '送っています' : 'ケアマネージャーに送る'}</button>
        ${sending ? '' : '<button type="button" class="stage-secondary" data-stage-draft="">選び直す</button>'}
      </div>
    </article>`;
}

function phoneHome(state, session, esc) {
  const status = stageStatus(state, session);
  const title = eventTitle(state);
  const notice = session.notice === 'show' && !session.noticeSeen
    ? `<button type="button" class="stage-notice" data-stage-open-thanks>ねぎらいが届きました<small>${esc(title)}</small></button>`
    : '';
  if (session.phase === 'sending' || (session.draft && status === 'hidden')) return phoneCompose(state, session, esc) + pastList(state, esc);
  if (status === 'hidden') {
    return `<h2>今日の様子を送る</h2>
      <p>ケアマネージャーへ、写真・動画・音声のどれかで届けます。</p>
      <div class="stage-methods">
        <button type="button" data-stage-draft="photo">${esc('写真で送る')}<small>飾る写真</small></button>
        <button type="button" data-stage-draft="video">${esc('動画で送る')}<small>歩く様子</small></button>
        <button type="button" data-stage-draft="voice">${esc('音声で送る')}<small>今日の声</small></button>
      </div>
      ${pastList(state, esc)}`;
  }
  const sent = status === 'confirmed'
    ? `<p class="stage-status sent" role="status">送りました。確認が終わりました</p>`
    : `<p class="stage-status sent" role="status">送りました。ケアチームが確認しています</p>`;
  return `${notice}${sent}
    <article class="stage-task">
      <figure><img src="/demo/flower-shop.png" alt="住宅街の花屋"></figure>
      <div class="stage-task-body"><h3>${esc(title)}</h3><p>千代さんと一緒に、飾る写真を選びました。</p></div>
    </article>
    ${pastList(state, esc)}`;
}

function phoneDiary(state, esc) {
  const rows = state.records
    .filter(r => r.author === STAGE_PERSON && (r.diary || r.medium === '日記' || r.purpose === '私的な日記'))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return `<h2>日記</h2>
    <p>花さんの記録を読みます。この画面では新しい日記は書けません。</p>
    <div class="stage-list">${rows.map(r => `<article>
      <b>${esc(r.purpose || r.medium || '日記')}</b>
      <p>${esc(r.text || '（本文なし）')}</p>
      <time>${esc(r.time || '')}</time>
    </article>`).join('') || '<p>日記はまだありません。</p>'}</div>`;
}

function phoneChat(state, esc) {
  const rows = state.records
    .filter(r => r.household === STAGE_HOUSEHOLD && r.medium === 'チャット' && r.share !== '自分だけ')
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  return `<h2>チャット</h2>
    <p>ケアマネージャーとの連絡を読みます。</p>
    <div class="stage-list">${rows.map(r => `<article>
      <b>${esc(shortName(state, r.author))}さん</b>
      <p>${esc(r.text || '')}</p>
      <time>${esc(r.time || '')}</time>
    </article>`).join('') || '<p>まだ連絡はありません。</p>'}</div>`;
}

function phoneThanks(state, session, esc) {
  const status = stageStatus(state, session);
  const grant = [...state.grants].reverse().find(g =>
    g.event === STAGE_EVENT && g.person === STAGE_PERSON && kindOf(g) === '支援' && g.points > 0);
  const letter = status === 'confirmed' && grant ? `<article class="stage-letter">
      <b>橋本さんから</b>
      <h3>${esc(eventTitle(state))}</h3>
      <p>${esc(grant.message || '')}</p>
      <time>${esc(grant.time || '')}</time>
    </article>` : '';
  return `<h2>ねぎらい</h2>
    ${letter}
    ${pastList(state, esc) || (letter ? '' : '<p>まだ届いたねぎらいはありません。</p>')}`;
}

function unreadCount(state, session) {
  const past = pastActivities(state).length;
  const fresh = session.notice === 'show' && !session.noticeSeen ? 1 : 0;
  return past + fresh;
}

function phoneBody(state, session, esc) {
  if (session.tab === 'diary') return phoneDiary(state, esc);
  if (session.tab === 'chat') return phoneChat(state, esc);
  if (session.tab === 'thanks') return phoneThanks(state, session, esc);
  return phoneHome(state, session, esc);
}

function ledgerRows(state, esc) {
  return [...state.grants]
    .filter(g => !g.private && g.points > 0)
    .sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))
    .slice(0, 8)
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
  const live = liveRow(state, session, esc);
  const ledger = ledgerRows(state, esc);
  return `<div class="stage-page" data-pane="${esc(session.pane)}">
    <div class="stage-bar">
      <a data-link href="/">← 入口へ</a>
      <h1>体験：報告と確認</h1>
      <span></span>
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
      <section class="stage-admin" aria-label="届いた記録">
        <header>
          <h2>届いた記録</h2>
          <p>支援 ${supportCount(state)}件</p>
        </header>
        <div class="stage-log">
          ${live || ''}
          ${ledger || '<p class="stage-empty">まだ付与された記録はありません。</p>'}
        </div>
        ${reviewPanel(state, session, esc)}
      </section>
    </div>
  </div>`;
}
