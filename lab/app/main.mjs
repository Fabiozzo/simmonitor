import {example} from '../runtime/experiment.mjs';
import {variables} from '../runtime/observability.mjs';
const $=id=>document.getElementById(id), meta=new Map(variables.map(v=>[v.id,v]));
const defaults=['paco2','pao2','co','ph','lactate','va'];
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
let events=[],rows=[],worker=null,paused=false,manifest=null,final=null,build=null,requested=null,frame=0,follow=true;
const presets={oxygen:['airway',{fio2:0.4}],niv:['ventilator',{mode:'NIV',on:true,peep:5,dps:8,fio2:30,h:174,sex:'m'}],off:['ventilator',{mode:'NIV',on:false}],leak:['mask',{leak:true}],seal:['mask',{leak:false}],custom:['custom',{kind:'therapy',action:{}}]};
const status=(s)=>{$('status').textContent=s};
const fmt=n=>Number.isFinite(n)?Number(n.toPrecision(5)).toString():'—';
const gasFactor=0.133322368;
function displayed(v){return v&&v.unit==='mmHg'&&meta.get(v.id)?.unit==='kPa'&&$('units').value==='kPa'?{...v,unit:'kPa',value:v.value===null?null:v.value*gasFactor}:v}
function currentDoc(){const raw=$('document').value.trim();return raw?JSON.parse(raw):example($('patient').value,$('revision').value)}
function updateRevision(){const healthy=$('patient').value==='sim-ex-healthy';$('revision').options[1].disabled=healthy;if(healthy)$('revision').value='A3'}
$('patient').onchange=updateRevision;updateRevision();
$('loadDoc').onclick=()=>{try{$('document').value=JSON.stringify(example($('patient').value,$('revision').value),null,2)}catch(e){status(e.message)}};
$('eventKind').onchange=()=>{$('payload').value=JSON.stringify(presets[$('eventKind').value][1])};
function timeline(){ $('events').replaceChildren(...events.map((e,i)=>{const li=el('li',e.time+' s · '+e.kind);const b=el('button','Remove');b.disabled=!!worker;b.onclick=()=>{events.splice(i,1);timeline()};li.append(b);return li}))}
$('addEvent').onclick=()=>{try{const time=Number($('eventTime').value),p=JSON.parse($('payload').value),kind=presets[$('eventKind').value][0];if(!Number.isFinite(time)||time<0||!Number.isInteger(time*2))throw Error('Use a nonnegative 0.5 s grid');events.push({time,kind:kind==='custom'?p.kind:kind,action:kind==='custom'?p.action:p});events.sort((a,b)=>a.time-b.time);timeline()}catch(e){status(e.message)}};
for(const v of variables){const o=el('option',v.label+' · '+v.unit);o.value=v.id;$('extra').append(o)}$('extra').value='do2';
function chart(id){
 const m=meta.get(id),box=el('div',undefined,'chart'),vals=rows.map(r=>({t:r.time,v:displayed(r.values.find(v=>v.id===id))})),valid=vals.filter(x=>x.v?.status==='ok'&&Number.isFinite(x.v.value));
 const unit=displayed({id,unit:m.unit==='kPa'?'mmHg':m.unit,value:null})?.unit;
 box.append(el('h3',m.label+' · '+unit));
 if(!valid.length){box.append(el('p','No available samples','muted'));return box}
 let lo=Infinity,hi=-Infinity;for(const x of valid){lo=Math.min(lo,x.v.value);hi=Math.max(hi,x.v.value)}
 if(lo===hi){const delta=Math.max(Math.abs(lo)*.05,.01);lo-=delta;hi+=delta}
 const xmax=Math.max(1,requested?.duration??rows.at(-1).time),X=t=>48+236*t/xmax,Y=n=>96-76*(n-lo)/(hi-lo);
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 292 120');svg.setAttribute('role','img');svg.setAttribute('aria-label',m.label+' over simulated time');
 function node(tag,attrs,text){const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;svg.append(n)}
 for(const y of [20,58,96])node('line',{x1:48,x2:284,y1:y,y2:y,stroke:'#2b4054'});
 node('text',{x:1,y:23},fmt(hi));node('text',{x:1,y:99},fmt(lo));node('text',{x:48,y:113},'0');node('text',{x:284,y:113,'text-anchor':'end'},fmt(xmax)+' s');
 for(const event of requested?.events??[])node('line',{x1:X(event.time),x2:X(event.time),y1:20,y2:96,stroke:'#b28e5b','stroke-dasharray':'3 3'});
 let d='',open=false;for(const x of vals){if(x.v?.status!=='ok'){open=false;continue}d+=(open?' L':' M')+X(x.t).toFixed(2)+' '+Y(x.v.value).toFixed(2);open=true}
 node('path',{d,stroke:'#6fd5ce','stroke-width':1.7,fill:'none'});if(valid.length===1)node('circle',{cx:X(valid[0].t),cy:Y(valid[0].v.value),r:3,fill:'#6fd5ce'});
 const selected=rows[Number($('cursor').value)];if(selected)node('line',{x1:X(selected.time),x2:X(selected.time),y1:20,y2:96,stroke:'#d9e6f3',opacity:.6});
 box.append(svg);return box;
}
function render(){
 $('cards').replaceChildren(...defaults.map(chart));$('extraChart').replaceChildren(chart($('extra').value));
 const row=rows[Number($('cursor').value)],q=$('filter').value.toLowerCase();$('cursorTime').textContent=row?row.time+' s':'—';
 $('variables').replaceChildren(...(row?.values??[]).filter(v=>(meta.get(v.id).label+' '+v.id).toLowerCase().includes(q)).map(raw=>{const v=displayed(raw),m=meta.get(v.id),tr=el('tr');const name=el('td',m.label);name.title=m.kind+' · '+m.path+' · '+m.source+' · '+m.notes;tr.append(name,el('td',v.value===null?'—':fmt(v.value)+' '+v.unit),el('td',v.status,v.status==='invalid'?'warn':''));return tr}));
 $('diagnostics').textContent=row?.issues.length?row.issues.map(i=>i.id+': '+i.code).join(' · '):row?'No registered anomaly at this sample.':'';
}
function queueRender(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;render()})}
function controls(active){for(const id of ['patient','revision','duration','interval','document','loadDoc','eventTime','eventKind','payload','addEvent','run'])$(id).disabled=active; $('pause').disabled=!active; $('pause').textContent='Pause';timeline()}
function stop(){if(worker)worker.terminate();worker=null;paused=false;controls(false)}
function clear(){rows=[];manifest=null;final=null;requested=null;follow=true;$('progress').value=0;$('cursor').max=0;$('cursor').value=0;$('cursor').disabled=true;$('csv').disabled=true;$('json').disabled=true;queueRender()}
$('run').onclick=()=>{try{const spec={document:currentDoc(),duration:Number($('duration').value)*60,sampleEvery:Number($('interval').value),events:structuredClone(events)};if(!build)throw Error('Build metadata not available');stop();clear();requested=spec;worker=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});const w=worker;controls(true);status('Running…');w.onmessage=({data})=>{if(worker!==w)return;if(data.type==='samples'){rows.push(...data.rows);$('cursor').max=rows.length-1;$('cursor').disabled=false;if(follow)$('cursor').value=rows.length-1;$('progress').value=rows.at(-1).time/Math.max(1,spec.duration);queueRender()}else if(data.type==='done'){manifest=data.manifest;final=data.final;stop();$('progress').value=1;$('csv').disabled=false;$('json').disabled=false;status('Complete · '+rows.length+' samples');queueRender()}else if(data.type==='error'){stop();status('Stopped: '+data.message+' · partial samples are not a completed experiment')}};w.onerror=e=>{if(worker===w){stop();status('Worker error: '+e.message)}};w.postMessage({type:'start',spec})}catch(e){stop();status(e.message)}};
$('pause').onclick=()=>{if(worker){paused=!paused;worker.postMessage({type:paused?'pause':'resume'});$('pause').textContent=paused?'Resume':'Pause';status(paused?'Pause requested':'Running…')}};
$('reset').onclick=()=>{stop();clear();status('Ready')};
$('cursor').oninput=()=>{follow=Number($('cursor').value)===rows.length-1;queueRender()};$('units').onchange=queueRender;$('extra').onchange=queueRender;$('filter').oninput=queueRender;
function save(name,text,type){const url=URL.createObjectURL(new Blob([text],{type})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('json').onclick=()=>{if(manifest)save('simtact-experiment.json',JSON.stringify({build,manifest,rows,final,gasStorage:'mmHg'},null,2),'application/json')};
$('csv').onclick=()=>{if(!manifest)return;const ids=variables.map(v=>v.id),head=['time_s',...ids.flatMap(id=>{const m=meta.get(id),u=m.unit==='kPa'?'mmHg':m.unit;return [id+' ['+u+']',id+'_status']})];const quote=x=>'"'+String(x??'').replaceAll('"','""')+'"';const lines=[head,...rows.map(r=>[r.time,...r.values.flatMap(v=>[v.value,v.status])])];save('simtact-experiment.csv',lines.map(l=>l.map(quote).join(',')).join('\n'),'text/csv')};
async function load(){try{const [b,c]=await Promise.all(['build.json','coefficients.json'].map(async f=>{const r=await fetch('./'+f);if(!r.ok)throw Error('Missing '+f);return r.json()}));build=b;$('version').textContent='Lab '+b.version+' · engine SHA-256 '+b.engineSha256+' · source '+b.commit;$('coefficients').replaceChildren(...c.map(p=>{const a=el('article');a.append(el('strong',p.id+' · '+p.value+' '+p.unit),el('p',p.revision+' · '+p.classification),el('small',p.file+' · '+p.source));return a}));status('Ready')}catch(e){status(e.message)}}
render();load();