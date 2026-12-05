export const mediaOperationSchema = [
  `CREATE TABLE IF NOT EXISTS media_operations (
     id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, state TEXT NOT NULL
       CHECK(state IN ('uploading','deleting','deleted')),
     r2key TEXT NOT NULL, size INTEGER NOT NULL, mime TEXT, kind TEXT, name TEXT,
     created INTEGER NOT NULL, created_by TEXT
   )`,
  'CREATE INDEX IF NOT EXISTS media_operations_tenant ON media_operations (tenant_id, state)',
  'CREATE TABLE IF NOT EXISTS media_tenant_deletions (tenant_id TEXT PRIMARY KEY)',
];

const operation = (db, tenant, id) => db.prepare(
  'SELECT * FROM media_operations WHERE tenant_id=? AND id=?'
).bind(tenant,id).first();

export async function reserveUpload(db, {id,tenant,key,size,mime,kind,name,now,by}) {
  const result = await db.prepare(`
    INSERT INTO media_operations (id,tenant_id,state,r2key,size,mime,kind,name,created,created_by)
    SELECT ?, id, 'uploading', ?, ?, ?, ?, ?, ?, ? FROM tenants
    WHERE id=? AND active=1
      AND quota_mb*1048576 >= ? +
        (SELECT COALESCE(SUM(size),0) FROM media WHERE tenant_id=tenants.id) +
        (SELECT COALESCE(SUM(size),0) FROM media_operations WHERE tenant_id=tenants.id AND state!='deleted')
      AND NOT EXISTS (SELECT 1 FROM media WHERE id=?)
    ON CONFLICT(id) DO NOTHING`
  ).bind(id,key,size,mime,kind,name,now,by,tenant,size,id).run();
  if (result.meta.changes===1) return 'reserved';
  const ready = await db.prepare(
    'SELECT * FROM media WHERE tenant_id=? AND id=?'
  ).bind(tenant,id).first();
  if (ready) return ready.size===size&&ready.mime===mime ? 'ready' : 'conflict';
  const pending = await operation(db,tenant,id);
  if (!pending) return 'quota';
  return pending.state==='uploading'&&pending.size===size&&pending.mime===mime ? 'pending' : 'conflict';
}

async function publishUpload(db, tenant, id) {
  await db.batch([
    db.prepare(`INSERT INTO media (id,tenant_id,kind,name,note,mime,size,r2key,data,created,created_by)
      SELECT id,tenant_id,kind,name,'',mime,size,r2key,NULL,created,created_by
      FROM media_operations WHERE tenant_id=? AND id=? AND state='uploading'`).bind(tenant,id),
    db.prepare("DELETE FROM media_operations WHERE tenant_id=? AND id=? AND state='uploading'").bind(tenant,id),
  ]);
}

export async function uploadMedia(db,bucket,metadata,body,makeFixedStream) {
  const result=await reserveUpload(db,metadata);
  if (result!=='reserved') {
    await body.cancel();
    return result;
  }
  // With an ambiguous failure, leave the reservation intact for offline verification.
  const fixed=makeFixedStream(metadata.size);
  const abort=new AbortController();
  const writing=body.pipeTo(fixed.writable,{signal:abort.signal});
  const storing=Promise.resolve().then(()=>bucket.put(metadata.key,fixed.readable,{
    httpMetadata:{contentType:metadata.mime},
  }));
  let object;
  try { [object]=await Promise.all([storing,writing]); }
  catch (error) {
    abort.abort();
    await Promise.allSettled([writing,storing]);
    throw error;
  }
  if (object?.size!==metadata.size) throw new Error('incomplete_media_upload');
  await publishUpload(db,metadata.tenant,metadata.id);
  return 'ready';
}

async function completeDeletion(db,bucket,row) {
  await bucket.delete(row.r2key);
  await db.prepare(`UPDATE media_operations SET state='deleted',size=0
    WHERE tenant_id=? AND id=? AND state='deleting'`).bind(row.tenant_id,row.id).run();
}

export async function deleteMedia(db,bucket,tenant,id,now) {
  const ready=await db.prepare('SELECT r2key FROM media WHERE tenant_id=? AND id=?').bind(tenant,id).first();
  if (!bucket && (ready?.r2key || await operation(db,tenant,id))) return 'unavailable';
  const results=await db.batch([
    db.prepare(`INSERT INTO media_operations (id,tenant_id,state,r2key,size,created)
      SELECT id,tenant_id,'deleting',r2key,size,? FROM media WHERE tenant_id=? AND id=? AND r2key IS NOT NULL
      ON CONFLICT(id) DO NOTHING`).bind(now,tenant,id),
    db.prepare('DELETE FROM media WHERE tenant_id=? AND id=?').bind(tenant,id),
  ]);
  const row=await operation(db,tenant,id);
  if (row?.state==='deleting') {
    if (!bucket) return 'unavailable';
    await completeDeletion(db,bucket,row);
  }
  if (row?.state==='uploading') return 'pending';
  return row||results[1].meta.changes ? 'deleted' : 'missing';
}

// Maintenance must run against a quiesced, isolated copy or with writers stopped.
export async function reconcileMedia(db,bucket,{apply=false}={}) {
  const actions=[];
  const operations=(await db.prepare("SELECT * FROM media_operations WHERE state!='deleted'").all()).results;
  for (const row of operations) {
    if (row.state==='deleting') {
      actions.push({id:row.id,action:'finish-delete'});
      if (apply) await completeDeletion(db,bucket,row);
      continue;
    }
    const object=await bucket.head(row.r2key);
    const valid=object?.size===row.size&&object.httpMetadata?.contentType===row.mime;
    actions.push({id:row.id,action:valid?'publish':object?'quarantine':'release'});
    if (apply && valid) await publishUpload(db,row.tenant_id,row.id);
    if (apply && !object) await db.prepare("DELETE FROM media_operations WHERE id=? AND state='uploading'").bind(row.id).run();
  }
  const references=new Set((await db.prepare(`SELECT r2key FROM media WHERE r2key IS NOT NULL
    UNION SELECT r2key FROM media_operations WHERE state!='deleted'`).all()).results.map(row=>row.r2key));
  let cursor;
  do {
    const page=await bucket.list({cursor});
    for (const object of page.objects) {
      if (!references.has(object.key)) actions.push({key:object.key,action:'orphan'});
    }
    cursor=page.truncated?page.cursor:undefined;
  } while (cursor);
  for (const row of (await db.prepare('SELECT id,r2key,size,mime FROM media WHERE r2key IS NOT NULL').all()).results) {
    const object=await bucket.head(row.r2key);
    if (!object || object.size!==row.size || object.httpMetadata?.contentType!==row.mime) {
      actions.push({id:row.id,action:object?'metadata-mismatch':'missing-object'});
    }
  }
  return actions;
}

export async function checkedMediaBody(body,mime) {
  if (!body) return null;
  const reader=body.getReader();
  const prefix=new Uint8Array(12);
  const chunks=[];
  let length=0;
  while (length<prefix.length) {
    const {value,done}=await reader.read();
    if (done) break;
    chunks.push(value);
    const count=Math.min(value.length,prefix.length-length);
    prefix.set(value.subarray(0,count),length);
    length+=count;
  }
  const text=(offset,count)=>String.fromCharCode(...prefix.subarray(offset,offset+count));
  const matches=(...bytes)=>length>=bytes.length && bytes.every((byte,index)=>prefix[index]===byte);
  const valid={
    'image/jpeg':matches(255,216,255),
    'image/png':matches(137,80,78,71,13,10,26,10),
    'image/gif':['GIF87a','GIF89a'].includes(text(0,6)),
    'image/webp':text(0,4)==='RIFF'&&text(8,4)==='WEBP',
    'video/webm':matches(26,69,223,163),
    'video/mp4':text(4,4)==='ftyp',
    'video/quicktime':['ftyp','moov','mdat','wide','free'].includes(text(4,4)),
    'application/pdf':text(0,5)==='%PDF-',
  };
  if (!valid[mime]) {
    await reader.cancel();
    return null;
  }
  return new ReadableStream({
    async pull(controller) {
      if (chunks.length) controller.enqueue(chunks.shift());
      else {
        const {value,done}=await reader.read();
        if (done) controller.close();
        else controller.enqueue(value);
      }
    },
    cancel:reason=>reader.cancel(reason),
  });
}
