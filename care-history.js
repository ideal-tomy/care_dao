// Dates in this demo are calendar dates in Japan, independent of browser locale.
export const day = at => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date(at));
export const outcomes = ['未確認','変化なし','改善','悪化'];
export const staff = 'XS01';
export function snapshot(state, id, until, includeReport = false) {
  const event = state.events.find(e=>e.id===id);
  if (!event) return null;
  const records = state.records.filter(r=>event.recordIds.includes(r.id) &&
    r.household===event.household && r.share!=='自分だけ' && day(r.createdAt)<=until);
  if (!records.length) return null;
  const entries = state.grants.filter(g=>g.event===id && g.household===event.household &&
    !g.private && day(g.at)<=until && g.evidence?.every(key=>records.some(r=>r.id===key)));
  const net = (kind,person)=>entries.filter(g=>g.kind===kind && (!person||g.person===person))
    .reduce((sum,g)=>sum+g.points,0);
  const actions = (state.visits||[]).filter(v=>v.event===id && day(v.at)<=until && v.date<=until);
  const visits = actions.filter(v=>v.type==='visit');
  const supports = [...new Set(entries.filter(g=>g.kind==='支援').map(g=>g.person))]
    .filter(p=>net('支援',p)>0);
  const reporter = records.find(r=>r.id==='XR021')?.author;
  return {event,records,entries,visits,supports,reporter,
    report:includeReport && reporter && !net('報告',reporter) ? 1 : 0,
    outcome:visits.at(-1)?.outcome || '未確認',
    pending:!supports.length,thanks:net('感謝')};
}

export function appendVisit(state, input, reviewer, addGrant, now = new Date()) {
  const at=now.toISOString(), today=day(at);
  const view=snapshot(state,input.event,today);
  const reason=input.reason?.trim();
  if(reviewer!==staff || !view || !reason || !input.id ||
    !/^\d{4}-\d\d-\d\d$/.test(input.date) || input.date>today ||
    !Number.isFinite(Date.parse(input.date)) || day(input.date)!==input.date ||
    input.date<day(view.records[0].createdAt) ||
    state.visits?.some(v=>v.id===input.id || (v.event===input.event && v.type===input.type &&
      v.date===input.date && v.reason===reason))) return false;
  const entry={id:input.id,event:input.event,household:view.event.household,at,date:input.date,
    subject:state.households.find(h=>h.id===view.event.household).recipientId,
    reviewer,author:reviewer,reason,type:input.type,rule:'訪問確認 1',evidence:view.records.map(r=>r.id)};
  if(input.type==='visit'){
    if(!view.supports.length || !outcomes.includes(input.outcome) ||
      !['team','actor','family'].includes(input.share))return false;
    Object.assign(entry,{actors:view.supports,share:input.share,outcome:input.outcome,
      other:!!input.other,recheck:input.other===true||input.outcome==='悪化',
      previous:view.visits.at(-1)?.id});
  }else if(input.type==='identify'){
    if(!['XE020','XE005'].includes(input.event) || !state.people.some(p=>p.id===input.actor &&
      p.household===entry.household && p.role==='家族') || view.supports.includes(input.actor) ||
      (input.event==='XE020' && (!view.pending || input.actor===view.reporter)))return false;
    entry.actor=input.actor;
    const action=input.event==='XE020'?'拡大鏡の設置':'送迎';
    if(!addGrant(state,{event:entry.event,origin:entry.event,person:input.actor,household:entry.household,
      kind:'支援',action,evidence:entry.evidence,reviewer,message:reason,method:action+'を確認',visitId:entry.id},now))return false;
    const review=state.reviews.find(r=>r.event===entry.event&&!r.person);
    if(review)Object.assign(review,{person:entry.actor,reviewer,status:'発行済み'});
  }else return false;
  (state.visits??=[]).push(entry);
  return true;
}

export function familyVisits(state,person,id){
  const h=state.people.find(p=>p.id===person)?.household;
  return (state.visits||[]).filter(v=>v.type==='visit' && v.event===id && v.household===h &&
    (v.share==='family'||(v.share==='actor'&&v.actors.includes(person))));
}
