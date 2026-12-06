/* Ephemeral monitor telemetry. This module has no storage, transport or rendering dependencies. */
(function(root){
  "use strict";

  const MAX_MESSAGE_BYTES = 3072;
  const FRESH_MS = 3000;
  const RETIRED_MS = 30000;
  const MAX_DEVICES = 128;
  const MIN_SEND_MS = 200;
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const isDeviceId = value => typeof value === "string" && UUID.test(value);
  const isSequence = value => Number.isSafeInteger(value) && value >= 1;
  const isTime = value => Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15;
  const isBool = value => typeof value === "boolean";
  const nullable = (value, check) => value === null || check(value);
  const isNumber = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
  const isInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  const exact = (object, keys) => !!object && typeof object === "object" && !Array.isArray(object) &&
    Object.keys(object).length === keys.length && keys.every(key => Object.hasOwn(object,key));
  const oneOf = (value, choices) => choices.includes(value);

  const snapshotKeys = ["values","nibp","art","alarms","audio","config"];
  const circulationKeys = ["source","rate"];
  const valueKeys = ["hr","spo2","rr","etco2","temp"];
  const nibpKeys = ["phase","s","d","m","at","failed","cuff"];
  const artKeys = ["s","d","m","zeroing","zeroAt"];
  const audioKeys = ["enabled","silencedUntil","muted"];
  const configFlags = ["leadsOff","probeOff","spo2Bad","freeze","soloMedia","vtPulse","pacerSpikes"];
  const configKeys = ["skin","layout","lead","co2Unit","traces","artLabel","rhythm",...configFlags];
  const optionalFlags = ["nibpOff","respOff","tempOff"];
  const optionalConfig = ["isch","capnographyRate",...optionalFlags];
  const ischemia = ["","ant","apic","sett","antsett","antlat","lat","inf","post","vd","wellens","dewinter","tronco"];
  const alarmKeys = ["code","priority"];
  const leads = ["II","III","aVR","aVL","aVF","I"];
  const traceIds = ["ecg","pleth","art","resp","co2"];
  const rhythms = ["sinus","af","vt","vf","asys","pea","svt","bav1","bav2a","bav2b","bav3","tdp","paced"];
  const alarmCodes = new Set([
    "FV","TV","Asistolia","FC alta","FC bassa","SpO2 bassa","SpO2 polso non rilevato",
    "SpO2 segnale debole","NIBP sist. alta","NIBP sist. bassa","FR alta","FR bassa","Apnea",
    "Derivazione staccata","SpO2 controllare sensore","EtCO2 alta","EtCO2 bassa","Desat","SpO2 alta",
    "Temp alta","Temp bassa","ART Sist. alta","ART Sist. bassa","ART Diast. alta","ART Diast. bassa",
    "ART Media alta","ART Media bassa"
  ]);

  function validateSnapshot(snapshot){
    const hasCirculation = Object.hasOwn(snapshot??{},"circulation");
    if (!exact(snapshot,hasCirculation?[...snapshotKeys,"circulation"]:snapshotKeys)) return false;
    const {values,nibp,art,alarms,audio,config,circulation} = snapshot;
    if (hasCirculation && (!exact(circulation,circulationKeys) ||
        !oneOf(circulation.source,["none","compressions","residual","spontaneous"]) ||
        !(circulation.source==="compressions" ? isInt(circulation.rate,60,140) : circulation.rate===0))) return false;
    const configFields=[...configKeys,...optionalConfig.filter(key=>Object.hasOwn(config??{},key))];
    if (!exact(config,configFields) || !oneOf(config.skin,["defib","icu","spot"]) ||
        !nullable(config.layout,value => oneOf(value,["basso","destra"])) ||
        !nullable(config.lead,value => oneOf(value,leads)) ||
        !oneOf(config.co2Unit,["mmHg","kPa"]) ||
        !nullable(config.artLabel,value => oneOf(value,["ABP","ART","Ao","UAP","FAP"])) ||
        !oneOf(config.rhythm,rhythms) || !configFlags.every(key => isBool(config[key])) ||
        !Array.isArray(config.traces) || config.traces.length > traceIds.length ||
        !config.traces.every(id => oneOf(id,traceIds)) ||
        new Set(config.traces).size !== config.traces.length ||
        optionalFlags.some(key=>Object.hasOwn(config,key)&&!isBool(config[key])) ||
        (Object.hasOwn(config,"isch")&&!oneOf(config.isch,ischemia)) ||
        (Object.hasOwn(config,"capnographyRate")&&(!config.traces.includes("co2")||!isInt(config.capnographyRate,0,150)))) return false;

    const valueBounds = [[0,300],[0,100],[0,150],[0,config.co2Unit === "kPa" ? 16 : 120],[25,45]];
    if (!exact(values,valueKeys) || !valueKeys.every((key,index) =>
      nullable(values[key], value => isNumber(value,...valueBounds[index])))) return false;

    if (!exact(nibp,nibpKeys) || !oneOf(nibp.phase,["idle","infl","defl"]) ||
        !nullable(nibp.at,isTime) || !isBool(nibp.failed) ||
        !["s","d","m"].every(key => nullable(nibp[key],value => isInt(value,0,300))) ||
        (nibp.phase === "idle" ? nibp.cuff !== null : !isInt(nibp.cuff,0,200))) return false;

    if (!nullable(art,value => exact(value,artKeys) && isBool(value.zeroing) &&
      nullable(value.zeroAt,isTime) &&
      ["s","d","m"].every(key => nullable(value[key],pressure => isInt(pressure,-3,300))))) return false;

    return exact(audio,audioKeys) && isBool(audio.enabled) && isBool(audio.muted) &&
      nullable(audio.silencedUntil,isTime) &&
      Array.isArray(alarms) && alarms.length <= 16 &&
      alarms.every(alarm => exact(alarm,alarmKeys) && alarmCodes.has(alarm.code) &&
        oneOf(alarm.priority,["hi","med","low"])) &&
      new Set(alarms.map(alarm => alarm.code)).size === alarms.length;
  }

  function validMonitorPacket(data){
    return exact(data,["seq","snapshot"]) && isSequence(data.seq) && validateSnapshot(data.snapshot);
  }

  // The marks contain only scalar metadata, including across socket hibernation.
  function hash(parts){
    const value = JSON.stringify(parts);
    let result = 2166136261;
    for (let i=0;i<value.length;i++) result = Math.imul(result ^ value.charCodeAt(i),16777619);
    return result >>> 0;
  }
  const fields = (object,keys) => keys.map(key => object[key]);
  function mark(snapshot,at){
    const {values,nibp,art,alarms,audio,config,circulation} = snapshot;
    const signature = hash([
      [nibp.phase,nibp.s,nibp.d,nibp.m,nibp.at,nibp.failed],
      art && [art.zeroing,art.zeroAt],alarms.map(alarm => fields(alarm,alarmKeys)),
      fields(audio,audioKeys),fields(config,[...configKeys,...optionalConfig]),circulation&&fields(circulation,circulationKeys)
    ]);
    const key = hash([signature,fields(values,valueKeys),nibp.cuff,art && [art.s,art.d,art.m]]);
    return {at,signature,key};
  }
  function sendInterval(previous,next){
    if (!previous) return 0;
    if (previous.signature !== next.signature) return MIN_SEND_MS;
    return previous.key !== next.key ? 500 : 1000;
  }
  function canSend(previous,next){
    return !previous || next.at-previous.at >= sendInterval(previous,next);
  }

  function validRelayIdentity(packet){
    return !!packet && isDeviceId(packet.id) && isDeviceId(packet.connection) && isTime(packet.startedAt);
  }
  function updateRegistry(registry,packet,now,serverEstimate=null){
    if (!validRelayIdentity(packet) || !isSequence(packet.seq) || !isTime(packet.sentAt) || !validateSnapshot(packet.snapshot) ||
        !Number.isFinite(now)) return false;
    const delay = serverEstimate === null ? 0 : Math.max(0,serverEstimate-packet.sentAt);
    if (!Number.isFinite(delay) || delay >= FRESH_MS) return false;
    const previous = registry.get(packet.id);
    if (previous && (packet.startedAt < previous.startedAt ||
      (packet.startedAt === previous.startedAt && packet.connection !== previous.connection) ||
      (packet.connection === previous.connection && (previous.offline ||
        packet.startedAt !== previous.startedAt || packet.seq <= previous.seq)))) return false;
    for (const [id,entry] of registry) if (now-entry.receivedAt > RETIRED_MS) registry.delete(id);
    registry.delete(packet.id);
    if (registry.size >= MAX_DEVICES) registry.delete(registry.keys().next().value);
    const {id,connection,startedAt,sentAt,seq,snapshot} = packet;
    registry.set(id,{id,connection,startedAt,sentAt,seq,snapshot,receivedAt:now-delay,offline:false});
    return true;
  }
  function removeDevice(registry,packet){
    if (!validRelayIdentity(packet)) return false;
    const current = registry.get(packet.id);
    if (!current || current.connection !== packet.connection || current.startedAt !== packet.startedAt ||
        current.offline) return false;
    // Keep the connection stamp briefly so an old packet cannot revive the device.
    registry.set(packet.id,{...current,snapshot:null,offline:true});
    return true;
  }
  function freshDevices(registry,now){
    return [...registry.values()].filter(entry => !entry.offline && now-entry.receivedAt < FRESH_MS);
  }

  root.SimtactDeviceTelemetry = Object.freeze({
    MAX_MESSAGE_BYTES,FRESH_MS,MIN_SEND_MS,isDeviceId,isTime,validateSnapshot,validMonitorPacket,
    mark,sendInterval,canSend,updateRegistry,removeDevice,freshDevices
  });
})(globalThis);
