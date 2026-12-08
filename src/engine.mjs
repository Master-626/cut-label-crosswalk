/** Read-only physical tag allocation against native OpenCutList English Parts List exports. */
const K = [
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
const rotr = (x,n) => (x >>> n) | (x << (32-n));

/** Synchronous SHA-256 over UTF-8; used identically in file://, workers & Node. */
export function sha256(text) {
  const src = new TextEncoder().encode(text);
  const bytes = new Uint8Array(Math.ceil((src.length+9)/64)*64);
  bytes.set(src); bytes[src.length]=128;
  const dv=new DataView(bytes.buffer);
  dv.setUint32(bytes.length-8,Math.floor(src.length/2**29));
  dv.setUint32(bytes.length-4,src.length*8);
  const h=Uint32Array.from([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const w=new Uint32Array(64);
  for (let offset=0; offset<bytes.length; offset+=64) {
    for(let i=0;i<16;i++) w[i]=dv.getUint32(offset+i*4);
    for(let i=16;i<64;i++){
      const a=w[i-15], b=w[i-2];
      w[i]=(rotr(a,7)^rotr(a,18)^(a>>>3))+w[i-16]+(rotr(b,17)^rotr(b,19)^(b>>>10))+w[i-7];
    }
    let [a,b,c,d,e,f,g,q]=h;
    for(let i=0;i<64;i++){
      const t1=q+(rotr(e,6)^rotr(e,11)^rotr(e,25))+((e&f)^((~e)&g))+K[i]+w[i];
      const t2=(rotr(a,2)^rotr(a,13)^rotr(a,22))+((a&b)^(a&c)^(b&c));
      q=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;
    }
    const v=[a,b,c,d,e,f,g,q];
    for(let i=0;i<8;i++) h[i]+=v[i];
  }
  return Array.from(h,n=>n.toString(16).padStart(8,'0')).join('');
}

const fail=msg=>{throw Error(msg)};
const dimNames=['Length','Width','Thickness'];
const edgeNames=['Edge Length 1','Edge Length 2','Edge Width 1','Edge Width 2'];
const faceNames=['Frontside','Backside'];
const grainNames=['grain','grain direction'];
const grainTokens=new Map([['length','length'],['longitudinal','length'],['width','width'],
  ['transverse','width'],['none','none'],['ungrained','none']]);
const missingMarkers=/^(?:\?|unknown|n\/a|unspecified|not specified)$/i;
const plain=x=>x!==null && typeof x==='object' && !Array.isArray(x);
const EPS=1e-6; // roundoff only, NOT a shop fit tolerance

// The selected unit applies only to unsuffixed cells. Keep the raw tokens as
// evidence; never replace a missing rough/cutting dimension by a finished one.
export function dimension(text,unit='mm'){
  if(typeof text!=='string' || !['mm','in'].includes(unit))return null;
  let s=text.trim().toLowerCase().replace(/\u00a0/g,' ').replace(/″/g,'"').replace(/′/g,"'");
  if(!s || s.length>100 || /[-+~≈]/.test(s))return null;
  s=s.replace(/(\d),(\d)/g,'$1.$2');
  const magnitude=t=>{
    const v=t.trim(), m=/^(?:(\d+)\s+)?(\d+)\/(\d+)$/.exec(v);
    if(m)return +m[3]>0?(+(m[1]??0)+ +m[2]/+m[3]):NaN;
    return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(v)?Number(v):NaN;
  };
  let result;
  if(s.includes("'")){
    const ft=/^(\d+)\s*'\s*(?:(.+?)\s*")?$/.exec(s);
    if(!ft)return null;
    const inch=ft[2]===undefined?0:magnitude(ft[2]);
    if(inch>=12)return null;
    result=(Number(ft[1])*12+inch)*25.4;
  }else{
    const m=/^(.*?)\s*(mm|cm|m|inches|inch|in|")?$/.exec(s);
    const suffix=m[2]??unit;
    if(m[1].includes('/')&&!['"','in','inch','inches'].includes(suffix))return null;
    result=magnitude(m[1])*({mm:1,cm:10,m:1000,in:25.4,inch:25.4,inches:25.4,'"':25.4}[suffix]);
  }
  return Number.isFinite(result)&&result>0&&result<=1e7?result:null;
}

function delimiterOf(s){
  let q=false;const counts=new Map([[';',0],[',',0],['\t',0]]);
  for(const c of s){if(c==='"'){q=!q;continue;}if(!q&&counts.has(c))counts.set(c,counts.get(c)+1);}
  const rates=[...counts.entries()].sort((a,b)=>b[1]-a[1]);
  if(!rates[0][1]||rates[0][1]===rates[1][1])fail('Cannot identify the Parts List delimiter (semicolon, comma or tab)');
  return rates[0][0];
}
function csv(data){
  if(typeof data!=='string'||!data.trim()||data.length>4*1024*1024)fail('Expected native CSV text (up to 4 Mi characters per list)');
  const text=data.replace(/^\uFEFF/,'');
  const first=text.split(/\r\n|\r|\n/,32).find(s=>s.trim());
  if(!first)fail('Missing CSV header');
  const delimiter=delimiterOf(first);
  let head=null,rows=[],row=[],value='',mode=0,line=1,start=1;
  const err=msg=>fail('CSV line '+line+': '+msg);
  const field=()=>{if(value.length>8192||row.length>128)err('excessive field size/columns');
    row.push(value.trim());value='';mode=0;};
  const finish=()=>{
    field();
    if(row.length!==1||row[0]){
      if(!head){
        head=row.map(s=>s.toLowerCase());
        if(new Set(head).size!==head.length)err('duplicate column names');
      }else{
        if(row.length!==head.length)err('field count differs from header');
        if(rows.length>=12000)err('more than 12000 part groups');
        rows.push({line:start,cells:row});
      }
    }
    row=[];
  };
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(mode===2){
      if(c==='"'){if(text[i+1]==='"'){value+='"';i++;}else mode=3;}
      else {value+=c;if(c==='\n'||(c==='\r'&&text[i+1]!=='\n'))line++;}
    }else if(c===delimiter){field();}
    else if(c==='\r'||c==='\n'){finish();if(c==='\r'&&text[i+1]==='\n')i++;line++;start=line;}
    else if(c==='"'&&mode===0)mode=2;
    else {if(c==='"'||mode===3)err('invalid CSV quote; use standard doubled quotes');value+=c;mode=1;}
  }
  if(mode===2)err('unterminated quoted cell');
  if(value || row.length || mode===3)finish();
  return {head,rows,delimiter};
}

export function inspectList(data,unit='mm'){
  if(!['mm','in'].includes(unit))fail('Declare mm or in for unsuffixed dimension cells');
  const {head,rows,delimiter}=csv(data);
  const idx=new Map(head.map((k,i)=>[k,i]));
  for(const key of ['no.','designation','quantity'])if(!idx.has(key))
    fail('Expected English OpenCutList Parts List with No., Designation and Quantity (not Summary or List of Instances)');
  const grains=grainNames.filter(s=>idx.has(s));
  if(grains.length>1)fail('Ambiguous Grain columns; keep one declared grain / grain direction field');
  const items=rows.map(({line,cells})=>{
    const get=k=>idx.has(k.toLowerCase())?cells[idx.get(k.toLowerCase())]:null;
    const id=get('No.'),name=get('Designation'),q=get('Quantity'),material=get('Material name'),type=get('Material type');
    if(!id || id.length>256)fail('CSV line '+line+': missing/oversized No.; cannot identify the panel group');
    const quantity=/^\d+$/.test(q)&&+q>0&&+q<=1e6?Number(q):null;
    const rawTokens=dimNames.map(k=>get(k+' - raw')),finishTokens=dimNames.map(get);
    const raw=rawTokens.map(v=>dimension(v,unit)),finished=finishTokens.map(v=>dimension(v,unit));
    const edges=edgeNames.map(get),faces=faceNames.map(get),grainText=grains.length?get(grains[0]):null;
    const grain=grainTokens.get(String(grainText??'').toLowerCase())??null;
    const issues=[];
    if(!name)issues.push('Missing Designation');
    if(quantity===null)issues.push('Quantity must be a positive integer');
    if(!material || missingMarkers.test(material))issues.push('Missing or unknown material name');
    if(!/^sheet goods?$/i.test(type??''))issues.push('Material type missing or not a sheet-good panel');
    for(const [key,a] of [['Raw',raw],['Finished',finished]])a.forEach((v,i)=>{
      if(v===null)issues.push(key+' '+dimNames[i]+' absent, approximate, or unsupported');
    });
    for(const [what,cells,names] of [['edge',edges,edgeNames],['face',faces,faceNames]])
      cells.forEach((v,i)=>{
        if(v===null)issues.push('Missing '+what+' column: '+names[i]);
        else if(missingMarkers.test(v)||/^(x|yes|true)$/i.test(v))issues.push('Unnamed '+what+' treatment: '+names[i]);
      });
    if(grain===null)issues.push('Grain is not declared as none, length or width');
    return {id,name,quantity,material,type,raw,finished,edges,faces,grain,line,issues,
      original:{raw:rawTokens,finished:finishTokens,grain:grainText}};
  });
  const byId=new Map();
  for(const item of items){const group=byId.get(item.id)??[];group.push(item);byId.set(item.id,group);}
  for(const [id,group] of byId)if(group.length>1)
    for(const item of group)item.issues.push('Nonunique No. '+id+' across '+group.length+' rows; resolve export scope');
  return {items,delimiter};
}

// Compare the two accepted sheet-good spellings without rewriting source evidence.
const materialTypeKey=type=>type.toLowerCase().replace(/^sheet good$/,'sheet goods');
function compare(old,item){
  const differences=[],unknowns=[...new Set([...old.issues.map(x=>'Old: '+x),...item.issues.map(x=>'New: '+x)])];
  for(const [a,label] of [['raw','Raw'],['finished','Finished']])old[a].forEach((v,i)=>{
    if(v!==null&&item[a][i]!==null&&Math.abs(v-item[a][i])>EPS)differences.push(label+' '+dimNames[i]);
  });
  if(old.material && item.material && old.material!==item.material)differences.push('Material name');
  if(old.type&&item.type&&materialTypeKey(old.type)!==materialTypeKey(item.type))differences.push('Material type');
  const sameCore=!differences.length;
  for(const [a,keys] of [['edges',edgeNames],['faces',faceNames]])
    keys.forEach((key,i)=>{if(old[a][i]!==null && item[a][i]!==null && old[a][i]!==item[a][i])differences.push(key);});
  if(old.grain!==null&&item.grain!==null&&old.grain!==item.grain)differences.push('Grain direction');
  return {to:item.id,name:item.name,line:item.line,item,eligible:!differences.length&&!unknowns.length,
    sameCore,differences,unknowns};
}

function indexBy(items,key){const m=new Map();for(const o of items){const a=m.get(o[key])??[];a.push(o);m.set(o[key],a);}return m;}
function textField(x,field,max=256){
  const v=x[field];if(typeof v!=='string'||v.length>max||v!==v.trim()||/[\u0000]/.test(v))
    fail(field+': expected trimmed text up to '+max+' characters');
  return v;
}
function stockRecords(stock){
  if(!Array.isArray(stock)||stock.length>4000)fail('Provide an array of 0–4000 one-piece physical tag observations');
  return stock.map(s=>{if(!plain(s))fail('Invalid physical tag record');
    if(Object.hasOwn(s,'quantity')||Object.hasOwn(s,'qty')||Object.hasOwn(s,'count'))fail('One physical tag represents one piece, never a quantity');
    const tag=textField(s,'tag'),old=textField(s,'old'),stage=textField(s,'stage',32);
    if(!tag||!old)fail('Each physical stock item needs a nonempty tag and old group number');
    return {tag,old,stage};
  });
}
function assignmentRecords(items,stockByTag){
  if(!Array.isArray(items)||items.length>8000)fail('Expected no more than 8000 explicit allocation records');
  return items.map(item=>{
    if(!plain(item))fail('Invalid allocation record');
    const tag=textField(item,'tag');
    if(!stockByTag.has(tag))fail('Allocation references unknown physical tag: '+tag);
    const v={tag};for(const key of ['to','reviewer','note','sourceId']){
      v[key]=item[key]===undefined?'':textField(item,key,key==='note'?2048:256);
    }
    return v;
  });
}

export function analyze(input){
  if(!plain(input))fail('Expected a cut-label crosswalk case object');
  const {unit,scope}=input,title=input.title??'';
  if(typeof title!=='string'||title.length>2048)fail('Invalid title');
  if(!['mm','in'].includes(unit)||!['complete','selection'].includes(scope))fail('Declare unit (mm/in) and scope (complete/selection)');
  const oldList=inspectList(input.baseline,unit),newList=inspectList(input.candidate,unit);
  const olds=indexBy(oldList.items,'id'),news=indexBy(newList.items,'id');
  const stock=stockRecords(input.stock),stockByTag=indexBy(stock,'tag'),stockByOld=indexBy(stock,'old');
  const allocations=assignmentRecords(input.assignments??[],stockByTag),byTag=indexBy(allocations,'tag');
  const fingerprints={baseline:sha256(input.baseline),candidate:sha256(input.candidate)};
  const sourceId=sha256(JSON.stringify(['cut-label-v1',title,fingerprints,scope,unit,stock]));
  const auditId=sha256(JSON.stringify([sourceId,allocations]));
  const budgetMsg='Review exceeds comparison/evidence limits; narrow the assembly and declare its scope';
  if(stockByOld.size*newList.items.length>600000)fail(budgetMsg);
  let packet=0;
  const attempts=new Map();
  for(const a of allocations)if(a.sourceId===sourceId && news.has(a.to)){
    const tags=attempts.get(a.to)??new Set();tags.add(a.tag);attempts.set(a.to,tags);
  }
  const demand=newList.items.map(item=>{
    const attempted=attempts.get(item.id)?.size??0;
    const issues=[...item.issues];
    if(item.quantity!==null&&attempted>item.quantity)
      issues.push('Revised demand overcommitted: '+attempted+' distinct tagged pieces requested for '+item.quantity);
    return {to:item.id,name:item.name,quantity:item.quantity,allocated:0,remaining:item.quantity,attempted,issues,line:item.line};
  });
  const demandById=indexBy(demand,'to');
  const rows=[];
  // Cache the same baseline group once even if many physical pieces carry it.
  const comparisons=new Map();
  function compareGroup(old){
    let arr=comparisons.get(old.id);
    if(!arr){
      // Store plausible/related options, then evaluate explicitly requested
      // distant targets separately to avoid a fully materialized product matrix.
      arr=[];
      for(const item of newList.items){
        const row=compare(old,item);
        if(row.sameCore || old.name===item.name || old.id===item.id)arr.push(row);
        if(arr.length>1200)fail(budgetMsg);
      }
      comparisons.set(old.id,arr);
    }
    return arr;
  }
  for(const [i,s] of stock.entries()){
    const group=olds.get(s.old)??[],before=group.length===1?group[0]:null,issues=[];
    const requests=byTag.get(s.tag)??[],a=requests.length===1?requests[0]:null;
    if(!['cut','edged'].includes(s.stage))issues.push('Unknown physical stage; record cut or edged');
    if(stockByTag.get(s.tag).length!==1)issues.push('Duplicate physical tag; all occurrences are blocked');
    if(!group.length)issues.push('Old group not found in this export');
    else if(group.length>1)issues.push('Old group number is not unique in this export');
    if(before)issues.push(...before.issues);
    if(before?.quantity!==null&&before && stockByOld.get(s.old).length>before.quantity)
      issues.push('Old group overissued: '+stockByOld.get(s.old).length+' physical tags for '+before.quantity+' listed pieces');
    if(requests.length>1)issues.push('Duplicate allocations for one physical piece');
    let candidates=before?[...compareGroup(before)]:[];
    if(a){
      if(a.sourceId!==sourceId)issues.push('Stale or missing sourceId: review the matching snapshots and stock register');
      if(!a.reviewer||!a.note)issues.push('Explicit allocation requires a named reviewer and a nonempty note');
      const targets=news.get(a.to)??[];
      if(!targets.length)issues.push('Requested revised group not found');
      if(targets.length>1)issues.push('Requested revised group number is ambiguous');
      if(before && targets.length && !candidates.some(c=>c.to===a.to))
        candidates.push(...targets.map(item=>compare(before,item)));
      const target=candidates.find(c=>c.to===a.to);
      if(target && !target.eligible)issues.push('Requested target is not eligible: '+[...target.differences,...target.unknowns].join('; '));
      const d=demandById.get(a.to)?.[0];
      if(d?.quantity!==null && d && d.attempted>d.quantity)issues.push('Revised demand overcommitted; no competing request wins');
    }
    if(candidates.some(c=>c.sameCore&&c.unknowns.length&&!c.differences.length))
      issues.push('At least one physically plausible group lacks required evidence; resolve it before choosing a new label.');
    const canAllocate=!!a&&!issues.length;
    if(canAllocate)demandById.get(a.to)[0].allocated++;
    const evidence={reason:'',issues,eligibleIds:candidates.filter(c=>c.eligible).map(c=>c.to),
      selectionLimited:scope==='selection',oldLines:group.map(o=>o.line),physicalCheck:'Operator-reported stage only; no measurements, holes, grain continuity or fit verified.'};
    packet+=JSON.stringify([before,candidates,evidence,requests]).length;
    if(packet>20*1024*1024)fail(budgetMsg);
    rows.push({id:sha256(JSON.stringify([auditId,i,s.tag])),...s,status:canAllocate?'allocated':'blocked',
      to:canAllocate?a.to:null,before,candidates,evidence,assignment:a,requests});
  }
  for(const d of demand)d.remaining=d.quantity===null?null:d.quantity-d.allocated;
  const counts={allocated:0,ready:0,ambiguous:0,blocked:0,unmatched:0};
  for(const row of rows){
    const ev=row.evidence;
    row.candidates=row.candidates.map(c=>{
      const d=demandById.get(c.to)?.[0];
      const available=!!d && c.eligible && !d.issues.length && (d.remaining>0 || row.to===c.to);
      return {...c,available};
    });
    const options=row.candidates.filter(c=>c.available);
    ev.availableIds=options.map(c=>c.to);
    if(row.status==='allocated')ev.reason='One named physical tag manually allocated inside both quantity limits; inspect the physical panel before use.';
    else if(ev.issues.length){row.status='blocked';ev.reason=ev.issues.join('; ');}
    else if(options.length>1){row.status='ambiguous';ev.reason='Several revised groups have compatible recorded fields and capacity; choose the physical identity manually.';}
    else if(options.length===1){row.status='ready';ev.reason='One technically compatible group has demand. No tag is allocated without an explicit reviewed choice.';}
    else if(ev.eligibleIds.length){row.status='blocked';ev.reason='Compatible group has no remaining capacity or has conflicting demand.';}
    else if(row.candidates.length){row.status='blocked';ev.reason='Candidate records conflict with the original dimensions, material, edge/face treatments or grain; do not transfer this label.';}
    else if(ev.selectionLimited){row.status='blocked';ev.reason='Selected export is incomplete; absence cannot establish removal.';}
    else{row.status='unmatched';ev.reason='No compatible or identity-related group in the declared complete export.';}
    counts[row.status]++;
  }
  return {title,sourceId,auditId,fingerprints,scope,unit,counts,rows,demand,
    baselineGroups:oldList.items.length,candidateGroups:newList.items.length,
    basis:'Allocation of documented one-piece tags only; not proof that any existing cut is suitable for reuse.'};
}

