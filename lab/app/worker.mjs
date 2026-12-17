import {trajectory,manifest} from '../runtime/experiment.mjs';
import {inspect,diagnose} from '../runtime/observability.mjs';
let generation=0,paused=false;
const yieldThread=()=>new Promise(resolve=>setTimeout(resolve,0));
self.onmessage=async({data})=>{
 if(data.type==='pause'){paused=true;return}if(data.type==='resume'){paused=false;return}
 if(data.type!=='start')return;
 const g=++generation;paused=false;
 try{
  const spec=manifest(data.spec);
  // Interactive limits bound time between samples and memory use.
  if(spec.duration>3600||spec.sampleEvery>60||Math.ceil(spec.duration/spec.sampleEvery)>7200)throw Error('Interactive experiment exceeds limits');
  let batch=[],final=null;
  for(const point of trajectory(spec)){
   if(g!==generation)return;
   while(paused&&g===generation)await new Promise(r=>setTimeout(r,30));
   if(g!==generation)return;
   final=point.snapshot;
   batch.push({time:point.row.time,scenarioElapsed:point.row.scenarioElapsed,values:inspect(final,{gasUnit:'mmHg'}),issues:diagnose(final,{gasUnit:'mmHg'})});
   if(batch.length>=10||point.row.time===spec.duration){self.postMessage({type:'samples',rows:batch});batch=[]}
   await yieldThread();
  }
  self.postMessage({type:'done',manifest:spec,final});
 }catch(error){self.postMessage({type:'error',message:String(error?.message??error)})}
};