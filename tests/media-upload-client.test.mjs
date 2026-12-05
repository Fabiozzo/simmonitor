import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
const upload=html.split('  upload(file, kind, onProg){')[1].split('  /* lab results:')[0];

function client(statuses) {
  const requests=[];
  class XMLHttpRequest {
    upload={};
    headers={};
    open(method,path){this.path=path;this.method=method;}
    setRequestHeader(key,value){this.headers[key]=value;}
    send(file){
      requests.push({file,path:this.path,method:this.method,key:this.headers['idempotency-key']});
      const status=statuses.shift();
      if (status===null) this.onerror();
      else {
        this.status=status;
        this.responseText=status===200?'{"id":"synthetic"}':'{"error":"quota"}';
        this.onload();
      }
    }
  }
  return {requests,upload:runInNewContext('({upload(file, kind, onProg){'+upload+'})',{crypto,XMLHttpRequest}).upload};
}

test('library retries a lost upload response once with the same idempotency key',async()=>{
  const {upload,requests}=client([null,200]);
  const file={name:'pixel.png',type:'image/png'};
  assert.equal((await upload(file)).id,'synthetic');
  assert.equal(requests.length,2);
  assert.match(requests[0].key,/^[0-9a-f]{32}$/);
  assert.deepEqual(requests[1],requests[0]);
});

test('library stops retrying after one network retry or a definite HTTP rejection',async()=>{
  const file={name:'pixel.png',type:'image/png'};
  const rejected=client([413]);
  await assert.rejects(rejected.upload(file),reason=>reason==='quota');
  assert.equal(rejected.requests.length,1);
  const offline=client([null,null]);
  await assert.rejects(offline.upload(file),reason=>reason==='net');
  assert.equal(offline.requests.length,2);
});
