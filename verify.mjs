import {readFile,access} from 'node:fs/promises';
import assert from 'node:assert/strict';
const s=JSON.parse(await readFile(new URL('./data/demo/seed.json',import.meta.url))),a=JSON.parse(await readFile(new URL('./data/demo/assets.json',import.meta.url)));
const get=id=>s.records.find(x=>x.id===id), points=id=>s.grants.filter(g=>g.household===id).reduce((n,g)=>n+g.points,0);
assert.equal(points('Y'),1);assert.equal(points('N'),0);assert.equal(s.grants.length,1);assert.deepEqual(s.grants[0].evidence,['V01','A01']);assert.equal(s.grants[0].person,'ken');
assert.deepEqual(s.reviews.find(r=>r.id==='G02').evidence,['P01','V02']);assert.equal(s.reviews.find(r=>r.id==='G02').status,'確認待ち');assert.equal(s.reviews.some(r=>r.id==='H02'),false);assert.equal(get('N01').share,'自分だけ');assert.equal(get('M01').unanswered,true);assert.equal(get('V03').event,get('C02').event);
for(const r of s.records)assert.ok(r.id&&r.household&&r.author&&r.time&&r.medium&&r.share&&r.purpose);
for(const r of s.reviews)for(const id of r.evidence)assert.ok(get(id));
for(const item of a){assert.ok(item.assetId&&item.type&&item.status);if(item.path)await access(new URL('.'+item.path.replace('/demo/','/public/demo/'),import.meta.url));else assert.equal(item.status,'制作待ち')}
const grants=[...s.grants];function grant(id,event,person){if(!grants.some(g=>g.event===event&&g.person===person))grants.push({id,event,person,household:'Y',points:1})}grant('G02','E02','miki');grant('G02','E02','miki');assert.equal(grants.reduce((n,g)=>n+g.points,0),2);grant('G03','E03','ken');grant('G03','E03','ken');assert.equal(grants.reduce((n,g)=>n+g.points,0),3);assert.equal(grants.filter(g=>g.person==='ken').length,2);
console.log('初期台帳・根拠・非共有・期待ポイントを確認しました。');
