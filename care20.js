export const CARE20 = 'extended-care20';

export function importCare20(source, assets) {
  const date = new Intl.DateTimeFormat('ja-JP', {
    timeZone: source.timezone, month: 'numeric', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
  const format = at => date.format(new Date(at));
  const households = source.households.map(h => ({
    ...h, person: source.people.find(p => p.id === h.recipientId).name,
  }));
  const people = source.people.map(p => ({ ...p, household: p.householdId }));
  const records = source.records.map(r => {
    const asset = assets.find(a => a.recordId === r.id);
    return {
      id: r.id, household: r.householdId, author: r.authorId,
      time: format(r.at), createdAt: r.at, medium: r.medium,
      diary: r.purpose === '私的な日記', text: r.text || asset?.fallback,
      share: r.audience, purpose: r.purpose,
      assetStatus: asset && !asset.playable ? asset.status : null,
    };
  });
  const events = source.events.filter(e => e.visibility === 'shared').map(e => ({
    id: e.id, household: e.householdId, recordIds: e.recordIds,
    description: e.id === 'XE007' ? '千代さんと飾る写真を選んだ' : e.title,
  }));
  const sharedEvidence = (household, ids) => ids.filter(id => records.some(r =>
    r.id === id && r.household === household && r.share === 'ケアチーム'));
  const reviews = source.candidates.flatMap(c => {
    const event = events.find(e => e.id === c.eventId);
    if (!event) return [];
    const evidence = sharedEvidence(event.household, c.evidenceIds);
    if (evidence.length !== c.evidenceIds.length || !evidence.length) return [];
    return [{
      id: c.id, household: event.household, event: event.id, evidence,
      person: c.actorId, reviewer: c.reviewerId, status: c.status,
      message: c.id === 'XC007' ? '千代さんと一緒に写真を選んでくださり、ありがとうございます。' : '',
    }];
  });
  const grants = source.grants.flatMap(g => {
    const review = reviews.find(r => r.id === g.candidateId && r.event === g.eventId);
    if (!review) return [];
    const evidence = sharedEvidence(review.household, g.evidenceIds);
    if (evidence.length !== g.evidenceIds.length || !evidence.length) return [];
    return [{
      id: g.id, household: review.household, event: g.eventId, evidence,
      person: g.recipientId, reviewer: g.confirmedBy, time: format(g.at),
      points: g.points, message: g.message, correctionOf: g.corrects,
      at: g.at, kind: '支援', method: '職員確認', rule: '初期ルール',
    }];
  });
  return { scenario: CARE20, households, people, records, events, reviews, grants };
}
