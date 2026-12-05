const collections = ['events', 'trends', 'trendBuckets', 'receipts'];
const chunkSize = 32;
const storageVersion = 2;

export const historyIndexKey = 'history:index';
const runKey = generation => 'history:run:' + generation;
const chunkKey = (generation, field, offset) => `history:chunk:${generation}:${field}:${offset}`;
const unsupported = () => Object.assign(new Error('unsupported_history_storage'), {status:503});

export function validateHistoryIndex(index) {
  if (!Array.isArray(index.runs) || !Array.isArray(index.receipts) ||
      (Object.hasOwn(index,'storageVersion') && index.storageVersion !== storageVersion)) throw unsupported();
  return index;
}

function partition(run) {
  const {events, trends, trendBuckets, receipts, ...metadata} = run;
  const chunks = new Map();
  const lengths = {};
  for (const [field, entries] of Object.entries({events,trends,trendBuckets:trendBuckets??[],receipts:receipts??[]})) {
    lengths[field] = entries.length;
    for (let offset=0; offset<entries.length; offset+=chunkSize) {
      chunks.set(chunkKey(run.generation,field,offset),entries.slice(offset,offset+chunkSize));
    }
  }
  return {root:{...metadata,storageVersion,lengths},chunks};
}

export async function readHistoryRun(storage,generation) {
  const saved = await storage.get(runKey(generation));
  if (saved?.version !== 1 || saved.generation !== generation) throw unsupported();
  if (!Object.hasOwn(saved,'storageVersion')) {
    if (!Array.isArray(saved.events) || !Array.isArray(saved.trends)) throw unsupported();
    return {run:saved};
  }
  const {storageVersion:version,lengths,...run} = saved;
  if (version !== storageVersion || !lengths) throw unsupported();
  const keys=[];
  for (const field of collections) {
    const length=lengths[field];
    if (!Number.isSafeInteger(length)||length<0||length>1024) throw unsupported();
    for (let offset=0; offset<length; offset+=chunkSize) keys.push(chunkKey(generation,field,offset));
  }
  const chunks=keys.length ? await storage.get(keys) : new Map();
  for (const field of collections) {
    run[field]=[];
    for (let offset=0; offset<lengths[field]; offset+=chunkSize) {
      const entries=chunks.get(chunkKey(generation,field,offset));
      if (!Array.isArray(entries)||entries.length!==Math.min(chunkSize,lengths[field]-offset)) throw unsupported();
      run[field].push(...entries);
    }
  }
  return {run,chunks};
}

export function storeHistoryRun(values,removed,run,previous) {
  const {root,chunks}=partition(run);
  values[runKey(run.generation)]=root;
  for (const [key,entries] of chunks) {
    const old=previous?.chunks?.get(key);
    if (!old||old.length!==entries.length||entries.some((entry,index)=>entry!==old[index])) values[key]=entries;
  }
  for (const key of previous?.chunks?.keys()??[]) {
    if (!chunks.has(key)) removed.push(key);
  }
  return {run,chunks};
}

export function removeHistoryRun(removed,generation,previous) {
  removed.push(runKey(generation),...(previous.chunks?.keys()??[]));
}

export function versionedHistoryIndex(index) {
  return {...index,storageVersion};
}
