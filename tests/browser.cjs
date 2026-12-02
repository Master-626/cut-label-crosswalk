'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {spawn}=require('node:child_process'),{createInterface}=require('node:readline'),{createHash}=require('node:crypto'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
async function localServer(){
  const child=spawn(process.execPath,['cli.mjs','serve','--port','0'],{cwd:root,stdio:['ignore','pipe','pipe'],windowsHide:true});
  let log='';child.stderr.on('data',b=>{log+=String(b).slice(0,400)});
  try{const url=await new Promise((resolve,reject)=>{
    const rl=createInterface({input:child.stdout}),timer=setTimeout(()=>done(reject,Error('Local server timeout: '+log)),15000);
    function done(fn,value){clearTimeout(timer);rl.close();fn(value);}
    rl.on('line',line=>{const m=line.match(/http:\/\/127\.0\.0\.1:\d+\//);if(m)done(resolve,m[0]);});
    child.once('error',e=>done(reject,e));child.once('exit',()=>done(reject,Error('Server exited: '+log)));
  });return {child,url};}catch(e){child.kill();throw e;}
}
(async()=>{
  const {child,url}=await localServer();let browser;
  try{
    browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'});
    const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),p=await ctx.newPage();
    p.setDefaultTimeout(8500);
    const errors=[],bad=[],remote=[],dialogs=[];let accept=true;
    p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('response',r=>{if(r.status()>=400)bad.push(r.url())});
    p.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))remote.push(r.url())});
    p.on('dialog',async d=>{dialogs.push(d.message());if(accept)await d.accept();else await d.dismiss()});
    const l=s=>p.locator(s),click=s=>l(s).click(),fill=(s,v)=>l(s).fill(v),pick=(s,v)=>l(s).selectOption(v);
    const msg=t=>p.waitForFunction(t=>document.getElementById('feedback').textContent.includes(t),t);
    const card=tag=>click('#tag-rack button[data-tag="'+tag+'"]'),target=id=>click('#candidate-list [data-to="'+id+'"]');
    const put=(id,name,data)=>l(id).setInputFiles({name,mimeType:name.endsWith('.csv')?'text/csv':'application/json',buffer:Buffer.from(data)});
    const download=async id=>{const [d]=await Promise.all([p.waitForEvent('download'),click(id)]);assert.equal(await d.failure(),null);return fs.readFile(await d.path(),'utf8')};
    const demo=JSON.parse(await fs.readFile(path.join(root,'examples/case.json'),'utf8'));
    await p.goto(url);await l('#tag-rack button').first().waitFor();
    assert.equal(await l('#tag-rack button').count(),6);assert.equal(await l('#demand-rail .rail-row').count(),6);
    await card('R-01');assert.match(await l('#inspection').innerText(),/Multiple candidates/);assert(await l('#assign-tag').isDisabled());
    await target('42');await click('#compare-fields summary');assert.match(await l('#compare-fields').innerText(),/Width edge 2/);assert.match(await l('#compare-fields').innerText(),/Birch tape/);await click('#compare-fields summary');
    await click('#full-evidence summary');assert.match(await l('#full-evidence pre').innerText(),/"oldLines"/);await click('#full-evidence summary');
    if(process.env.CUT_LABEL_QA_SCREENSHOT)await p.screenshot({path:process.env.CUT_LABEL_QA_SCREENSHOT});
    await fill('#reviewer','Casey');await fill('#assign-note','=Shop note: both faces and front edge checked');await click('#assign-tag');await msg('Allocation recorded');
    assert.match(await l('#demand-rail [data-to="42"]').innerText(),/1\/1 · 0 open/);
    await card('R-02');await target('42');assert(await l('#assign-tag').isDisabled());assert.match(await l('#candidate-facts').innerText(),/No remaining capacity/);
    await target('43');assert(await l('#assign-tag').isEnabled());
    await card('R-04');await target('45');assert.equal(await l('#assign-tag').count(),0);await click('#compare-fields summary');
    assert.deepEqual(await l('#compare-fields tr.diff td:first-child').allTextContents(),['Length edge 1','Length edge 2']);
    await card('R-05');await target('16');assert.match(await l('#candidate-facts').innerText(),/Finished Length/);assert.equal(await l('#assign-tag').count(),0);
    await card('R-06');assert.match(await l('#inspection').innerText(),/No match/);
    await click('#tab-handoff');const report=JSON.parse(await download('#export-json')),session=JSON.parse(await download('#save-session')),csv=await download('#export-csv');
    assert.equal(report.counts.allocated,1);assert.equal(report.rows.find(r=>r.tag==='R-01').to,'42');assert.equal(report.demand.find(d=>d.to==='42').remaining,0);
    assert.equal(session.case.assignments[0].sourceId,report.sourceId);assert.match(csv,/"'\=Shop note/);assert.match(csv,/"demand"/);assert.match(csv,/Casey/);
    console.log('ok - six physical tags and demand groups; ambiguous pair, manual allocation, exhausted capacity, edge flip, changed number, no match, two evidence downloads');

    await click('#tab-rack');await pick('#status-filter','allocated');assert.equal(await l('#tag-rack button').count(),1);
    await click('#release-tag');await msg('Assignment released');assert.match(await l('#demand-rail [data-to="42"]').innerText(),/0\/1 · 1 open/);
    await click('#tab-handoff');await put('#session-file','restored.json',JSON.stringify(session));await msg('Job restored');await card('R-01');assert.match(await l('#inspection').innerText(),/Casey/);
    await click('#tab-handoff');const stale=structuredClone(session);stale.case.candidate+='\n';await put('#session-file','stale.json',JSON.stringify(stale));await msg('fingerprint differs');
    await put('#session-file','broken.json','{');await msg('Invalid session JSON');assert.deepEqual(JSON.parse(await download('#export-json')),report);
    await click('#tab-stock');await fill('#new-tag','R-01');await fill('#old-number','12');await click('#add-stock');assert.match(await l('#stock-error').innerText(),/already exists/);
    await put('#candidate-file','bad.csv','No.;Designation;Quantity\n"broken');await msg('bad.csv loaded');await click('#apply-sources');
    assert.match(await l('#source-error').innerText(),/Draft not applied/);await click('#tab-handoff');assert.deepEqual(JSON.parse(await download('#export-json')),report);
    console.log('ok - release and restore allocation, filter tags, refuse duplicate tag, retain evidence after a stale or malformed session and a malformed CSV');

    await click('#tab-stock');await click('#new-job');assert.equal(await l('#scope').inputValue(),'selection');assert.equal(await l('#baseline').inputValue(),'');
    await fill('#job-title','Bench intake');await put('#baseline-file','previous.csv',demo.baseline);await msg('previous.csv loaded');
    const raw=demo.candidate.replace(/Window shelf/g,'Window <b>north</b> shelf');await put('#candidate-file','current.csv',raw);await msg('current.csv loaded');
    accept=false;await click('#apply-sources');assert(await l('#new-notice').isVisible());assert.equal(await l('#stock-list tr').count(),6);
    accept=true;await click('#apply-sources');await msg('New empty rack');assert.equal(await l('#tag-rack button').count(),0);
    await click('#tab-stock');await fill('#new-tag','bench-17');await fill('#old-number','12');await pick('#new-stage','edged');await click('#add-stock');await msg('bench-17 added');
    await click('#tab-rack');await card('bench-17');await target('42');assert.match(await l('#candidate-list').innerText(),/<b>north<\/b>/);
    assert.equal(await l('#candidate-list b b').count(),0);await fill('#reviewer','Ari');await fill('#assign-note','Reference gauge checked at the bench.');await click('#assign-tag');await msg('Allocation recorded');
    await click('#tab-handoff');const scoped=JSON.parse(await download('#export-json')),saved=JSON.parse(await download('#save-session'));
    assert.equal(scoped.scope,'selection');assert.equal(scoped.rows.length,1);assert.equal(scoped.rows[0].status,'allocated');
    assert.equal(scoped.fingerprints.candidate,createHash('sha256').update(raw).digest('hex'));assert.equal(saved.case.candidate,raw);assert.equal(saved.case.baseline,demo.baseline);
    await click('#tab-stock');await put('#candidate-file','rev2.csv',raw.replace('Alcove shelf','Alcove shelf B'));await msg('rev2.csv loaded');await click('#apply-sources');await msg('CSV lists compared');
    assert.equal(await l('#tag-rack button').count(),1);await click('#tab-handoff');const revised=JSON.parse(await download('#export-json'));assert.equal(revised.counts.allocated,0);assert.notEqual(revised.sourceId,scoped.sourceId);
    await click('#tab-stock');await click('[data-remove-tag="bench-17"]');await msg('Physical piece removed');assert.equal(await l('#stock-list tr').count(),0);
    console.log('ok - new-job rollback, exact BOM/CRLF and literal CSV, empty shop inventory until counted, revised list retains observed stock but clears obsolete allocation; explicit removal');
    await p.setViewportSize({width:375,height:812});await click('#tab-handoff');await put('#session-file','return.json',JSON.stringify(session));await msg('Job restored');
    for(const tab of ['rack','stock','handoff']){await click('#tab-'+tab);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile layout overflow: '+tab);}
    assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);assert.deepEqual(remote,[]);assert(dialogs.some(s=>s.includes('empty rack')));console.log('ok - 375px rack, stock and handoff views; offline requests only, no browser errors');
  }finally{if(browser)await browser.close();child.kill();}
})().catch(err=>{console.error(err);process.exitCode=1});
