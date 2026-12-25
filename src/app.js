const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const options=(items,placeholder)=>'<option value="">'+esc(placeholder)+'</option>'+items.map(([v,l])=>`<option value="${esc(v)}">${esc(l)}</option>`).join('');
const kinds={U:'Municipality',P:'Panchayat',T:'Traditional body',R:'Admin review'};
const states=['Needs routing','New','In progress','Awaiting verification','Resolved'];
const resident=localStorage.ecoIndiaId ||= crypto.randomUUID();
const steps=$('info').innerHTML;
let districts={},allStates=[],page='report',bodies=[],kind='',district='',office='',rows=[],seq=0,filter={},gps='',recent=null;
const norm=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const warn=t=>{$('alert').textContent=t;if(t)window.scrollTo(0,0)};
async function api(path,data){
 const headers={'X-Desk':sessionStorage.deskToken||'','X-EcoTrack':'1','Content-Type':'application/json'};
 const res=await fetch(path,data?{method:'POST',headers,body:JSON.stringify(data)}:{headers});
 const value=await res.json();
 if(res.status===403&&document.body.classList.contains('console')){
  delete sessionStorage.deskToken;
  await navigate(page);
 }
 if(!res.ok)throw Error(value.error||'Please retry.');
 return value;
}
async function safe(fn){
 try{await fn()}catch(e){warn(e.message)}
}
function districtList(s){
 return Object.entries(districts).filter(([,a])=>a[0]===s).map(([k,a])=>[k,a[1]]).sort((a,b)=>a[1].localeCompare(b[1]));
}
function reset(){
 ++seq;bodies=[];district=office=kind='';$('pick').hidden=true;$('details').hidden=true;$('selection').innerHTML='';$('dashboard').innerHTML='';$('search').value='';
}
$('state').onchange=()=>{
 reset();$('district').innerHTML=options(districtList($('state').value),'Select district');$('district').disabled=!$('state').value;
};
$('district').onchange=()=>safe(async()=>{
 reset();district=$('district').value;
 if(!district)return;
 const id=seq;$('selection').textContent='Loading local bodies…';
 const b=await api('/directory?d='+district);
 if(id!==seq)return;
 bodies=b;$('selection').innerHTML='';$('pick').hidden=false;buildOptions();
});
function buildOptions(){
 const q=norm($('search').value);
 $('types').innerHTML=[['','All'],['U','Municipalities'],['P','Panchayats'],['T','Traditional']].filter(([k])=>!k||bodies.some(x=>x[2]===k)).map(([k,t])=>`<button class="${kind===k?'active':''}" data-kind="${k}">${t}</button>`).join('');
 const choices=[];
 for(const [code,name,k,label,places] of bodies){
  if(kind&&kind!==k)continue;
  const village=q&&places.find(v=>norm(v).includes(q));
  if(q&&!norm(name).includes(q)&&!code.includes(q)&&!village)continue;
  choices.push([code,(village?village+' / ':'')+name+' · '+label+' · '+code]);
 }
 $('match').textContent=choices.length?choices.length+' matching local '+(choices.length===1?'body':'bodies')+'. Check the name and LGD code.':'No match. Try a different spelling or clear the filter.';
 $('authority').innerHTML=options(choices,'Select local body')+(page==='report'?'<option value="review">Not listed or unsure · Request admin review</option>':'');
 if(choices.length===1)$('authority').value=choices[0][0];
 if(!choices.length&&page==='report')$('authority').value='review';
 choose();
}
$('search').oninput=buildOptions;
$('types').onclick=e=>{if(e.target.dataset.kind!==undefined){kind=e.target.dataset.kind;buildOptions()}};
$('authority').onchange=choose;
function choose(){
 ++seq;office=$('authority').value;$('dashboard').innerHTML='';$('selection').innerHTML='';$('details').hidden=true;
 if(!office)return;
 const b=bodies.find(x=>x[0]===office);
 $('selection').innerHTML=b?`<b>${esc(b[1])}</b><p>${kinds[b[2]]} · ${esc(b[3])} · LGD ${office}</p>`:'<b>National admin review</b><p>Include the village or ward in your address. No local body will receive this until it is matched.</p>';
 if(page==='office')$('selection').innerHTML+='<button id="view">Open dashboard</button>';
 else $('details').hidden=false;
}
async function navigate(to){
 document.body.classList.remove('console');
 $('desk').innerHTML='';$('heading').innerHTML='';deskUser=null;section='overview';credentialSeq++;
 page=to==='pickup'?'report':to;warn('');reset();filter={};rows=[];window.scrollTo(0,0);
 for(const b of document.querySelectorAll('[data-page]'))b.classList.toggle('active',b.dataset.page===to&&b.closest('nav')!==null);
 $('entry').hidden=!['report','office'].includes(page);$('entry').className='layout '+page;
 $('homepage').hidden=page!=='home';document.body.classList.toggle('home',page==='home');
 $('dateLabel').hidden=to!=='pickup';
 const date=$('complaint').pickup;date.required=to==='pickup';date.min=new Date(Date.now()+19800000).toISOString().slice(0,10);
 $('send').textContent=to==='pickup'?'Request pickup':'Register complaint';
 $('details').querySelector('h2').textContent=to==='pickup'?'Pickup details':'Complaint details';
 $('state').value='';$('state').onchange();
 $('locTitle').textContent=page==='office'?'Choose a local body':'Where is the waste?';
 $('info').className=page==='report'?'steps':'';
 $('info').innerHTML=page==='report'?steps:'<h2>Recent dashboards</h2><div id="recent"></div>';
 if(['office','admin'].includes(page)){
  $('entry').hidden=true;
  return startDesk();
 }
 if(page==='home'){
  $('heading').innerHTML='';
  const counts=await api('/summary');
  const pct=counts.n?Math.round(counts.done*100/counts.n):0;
  $('reported').textContent=counts.n.toLocaleString('en-IN');$('resolved').textContent=pct+'%';$('ring').style.setProperty('--pct',pct+'%');
  return;
 }
 $('heading').innerHTML=page==='report'?'<h1>'+(to==='pickup'?'Schedule pickup':'Report a waste issue')+'</h1>':`<div class="line"><h1>${({admin:'National overview',office:'Local body dashboard',resident:'My complaints'})[page]}</h1><button id="refresh" class="light">Refresh</button></div>`;
 if(page==='resident')await loadRows();
}
const link=r=>page==='admin'?`<button class="light" data-login="${r.district}/${r.authority}">${esc(r.agency)} · ${esc(districts[r.district][1])}</button>`:esc(r.agency);
document.addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b)safe(()=>navigate(b.dataset.page))});
$('heading').onclick=e=>{if(e.target.id==='refresh')safe(()=>loadRows())};
async function image(file){
 if(!file)return '';
 if(file.size>5242880||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPG, PNG or WebP up to 5 MB.');
 const pic=await createImageBitmap(file),canvas=document.createElement('canvas'),scale=Math.min(1,1100/Math.max(pic.width,pic.height));
 canvas.width=pic.width*scale;canvas.height=pic.height*scale;canvas.getContext('2d').drawImage(pic,0,0,canvas.width,canvas.height);
 return canvas.toDataURL('image/jpeg',.8);
}
$('gps').onclick=()=>{
 if(gps){gps='';$('gps').textContent='Add GPS coordinates';return}
 const fail=()=>warn('GPS unavailable. Enter your location manually.');
 if(!navigator.geolocation)return fail();
 navigator.geolocation.getCurrentPosition(({coords:c})=>{gps=c.latitude.toFixed(5)+', '+c.longitude.toFixed(5);$('gps').textContent='Remove GPS · '+gps},fail,{timeout:9000});
};
$('complaint').onsubmit=e=>{
 e.preventDefault();const f=e.target;
 if(!office||!district||page!=='report')return;
 $('send').disabled=true;
 safe(async()=>{
  const r={resident,district,authority:office,category:f.pickup.required?'Pickup '+f.pickup.value+' · '+f.category.value:f.category.value,address:f.address.value,details:f.details.value+(gps?' · GPS '+gps:''),photo:await image(f.photo.files[0])};
  const result=await api('/submit',r);
  recent=result;f.reset();gps='';$('gps').textContent='Add GPS coordinates';
  await navigate('resident');
 }).finally(()=>{$('send').disabled=false});
};
async function loadRows(scroll=false){
 const id=++seq;warn('');$('dashboard').textContent='Loading complaints…';
 const data=await api('/reports?mode='+page+'&code='+(page==='office'?office:resident));
 if(id!==seq)return;rows=data;
 if(page==='office'||page==='admin'){drawDesk();return}
 if(scroll)filter={};draw();
 if(scroll)$('dashboard').scrollIntoView({behavior:'smooth'});
}
const total=(a,s)=>a.filter(r=>r.status===s).length;
const group=a=>{
 const m=new Map();
 for(const r of a){
  const k=r.authority==='review'?'review'+r.district:r.authority;
  if(!m.has(k))m.set(k,{...r,count:0,done:0,areas:new Set()});
  const g=m.get(k);g.count++;g.done+=Number(r.status==='Resolved');g.areas.add(districts[r.district][1]);
 }
 return [...m.values()].sort((a,b)=>b.count-a.count);
};
function filtered(){
 return rows.filter(r=>(section!=='schedule'||r.category.startsWith('Pickup '))&&(!filter.state||districts[r.district][0]===filter.state)&&(!filter.d||filter.d===r.district)&&(!filter.k||filter.k===r.kind)&&(!filter.s||filter.s===r.status)&&(!filter.body||r.authority===filter.body));
}
function draw(){
 const admin=page==='admin',personal=page==='resident',list=filtered(),groups=group(list),done=total(list,'Resolved');
 let html=page==='office'?'<h2>'+esc(bodies.find(b=>b[0]===office)?.[1])+' · LGD '+office+'</h2>':'';
 if(personal&&recent){html+='<p class="receipt">Complaint #'+recent.id.slice(0,8).toUpperCase()+' registered · '+esc(recent.agency)+'</p>';recent=null}
 if(personal)html+='<p>This browser’s complaints · Earn 10 points for each verified cleanup.</p>';
 const select=(key,pairs,title)=>`<select aria-label="${title}" data-filter="${key}">${options(pairs,title)}</select>`;
 html+='<div class="filters">'+(admin?select('state',allStates,'All states and UTs')+select('d',districtList(filter.state),'All districts')+select('k',Object.entries(kinds),'All body types')+select('body',group(rows.filter(r=>(!filter.state||districts[r.district][0]===filter.state)&&(!filter.d||filter.d===r.district)&&(!filter.k||filter.k===r.kind))).filter(r=>r.kind!=='R').map(r=>[r.authority,r.agency+' · '+r.authority]),'All local bodies'):'')+select('s',states.map(s=>[s,s]),'All statuses')+'<button id="clear" class="light">Reset filters</button></div>';
 html+='<div class="stats">'+[['Complaints',list.length],['Open',list.length-done],['Resolved',done],personal?['Reward points',total(rows,'Resolved')*10]:admin?['Needs routing',total(list,'Needs routing')]:['Awaiting verification',total(list,'Awaiting verification')]].map(([k,v])=>`<article>${k}<strong>${v}</strong></article>`).join('')+'</div>';
 if(admin||section==='analytics'){
 html+='<div class="line"><h2>Reports by local body</h2><button id="export" class="light">Download CSV</button></div><p>Showing authorities with complaints in the selected area. Select a name to view its login.</p>';
 if(list.length)html+='<div class="table"><table><thead><tr><th>Local body</th><th>Type</th><th>State / UT</th><th>District</th><th>Total</th><th>Open</th><th>Resolved</th></tr></thead><tbody>'+groups.map(g=>`<tr><td>${g.kind==='R'?'Needs routing':link(g)}</td><td>${kinds[g.kind]}</td><td>${esc(districts[g.district][0])}</td><td>${esc([...g.areas].join(', '))}</td><td>${g.count}</td><td>${g.count-g.done}</td><td>${g.done}</td></tr>`).join('')+'</tbody></table></div>';
 }
 html+='<h2>Complaint register</h2><div class="cards">'+(list.map(card).join('')||'<article>No complaints here yet. Try another filter or select Report waste.</article>')+'</div>';
 $('dashboard').innerHTML=html;
 document.querySelectorAll('[data-filter]').forEach(el=>el.value=filter[el.dataset.filter]||'');
}
function card(r){
 const id=r.id.slice(0,8).toUpperCase();
 let controls='';
 if(page==='office'&&r.status==='New')controls='<input name="assignee" aria-label="Assign team" placeholder="Team or collector name" maxlength="60"><button value="start">Assign and start</button>';
 if(page==='office'&&r.status==='In progress')controls='<label>After photo<input required type="file" name="photo" accept="image/png,image/jpeg,image/webp"></label><button value="finish">Send for verification</button>';
 if(page==='office'&&r.category.startsWith('Pickup ')&&['New','In progress'].includes(r.status))controls+='<label>Pickup date<input type="date" name="reschedule" value="'+esc(r.category.slice(7,17))+'"></label><button class="light" formnovalidate value="reschedule">Update schedule</button>';
 if(page==='resident'&&r.status==='Awaiting verification')controls='<input name="feedback" placeholder="Optional feedback" maxlength="200"><button value="verify">Verify cleanup</button> <button value="reopen" class="light">Reopen</button>';
 if(page==='admin'&&r.kind==='R')controls='<button type="button" data-route="'+r.district+'">Choose authority</button>';
 return `<article><div class="line"><small>#${id} · ${new Date(r.created).toLocaleDateString('en-IN')}</small><b class="badge">${r.status}</b></div><h3>${esc(r.category)}</h3>
 <b>${esc(r.address)}</b><p>${esc(r.details)}</p><p>${esc(districts[r.district].slice(0,2).reverse().join(', '))}</p>${r.kind!=='R'&&page!=='office'?link(r):esc(r.agency)}
 ${r.assignee?'<p>Assigned to '+esc(r.assignee)+'</p>':''}${r.feedback?'<p>Feedback · '+esc(r.feedback)+'</p>':''}
 <div>${['photo','proof'].map(k=>r[k]?`<a class="photo" href="${esc(r[k+'Url']||'/image?key='+r[k])}" target="_blank"><img loading="lazy" alt="${k}" src="${esc(r[k+'Url']||'/image?key='+r[k])}">${k==='photo'?'Before':'After'}</a>`:'').join('')}</div>
 <form data-id="${r.id}">${controls}</form></article>`;
}
$('dashboard').onchange=e=>{
 const key=e.target.dataset.filter;if(!key)return;
 filter[key]=e.target.value;if(key==='state')filter.d='';if(['state','d','k'].includes(key))filter.body='';draw();
};
$('dashboard').onclick=e=>safe(async()=>{
 const el=e.target;
 if(el.dataset.login){showLogins(...el.dataset.login.split('/'));return}
 if(el.id==='clear'){filter={};draw()}
 if(el.dataset.route){
  const list=await api('/directory?d='+el.dataset.route);
  el.parentElement.innerHTML=list.length?'<select required name="to">'+options(list.map(([a,n,k,l])=>[a,n+' · '+l+' · '+a]),'Select authority')+'</select> <button value="route">Route complaint</button>':'No mapped authority in this district. Kept for review.';
 }
 if(el.id==='export'){
  const csv=[['State / UT','District','Local body','LGD code','Type','Total','Open','Resolved'],...group(filtered()).map(g=>[districts[g.district][0],[...g.areas].join(', '),g.agency,g.authority,kinds[g.kind],g.count,g.count-g.done,g.done])].map(a=>a.map(v=>'"'+String(v).replace(/^[+=@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv'}));a.download='EcoTrack-India.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
 }
});
$('dashboard').onsubmit=e=>{
 e.preventDefault();const f=e.target,b=e.submitter;if(!b)return;b.disabled=true;
 safe(async()=>{
  await api('/update',{id:f.dataset.id,action:b.value,date:f.reschedule?.value,office,resident,feedback:f.feedback?.value,assignee:f.assignee?.value,to:f.to?.value,photo:await image(f.photo?.files[0])});
  filter.s='';await loadRows();
 }).finally(()=>b.disabled=false);
};
safe(async()=>{
 districts=await api('/districts');
 allStates=[...new Set(Object.values(districts).map(x=>x[0]))].sort().map(s=>[s,s]);
 $('state').innerHTML=options(allStates,'Select state or UT');
 await navigate('home');
});
