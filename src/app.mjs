import {analyze,inspectList} from './engine.mjs';
const $=id=>document.getElementById(id),obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),own=(x,k)=>Object.hasOwn(x,k);
const el=(t,s=null,c='')=>{const n=document.createElement(t);if(s!==null)n.textContent=String(s);if(c)n.className=c;return n;};
const btt=(s,fn,c='')=>{const b=el('button',s,c);b.type='button';b.onclick=fn;return b;};
const named=(t,id)=>Object.assign(el(t),{id}),valid=s=>typeof s==='string'&&!!s.trim()&&s.length<=4000;
const caps={ready:'One candidate',ambiguous:'Multiple candidates',blocked:'Blocked',unmatched:'No match',allocated:'Allocated'};
const views={rack:['Cut-piece tag rack','Match pieces already in the shop to the revised cut list, one tag at a time.'],stock:['Lists & stock','Record what is physically on the rack and the two lists used for comparison.'],handoff:['Shop handoff','Carry the checked allocations and unresolved pieces to the next shift.']};
let c=null,rep=null,active=null,candidate=null,page=0,dirty=false,busy=false,isDemo=false,draftNew=false;
const sourceRaw=new Map(),pageSize=48,stageName=s=>s==='edged'?'Edged':s==='cut'?'Cut':'Unknown stage',describe=(v)=>typeof v==='string'?v:JSON.stringify(v);
function say(s='',bad=false){const e=$('feedback');e.textContent=s;e.hidden=!s;e.classList.toggle('bad',bad);}
function error(id,s=''){const e=$(id);e.textContent=s;e.hidden=!s;}
function go(k){if(!own(views,k))k='rack';for(const v of Object.keys(views)){$('view-'+v).hidden=v!==k;if(v===k)$('tab-'+v).setAttribute('aria-current','page');else $('tab-'+v).removeAttribute('aria-current');}[$('title').textContent,$('deck').textContent]=views[k];}
for(const k of Object.keys(views))$('tab-'+k).onclick=()=>go(k);$('home').onclick=e=>{e.preventDefault();go('rack');};
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
function locked(fn){return async(...args)=>{if(busy)return;busy=true;try{await fn(...args);}catch(e){say(e.message+' Current job retained.',true);}finally{busy=false;}};}
function replaceOK(){return !dirty||confirm('Replace the open job? Save a session first if you need your inputs and allocations.');}
function dl(name,s,type){const u=URL.createObjectURL(new Blob([s],{type})),a=el('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);}
function stockUI(){
 $('stock-list').replaceChildren();for(const [i,item] of c.stock.entries()){const tr=el('tr'),td=el('td'),b=btt('Remove',()=>{if(!confirm('Remove the observed physical tag '+item.tag+' from this job?'))return;try{if(!setData({...c,stock:c.stock.filter((_,j)=>j!==i)},'stock'))return;say('Physical piece removed from the review inventory.');}catch(e){error('stock-error',e.message);}});b.dataset.removeTag=item.tag;td.append(b);tr.append(el('td',item.tag),el('td',item.old),el('td',stageName(item.stage)),td);$('stock-list').append(tr);}
}
function fillDraft(){
 draftNew=false;$('new-notice').hidden=true;
 $('job-title').value=c.title||'';$('unit').value=c.unit;$('scope').value=c.scope;
 for(const k of ['baseline','candidate']){sourceRaw.set(k,c[k]);$(k).value=c[k];}
 let items=[];try{items=inspectList(c.baseline,c.unit).items;}catch{}
 const opts=document.createDocumentFragment();for(const item of items){const o=el('option');o.value=item.id;o.label=item.name||item.id;opts.append(o);}$('old-list').replaceChildren(opts);error('source-error');
}
function commit(data,result,{example=false,keep=null,refreshDraft=true,resetFilter=false}={}){
 c=data;rep=result;isDemo=example;$('case-name').textContent=c.title||'Untitled job';$('sample').hidden=!example;
 if(resetFilter){$('status-filter').value='';page=0;}const first=(keep!==null?result.rows.find(r=>r.tag===keep):null)||result.rows.find(r=>r.status==='ambiguous')||result.rows.find(r=>r.status==='ready')||result.rows[0];
 active=first?.id||null;candidate=first?.to||null;if(refreshDraft)fillDraft();error('stock-error');stockUI();draw();
}
function setData(data,field){
 if(field==='stock'&&draftNew)throw Error('Apply or revert the new job draft before changing the current inventory.');
 const unassigned=analyze({...data,assignments:[]}),changed=rep?.sourceId!==unassigned.sourceId;
 if(changed&&c?.assignments?.length&&!confirm('Changed source or stock invalidates existing allocations. Continue without carrying assignments forward?'))return false;
 const assignments=changed?[]:(c?.assignments||[]),d={...data,assignments};const result=assignments.length?analyze(d):unassigned;
 const prevTag=rep?.rows.find(r=>r.id===active)?.tag;commit(d,result,{example:isDemo&&!changed,keep:prevTag,refreshDraft:field!=='stock',resetFilter:true});dirty=true;return true;
}
const demo=locked(async(initial=false)=>{if(!initial&&!replaceOK())return;const response=await fetch('./examples/case.json',{cache:'no-store'});if(!response.ok)throw Error('Could not load bundled job.');const d=await response.json();if(!Array.isArray(d.assignments))d.assignments=[];commit(d,analyze(d),{example:true,resetFilter:true});go('rack');dirty=false;say(initial?'':'Bundled shop exercise opened.');});$('demo').onclick=()=>demo(false);
for(const k of ['baseline','candidate']){$(k).addEventListener('input',()=>sourceRaw.delete(k));$(k+'-file').onchange=locked(async()=>{const f=$(k+'-file').files[0];$(k+'-file').value='';if(!f)return;if(f.size>12*1024*1024)throw Error('CSV exceeds the 12 MiB workbench limit.');const raw=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await f.arrayBuffer());sourceRaw.set(k,raw);$(k).value=raw;say(f.name+' loaded into the draft. Compare lists to apply.');});}
$('new-job').onclick=()=>{draftNew=true;sourceRaw.clear();$('job-title').value='';$('unit').value='mm';$('scope').value='selection';for(const k of ['baseline','candidate'])$(k).value='';$('new-notice').hidden=false;error('source-error');say('New job draft opened. Save the current session first if you want to keep it.');$('job-title').focus();};
$('reset-sources').onclick=()=>{fillDraft();say('Draft restored from the current job.');};$('source-form').onsubmit=e=>{e.preventDefault();if(!c||busy)return;try{
 const data={...c,title:$('job-title').value.trim(),unit:$('unit').value,scope:$('scope').value,baseline:sourceRaw.get('baseline')??$('baseline').value,candidate:sourceRaw.get('candidate')??$('candidate').value};
 const clearStock=draftNew||data.baseline!==c.baseline||(isDemo&&data.candidate!==c.candidate);
 if(clearStock){data.stock=[];data.assignments=[];const result=analyze(data);
  if((dirty||c.stock.length||c.assignments.length)&&!confirm('Open these lists with an empty rack? The current job stays in any session file you already saved.'))return;
  commit(data,result,{resetFilter:true});dirty=true;go('rack');say('Lists compared. New empty rack: record counted pieces under Lists & stock.');
 }else{if(!setData(data,'source'))return;go('rack');say('CSV lists compared. Review physical pieces before assigning any tag.');}
 }catch(err){error('source-error',err.message+' Draft not applied; the active job is unchanged.');}};
$('stock-form').onsubmit=e=>{e.preventDefault();if(!c||busy)return;try{const s={tag:$('new-tag').value.trim(),old:$('old-number').value.trim(),stage:$('new-stage').value};
 if(!valid(s.tag)||!valid(s.old))throw Error('Enter a physical tag and its original part number.');if(c.stock.some(v=>v.tag===s.tag))throw Error('This tag already exists. Each physical piece needs its own observed tag.');
 if(!setData({...c,stock:[...c.stock,s]},'stock'))return;$('stock-form').reset();say('Observed piece '+s.tag+' added to the rack.');}catch(err){error('stock-error',err.message);}};
function choicesFor(r){return Array.isArray(r?.candidates)?r.candidates:[];}
function setActive(row){active=row.id;candidate=row.to||null;draw();}
function fmtDimensions(d){return Array.isArray(d)&&d.length?d.map(v=>v==null?'?':String(v)).join(' × ')+' mm':'Unknown';}
function fieldTable(a,b){
 const t=el('table'),head=el('thead'),h=el('tr');for(const s of ['Source field','Original','Revised'])h.append(el('th',s));head.append(h);t.append(head);const body=el('tbody');
 const cell=x=>x===null||x===undefined?'Not supplied':x===''?'Empty cell':String(x);
 const add=(k,x,y)=>{const r=el('tr');for(const v of [k,cell(x),cell(y)])r.append(el('td',v));if(x!==y)r.className='diff';body.append(r);};
 add('Material',a.material,b.material);add('Grain',a.grain,b.grain);
 for(const [key,label] of [['raw','Raw'],['finished','Finished']])for(const [i,k] of ['length','width','thickness'].entries())add(label+' '+k,a.original?.[key]?.[i],b.original?.[key]?.[i]);
 for(const [i,k] of ['Length edge 1','Length edge 2','Width edge 1','Width edge 2'].entries())add(k,a.edges[i],b.edges[i]);for(const [i,k] of ['Frontside','Backside'].entries())add(k,a.faces[i],b.faces[i]);
 t.append(body);return t;
}
function selectRowList(){
 const filter=$('status-filter').value,all=rep.rows.filter(r=>!filter||r.status===filter);
 const pages=Math.max(1,Math.ceil(all.length/pageSize));page=Math.min(Math.max(0,page),pages-1);
 const rs=all.slice(page*pageSize,(page+1)*pageSize);if(!rs.some(r=>r.id===active)){active=rs[0]?.id||null;candidate=rs[0]?.to||null;}
 return [rs,pages];
}
function draw(){
 if(!rep)return;const [rs,pages]=selectRowList();$('tag-count').textContent=rep.rows.length;const cards=document.createDocumentFragment();
 for(const row of rs){const b=btt('',()=>setActive(row),'tag-card');b.dataset.tag=row.tag;b.setAttribute('aria-label',row.tag+', '+caps[row.status]+', original '+row.old);b.setAttribute('aria-pressed',String(row.id===active));
 b.append(el('b',row.tag,'tag-id'),el('span','Old #'+row.old,'tag-old'),el('span',stageName(row.stage)+' piece','tag-stage'),el('small',caps[row.status]||row.status,'pill '+row.status));cards.append(b);}
 if(!rs.length)cards.append(el('p',rep.rows.length?'No tags match this status. Choose All statuses.':'No physical pieces recorded. Add observed tags under Lists & stock.','empty'));
 $('tag-rack').replaceChildren(cards);const pg=$('rack-pages');pg.hidden=pages<=1;if(pages>1){const p=btt('Previous',()=>{page--;draw();}),n=btt('Next',()=>{page++;draw();});p.disabled=page===0;n.disabled=page+1===pages;pg.replaceChildren(p,el('span',(page+1)+' / '+pages),n);}
 demandUI();inspection(rs.find(r=>r.id===active));
}
$('status-filter').onchange=()=>{page=0;draw();};
function demandUI(){const f=document.createDocumentFragment();let known=0,remaining=0,unknown=0;for(const d of rep.demand){
 const row=el('div',null,'rail-row');row.dataset.to=d.to;const title=el('span');title.append(el('b','#'+d.to),document.createTextNode(' '+(d.name||'')));const meter=el('span',null,'rail-meter'),fill=el('i');meter.setAttribute('aria-hidden','true');
 const q=Number.isFinite(d.quantity)&&d.quantity>=0?d.quantity:null,used=d.allocated||0;const isKnown=q!==null&&!(d.issues||[]).length;
 fill.style.width=(isKnown&&q>0?Math.max(0,Math.min(100,100*used/q)):0)+'%';meter.append(fill);row.append(title,meter,el('span',isKnown?used+'/'+q+' · '+d.remaining+' open':'Unresolved demand','amount'));f.append(row);if(isKnown){known+=q;remaining+=d.remaining;}else unknown++;
 }if(!rep.demand.length)f.append(el('p','No rows in revised demand.','empty'));$('demand-rail').replaceChildren(f);$('demand-summary').textContent=remaining+' open / '+known+' known required'+(unknown?' · '+unknown+' unresolved':'');}
function applyAssignments(list,raw,expect){
 const next={...c,assignments:list},report=analyze(next),r=report.rows.find(x=>x.tag===raw.tag);
 if(expect&&(!r||r.status!=='allocated'||r.to!==raw.to))throw Error(r?.evidence?.reason||'This allocation could not be confirmed.');
 for(const claim of list){const rr=report.rows.find(x=>x.tag===claim.tag);if(!rr||rr.status!=='allocated'||rr.to!==claim.to)throw Error('Another existing assignment conflicts with this choice. Release conflicts before changing labels.');}
 commit(next,report,{example:isDemo,keep:raw.tag,refreshDraft:false,resetFilter:true});dirty=true;
}
function inspection(row){
 const panel=$('inspection'),cap=el('div',null,'inspect-strip');cap.append(el('span','Relabel inspection'),el('small',row?'Old #'+row.old:'No tag'));panel.replaceChildren(cap);if(!row){panel.append(el('p','Choose a physical tag to review its candidates.','empty'));return;}
 const body=el('div',null,'inspect-body'),title=el('div',null,'ticket-title');title.append(el('h3',row.tag),el('span',caps[row.status]||row.status,'pill '+row.status));body.append(title,el('p',row.evidence?.reason||'Inspect the revised list before assignment.','why'));
 if(row.before){const orig=el('div',null,'orig');orig.append(el('small','Observed '+stageName(row.stage).toLowerCase()+' piece · '),el('b',row.before.name||row.old),el('p',(row.before.material||'Material unknown')+' / finished '+fmtDimensions(row.before.finished)),el('p','Original CSV line '+(row.before.line??'unknown')));body.append(orig);}
 const choices=choicesFor(row),head=el('div',null,'candidate-head');head.append(el('h3','Revised candidates'),el('small',choices.filter(x=>x.eligible).length+' compatible'));body.append(head);
 const list=el('div',null,'candidate-list');list.id='candidate-list';const current=choices.find(x=>x.to===candidate),prior=row.assignment||null;
 if(!current)candidate=null;
 const chosenInfo=el('p',null,'candidate-facts');chosenInfo.id='candidate-facts';
 const fields=named('details','compare-fields');fields.append(el('summary','Compare dimensions, grain and finishes'));const fieldBody=el('div',null,'field-body');fields.append(fieldBody);
 let allocateButton=null;const selected=()=>choices.find(x=>x.to===candidate);
 const canAssign=()=>{const x=selected(),d=rep.demand.find(t=>t.to===x?.to);return ['ready','ambiguous'].includes(row.status)&&!prior&&!!x?.eligible&&d?.remaining>0&&!(d?.issues||[]).length;};
 const show=()=>{const x=selected();for(const b of list.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.to===candidate));
  let description;if(x){const d=rep.demand.find(t=>t.to===x.to);description=(x.eligible?'Compatible attributes. ':'Not compatible. ')+(x.item?.material||'Material unknown')+' / finished '+fmtDimensions(x.item?.finished)+' · revised CSV line '+(x.line??'?')+'. ';
   if(x.differences?.length)description+='Differences: '+x.differences.map(describe).join('; ')+'. ';if(x.unknowns?.length)description+='Unverified: '+x.unknowns.map(describe).join('; ')+'. ';if(d?.remaining===0)description+='No remaining capacity.';
  }else description=choices.length?'Choose a candidate to inspect its evidence. An eligible match alone never changes a label.':'No revised candidate is available for this observed piece.';
 chosenInfo.textContent=description;fields.hidden=!x?.item||!row.before;fieldBody.replaceChildren(...(fields.hidden?[]:[fieldTable(row.before,x.item)]));if(allocateButton)allocateButton.disabled=!canAssign();};
 for(const x of choices){const d=rep.demand.find(t=>t.to===x.to),b=btt('',()=>{candidate=x.to;show();},'choice');b.dataset.to=x.to;const ident=el('span');ident.append(el('b','#'+x.to),document.createTextNode(' '+(x.name||'')));b.append(ident,el('small',x.eligible?(d?.remaining??'?')+' open':'Inspect difference'));list.append(b);}
 body.append(list,chosenInfo,fields);show();
 if(prior){const box=el('div',null,'assignment');box.append(el('b',(row.status==='allocated'?'Assignment recorded':'Unconfirmed assignment attempt')+' · #'+prior.to),el('span',prior.reviewer+' — '+prior.note));
 const release=btt('Release assignment',()=>{if(!confirm('Release the recorded allocation for '+row.tag+'? This does not change any physical label.'))return;try{applyAssignments(c.assignments.filter(a=>a.tag!==row.tag),row,false);say('Assignment released. The capacity rail has been updated.');}catch(e){say(e.message,true);}});release.id='release-tag';box.append(release);body.append(box);}
 else if(['ready','ambiguous'].includes(row.status)){
  const form=el('form',null,'allocation-form'),wl=el('label','Reviewer'),who=named('input','reviewer');who.required=true;who.maxLength=256;who.placeholder='Name or initials';wl.append(who);const nl=el('label','Verification note'),note=named('input','assign-note');note.required=true;note.maxLength=2048;note.placeholder='What was checked?';nl.append(note);
  const b=named('button','assign-tag');b.type='submit';b.className='primary wide';b.textContent='Allocate selected tag';allocateButton=b;b.disabled=!canAssign();form.append(wl,nl,b);form.onsubmit=e=>{e.preventDefault();if(!canAssign()){say('Select a compatible target with available capacity.',true);return;}if(!valid(who.value)||!valid(note.value)){say('Provide both a named reviewer and a verification note.',true);return;}
   const a={tag:row.tag,to:candidate,reviewer:who.value.trim(),note:note.value.trim(),sourceId:rep.sourceId};try{applyAssignments([...c.assignments,a],a,true);say('Allocation recorded for '+row.tag+' → #'+a.to+'. No physical label or CSV was modified.');}catch(err){say(err.message+' Original allocation retained.',true);}};
  body.append(form);
 }else{body.append(el('p',row.status==='blocked'?'Blocked: resolve missing or conflicting evidence before allocation.':'No allocation is available for this reference.','blocked-note'));}
 const full=named('details','full-evidence');full.append(el('summary','Inspect full source and compatibility evidence'));full.ontoggle=()=>{if(full.open&&!full.querySelector('pre'))full.append(el('pre',JSON.stringify({scope:c.scope,sourceId:rep.sourceId,tag:row.tag,original:row.before,candidates:row.candidates,evidence:row.evidence,assignment:row.assignment},null,2)));};body.append(full);panel.append(body);
}
function csv(v){let s=String(v??'');if(/^[=+@-]/.test(s.trimStart())||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
$('export-json').onclick=()=>{if(!rep)return;dl('cut-label-shop-handoff.json',JSON.stringify({format:'cut-label-evidence',version:1,...rep},null,2),'application/json');say('Shop evidence packet download requested. All tags and revised demand included.');};
$('export-csv').onclick=()=>{if(!rep)return;const out=[['record','physical_tag','old_part','stage','status','new_part','reviewer','note','quantity','allocated','open','evidence_json','source_id','audit_id']];for(const r of rep.rows)out.push(['tag',r.tag,r.old,r.stage,r.status,r.to,r.assignment?.reviewer,r.assignment?.note,'','','',JSON.stringify({before:r.before,candidates:r.candidates,details:r.evidence}),rep.sourceId,rep.auditId]);for(const d of rep.demand)out.push(['demand','','','','',d.to,'','',d.quantity,d.allocated,d.remaining,JSON.stringify(d),rep.sourceId,rep.auditId]);dl('cut-label-shop-handoff.csv','\uFEFF'+out.map(r=>r.map(csv).join(',')).join('\r\n'),'text/csv;charset=utf-8');say('CSV handoff download requested. Physical tags and demand rows are marked separately.');};
$('save-session').onclick=()=>{if(!rep)return;dl('cut-label-job-session.json',JSON.stringify({format:'cut-label-job',version:1,case:c,sourceId:rep.sourceId,auditId:rep.auditId},null,2),'application/json');dirty=false;say('Job session download requested. Keep the file to reopen your inventory.');};
function validateSession(s){
 if(!obj(s)||s.format!=='cut-label-job'||s.version!==1||!obj(s.case)||!Array.isArray(s.case.stock)||!Array.isArray(s.case.assignments))throw Error('Not a version 1 Cut Label Crosswalk job.');
 const report=analyze(s.case);if(report.sourceId!==s.sourceId||report.auditId!==s.auditId)throw Error('Session fingerprint differs from the lists, stock or assignments.');
 for(const a of s.case.assignments){const r=report.rows.find(r=>r.tag===a.tag);if(!r||r.status!=='allocated'||r.to!==a.to||a.sourceId!==report.sourceId||!valid(a.reviewer)||!valid(a.note))throw Error('A saved allocation is stale, ineligible or over capacity.');}
 return report;
}
$('session-file').onchange=locked(async()=>{const f=$('session-file').files[0];$('session-file').value='';if(!f||!replaceOK())return;if(f.size>40*1024*1024)throw Error('Session exceeds the 40 MiB limit.');
 let s;try{s=JSON.parse(await f.text());}catch{throw Error('Invalid session JSON.');}const r=validateSession(s);commit(s.case,r,{resetFilter:true});dirty=false;go('rack');say('Job restored. Source, inventory and allocation bindings checked.');});
go('rack');await demo(true);
