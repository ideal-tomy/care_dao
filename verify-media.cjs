const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const b=await chromium.launch({channel:process.env.CARE_DAO_BROWSER||'msedge'});
 try{
  const p=await b.newPage({viewport:{width:390,height:700}});
  p.setDefaultTimeout(10000);
  const url=(process.env.CARE_DAO_URL||'http://127.0.0.1:4175')+'/family/report';
  await p.goto(url);
  const video=await p.evaluate(async()=>{
    const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
    const stream=canvas.captureStream(10);
    const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'});
    const chunks=[];
    recorder.ondataavailable=e=>chunks.push(e.data);
    const done=new Promise(resolve=>recorder.onstop=resolve);
    recorder.start(200);
    for(let i=0;i<16;i++){ctx.fillStyle=i%2?'blue':'yellow';ctx.fillRect(0,0,300,150);stream.getVideoTracks()[0].requestFrame();await new Promise(resolve=>setTimeout(resolve,120))}
    recorder.stop();await done;
    stream.getTracks().forEach(t=>t.stop());
    return [...new Uint8Array(await new Blob(chunks).arrayBuffer())];
  });
  assert.ok(video.length>200,'video bytes '+video.length);
  for(const [kind,file] of [
    ['img','public/demo/flower-shop.png'],
    ['video',{name:'demo.webm',mimeType:'video/webm',buffer:Buffer.from(video)}],
    ['audio',{name:'demo.wav',mimeType:'audio/wav',buffer:Buffer.from('UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==','base64')}]
  ]){
    await p.goto(url);await p.getByRole('button',{name:/ファイルを選ぶ/}).click();
    await p.setInputFiles('#file',file);
    const selector='.report-editor '+kind;
    await p.waitForFunction(s=>{const el=document.querySelector(s);return el&&(el.naturalWidth||el.readyState>0)},selector);
    await p.fill('#text','残す補足');
    await p.click('[data-do=confirm]');await p.locator(selector).waitFor();
    await p.click('[data-do=edit]');await p.click('[data-discard-file]');
    assert.equal(await p.locator(selector).count(),0);
    assert.equal(await p.inputValue('#text'),'残す補足');
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    console.log(kind,'確認・取消 OK');
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
