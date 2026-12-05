import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
const command=html.split('  command(t,data){')[1].split('  changed(){')[0];

test('a double touch on the same live shock keeps its ID, while a later shock is distinct',()=>{
  let now=1000;
  const sent=[];
  const socket=()=>({readyState:1,send:raw=>sent.push(JSON.parse(raw))});
  const sync=Object.assign(runInNewContext('({command(t,data){'+command+'})',{
    TRANSPORT:'ws',crypto,performance:{now:()=>now},
  }),{wsOk:true,ws:socket()});
  const shock={type:'shock',run:'current-run',rhythm:'sinus',hr:80};
  assert.equal(sync.command('resus',shock),true);
  now+=150;
  assert.equal(sync.command('resus',shock),true);
  assert.equal(sent[1].opId,sent[0].opId);
  now+=450;
  assert.equal(sync.command('resus',shock),true);
  assert.notEqual(sent[2].opId,sent[1].opId);
  now+=100;
  sync.wsOk=false;
  assert.equal(sync.command('resus',shock),false);
  assert.equal(sent.length,3);
  sync.ws=socket();
  sync.wsOk=true;
  assert.equal(sent.length,3);
  sync.command('resus',{...shock,run:'next-run'});
  assert.notEqual(sent[3].opId,sent[2].opId);
});
