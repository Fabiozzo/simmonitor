/* Synthetic, editable training cases built from the same public case contract. */
(function(root) {
  "use strict";

  const examples=[
    {
      profile:'hemorrhage',mode:'hybrid',severity:'moderate',progression:true,priorMinutes:8,reserve:75,
      stato:{hr:96,sys:109,dia:69,spo2:97,rr:22,etco2:32,temp10:367},
      metabolism:{hemoglobin:12.8,lactate:2.4,bicarbonate:20,paco2:33},
      diseaseAction:{type:'control'},
      translations:{
        it:['Shock emorragico progressivo','Seguire portata e perdita ematica prima e dopo il controllo della fonte.',
          'Sanguinamento simulato attivo da 8 minuti. Confrontare pressione, perfusione ed EGA durante il supporto.',
          'Controllo della fonte','La perdita si arresta. Volume perso e massa eritrocitaria residua rimangono quelli raggiunti.'],
        de:['Fortschreitender hämorrhagischer Schock','Kreislauf und Blutverlust vor und nach Blutungskontrolle vergleichen.',
          'Die simulierte Blutung besteht seit 8 Minuten. Blutdruck, Perfusion und Blutgase unter Unterstützung vergleichen.',
          'Blutung kontrolliert','Der Blutverlust stoppt. Das bereits verlorene Volumen und die verbleibende Erythrozytenmasse bleiben bestehen.'],
        fr:['Choc hémorragique progressif','Comparer le débit et la perte sanguine avant et après le contrôle de la source.',
          'Hémorragie simulée active depuis 8 minutes. Comparer pression, perfusion et gaz du sang pendant le soutien.',
          'Contrôle de la source','La perte de sang cesse. Le déficit de volume et la masse érythrocytaire résiduelle sont conservés.'],
        en:['Progressive haemorrhagic shock','Compare circulation and blood loss before and after source control.',
          'Simulated bleeding has been active for 8 minutes. Compare pressure, perfusion and blood gases during support.',
          'Bleeding controlled','Blood loss stops. The existing volume deficit and remaining red cell mass are preserved.']
      }
    },
    {
      profile:'sepsis',mode:'dynamic',severity:'moderate',progression:true,priorMinutes:18,reserve:85,
      stato:{hr:108,sys:117,dia:70,spo2:96,rr:24,etco2:31,temp10:384},
      metabolism:{lactate:3.2,bicarbonate:20,paco2:32},
      translations:{
        it:['Shock distributivo a fenotipo settico','Distinguere pressione arteriosa, perfusione tissutale e andamento metabolico.',
          'Adulto sintetico febbrile con vasoplegia e lattato iniziale elevato. Valutare ossigenazione, portata ed EGA in serie.',
          'Rivalutazione della perfusione','Il supporto pressorio può migliorare la PAM mentre persiste il difetto microcircolatorio.'],
        de:['Distributiver Schock mit septischem Phänotyp','Arteriellen Druck, Gewebeperfusion und Stoffwechselverlauf unterscheiden.',
          'Simulierter fieberhafter Erwachsener mit Vasoplegie und initial erhöhtem Laktat. Oxygenierung und Verlauf der Blutgase beurteilen.',
          'Perfusion erneut beurteilen','Kreislaufunterstützung kann den Mitteldruck verbessern, während die Mikrozirkulation beeinträchtigt bleibt.'],
        fr:['Choc distributif à phénotype septique','Distinguer pression artérielle, perfusion tissulaire et évolution métabolique.',
          'Adulte synthétique fébrile, avec vasoplégie et lactate initial élevé. Suivre oxygénation, débit et gaz du sang.',
          'Réévaluation de la perfusion','Le soutien de la pression peut améliorer la PAM alors que le défaut microcirculatoire persiste.'],
        en:['Distributive shock with septic phenotype','Distinguish arterial pressure, tissue perfusion and metabolic trends.',
          'Febrile synthetic adult with vasoplegia and elevated initial lactate. Assess oxygenation, flow and serial blood gases.',
          'Perfusion reassessment','Pressure support can improve MAP while impaired microcirculation persists.']
      }
    },
    {
      profile:'cardiogenic-left',mode:'dynamic',severity:'severe',progression:false,priorMinutes:12,reserve:50,
      stato:{hr:98,sys:104,dia:68,spo2:92,rr:26,etco2:30,temp10:370},
      metabolism:{lactate:2.9,bicarbonate:21,paco2:35},
      translations:{
        it:['Shock cardiogeno sinistro','Collegare contrattilità, congestione e risposta al supporto.',
          'Profilo sinistro con bassa riserva, dispnea e lattato iniziale elevato. Osservare portata, scambio gassoso ed EGA.',
          'Rivalutazione del supporto','Un inotropo può aumentare la portata. L’ossigenazione dipende anche dallo shunt e dal supporto respiratorio.'],
        de:['Linksventrikulärer kardiogener Schock','Kontraktilität, Stauung und Reaktion auf Unterstützung verknüpfen.',
          'Linksventrikuläres Profil mit geringer Reserve, Atemnot und initial erhöhtem Laktat. Herzzeitvolumen, Gasaustausch und Blutgase verfolgen.',
          'Unterstützung erneut beurteilen','Inotropie kann das Herzzeitvolumen erhöhen. Die Oxygenierung hängt auch vom Shunt und der Atemunterstützung ab.'],
        fr:['Choc cardiogénique gauche','Relier contractilité, congestion et réponse au soutien.',
          'Profil gauche avec faible réserve, dyspnée et lactate initial élevé. Suivre débit, échanges gazeux et gaz du sang.',
          'Réévaluation du soutien','Le soutien inotrope peut augmenter le débit. L’oxygénation dépend aussi du shunt et de l’assistance respiratoire.'],
        en:['Left ventricular cardiogenic shock','Relate contractility, congestion and response to support.',
          'Left ventricular profile with reduced reserve, dyspnoea and elevated initial lactate. Observe cardiac output, gas exchange and blood gases.',
          'Support reassessment','Inotropic support can increase cardiac output. Oxygenation also depends on shunt and respiratory support.']
      }
    },
    {
      profile:'cardiogenic-right',mode:'dynamic',severity:'severe',progression:false,priorMinutes:10,reserve:60,
      stato:{hr:100,sys:106,dia:70,spo2:96,rr:21,etco2:31,temp10:369},
      metabolism:{lactate:2.6,bicarbonate:22,paco2:36},
      translations:{
        it:['Insufficienza ventricolare destra','Riconoscere la riduzione del flusso anterogrado e valutare gli effetti del carico.',
          'Adulto sintetico con ridotta funzione destra e ossigenazione inizialmente conservata. Confrontare pressione e perfusione.',
          'Rivalutazione del flusso','La risposta al supporto dipende da riempimento e carico polmonare. Confrontare il profilo con l’embolia.'],
        de:['Rechtsventrikuläre Insuffizienz','Verminderten Vorwärtsfluss erkennen und Folgen der Belastung beurteilen.',
          'Simulierter Erwachsener mit verminderter Rechtsherzfunktion und initial erhaltener Oxygenierung. Druck und Perfusion vergleichen.',
          'Vorwärtsfluss erneut beurteilen','Die Reaktion auf Unterstützung hängt von Füllung und pulmonaler Last ab. Mit dem Embolieprofil vergleichen.'],
        fr:['Insuffisance ventriculaire droite','Reconnaître la baisse du débit antérograde et évaluer les effets de la charge.',
          'Adulte synthétique avec dysfonction droite et oxygénation initialement conservée. Comparer pression et perfusion.',
          'Réévaluation du débit','La réponse au soutien dépend du remplissage et de la charge pulmonaire. Comparer avec le profil embolique.'],
        en:['Right ventricular failure','Identify reduced forward flow and assess the effects of loading.',
          'Synthetic adult with impaired right ventricular function and initially preserved oxygenation. Compare pressure and perfusion.',
          'Forward flow reassessment','Response to support depends on filling and pulmonary load. Compare this profile with pulmonary embolism.']
      }
    },
    {
      profile:'pulmonary-embolism',mode:'hybrid',severity:'moderate',progression:false,priorMinutes:12,reserve:75,
      stato:{hr:108,sys:111,dia:71,spo2:91,rr:25,etco2:27,temp10:369},
      metabolism:{lactate:2.5,bicarbonate:21,paco2:34},
      diseaseAction:{type:'relieve',remaining:0.25},
      translations:{
        it:['Embolia polmonare','Distinguere ostruzione vascolare e spazio morto alveolare.',
          'Adulto sintetico dispnoico. Confrontare il gradiente PaCO₂–EtCO₂, la perfusione e la risposta al supporto.',
          'Ostruzione ridotta','La fase riduce esplicitamente l’ostruzione al 25% della causa iniziale. Osservare portata e scambio gassoso.'],
        de:['Lungenembolie','Gefässobstruktion und alveolären Totraum unterscheiden.',
          'Simulierter Erwachsener mit Atemnot. PaCO₂–EtCO₂-Differenz, Perfusion und Unterstützungsreaktion vergleichen.',
          'Obstruktion vermindert','Die Phase reduziert die verbleibende Ursache auf 25% des Anfangswerts. Blutfluss und Gasaustausch verfolgen.'],
        fr:['Embolie pulmonaire','Distinguer obstruction vasculaire et espace mort alvéolaire.',
          'Adulte synthétique dyspnéique. Comparer le gradient PaCO₂–EtCO₂, la perfusion et la réponse au soutien.',
          'Obstruction réduite','La phase ramène l’obstruction résiduelle à 25% de la cause initiale. Observer le débit et les échanges gazeux.'],
        en:['Pulmonary embolism','Distinguish vascular obstruction from alveolar dead space.',
          'Dyspnoeic synthetic adult. Compare the PaCO₂–EtCO₂ gap, perfusion and response to support.',
          'Obstruction reduced','The phase explicitly reduces the residual obstruction to 25% of its starting cause. Observe flow and gas exchange.']
      }
    },
    {
      profile:'tension-pneumothorax',mode:'hybrid',severity:'severe',progression:true,priorMinutes:3,reserve:65,
      stato:{hr:106,sys:107,dia:67,spo2:90,rr:27,etco2:31,temp10:370},
      metabolism:{lactate:2,bicarbonate:23,paco2:40},
      diseaseAction:{type:'relieve'},
      translations:{
        it:['Pneumotorace iperteso','Collegare ventilazione, pressione pleurica e ritorno venoso.',
          'Adulto sintetico con dispnea. Confrontare compliance e perfusione durante ossigenazione o ventilazione.',
          'Causa rimossa','La rimozione esplicita riduce la pressione pleurica. Compliance e portata rispondono secondo il modello.'],
        de:['Spannungspneumothorax','Ventilation, Pleuradruck und venösen Rückstrom miteinander verknüpfen.',
          'Simulierter Erwachsener mit Atemnot. Compliance und Perfusion unter Oxygenierung oder Beatmung vergleichen.',
          'Ursache behoben','Die explizite Behebung senkt den Pleuradruck. Compliance und Herzzeitvolumen reagieren im Modell.'],
        fr:['Pneumothorax sous tension','Relier ventilation, pression pleurale et retour veineux.',
          'Adulte synthétique dyspnéique. Comparer la compliance et la perfusion sous oxygénation ou ventilation.',
          'Cause traitée','La correction explicite réduit la pression pleurale. La compliance et le débit évoluent selon le modèle.'],
        en:['Tension pneumothorax','Connect ventilation, pleural pressure and venous return.',
          'Dyspnoeic synthetic adult. Compare compliance and perfusion during oxygenation or ventilation.',
          'Cause relieved','Explicit relief reduces pleural pressure. Compliance and cardiac output respond through the model.']
      }
    },
    {
      profile:'scape',mode:'dynamic',severity:'severe',progression:false,priorMinutes:0,reserve:45,
      stato:{hr:112,sys:202,dia:116,spo2:86,rr:32,temp10:370,lRecl:65},
      metabolism:{hemoglobin:14,lactate:2,bicarbonate:23,paco2:34},
      translations:{
        it:['SCAPE · edema polmonare ipertensivo','Dispnea improvvisa e ipertensione marcata.','In pochi minuti compaiono ortopnea e sudorazione. Peso riferito stabile.','Rivalutazione','Confrontare pressione, sforzo respiratorio ed EGA nel tempo.'],
        de:['SCAPE · hypertensives Lungenödem','Plötzliche Dyspnoe bei starker Hypertonie.','Binnen Minuten Orthopnoe und Schweissausbruch. Gewicht unverändert.','Verlauf','Blutdruck, Atemarbeit und BGA im Verlauf vergleichen.'],
        fr:['SCAPE · œdème pulmonaire hypertensif','Dyspnée brutale et hypertension marquée.','Orthopnée et sueurs en quelques minutes. Poids stable.','Réévaluation','Comparer la pression, le travail respiratoire et les gaz du sang.'],
        en:['SCAPE · hypertensive pulmonary oedema','Abrupt breathlessness and severe hypertension.','Orthopnoea and sweating within minutes. No recent weight gain.','Reassessment','Compare blood pressure, respiratory effort and blood gases over time.']
      }
    },
    {
      profile:'hf-congestion',mode:'dynamic',severity:'severe',progression:false,priorMinutes:0,reserve:65,
      stato:{hr:96,sys:126,dia:80,spo2:90,rr:26,temp10:370,lRecl:65},
      metabolism:{hemoglobin:13,lactate:1.7,bicarbonate:25,paco2:39},
      translations:{
        it:['Scompenso cardiaco congestizio','Dispnea progressiva e aumento ponderale.','Ortopnea da tre notti, edemi declivi e aumento di 4 kg in una settimana.','Rivalutazione','Confrontare il sollievo respiratorio con la persistenza della congestione.'],
        de:['Herzinsuffizienz mit Volumenüberlastung','Zunehmende Dyspnoe und Gewichtszunahme.','Seit drei Nächten Orthopnoe, Beinödeme und 4 kg Gewichtszunahme in einer Woche.','Verlauf','Atemerleichterung und verbleibende Stauung vergleichen.'],
        fr:['Insuffisance cardiaque congestive','Dyspnée progressive et prise de poids.','Orthopnée depuis trois nuits, œdèmes des jambes et prise de 4 kg en une semaine.','Réévaluation','Comparer le soulagement respiratoire et la congestion résiduelle.'],
        en:['Congestive heart failure','Progressive breathlessness and weight gain.','Three nights of orthopnoea, leg swelling and a 4 kg weight gain in one week.','Reassessment','Compare respiratory relief with persistent congestion.']
      }
    },
    {
      profile:'lv-shock',mode:'dynamic',severity:'severe',progression:false,priorMinutes:0,reserve:45,
      stato:{hr:108,sys:82,dia:57,spo2:89,rr:28,temp10:366,lRecl:65},
      metabolism:{hemoglobin:14,lactate:4,bicarbonate:19,paco2:34},
      translations:{
        it:['Shock cardiogeno con edema polmonare','Insufficienza di pompa e ipoperfusione.','Estremità fredde, polso debole, oliguria riferita e rantoli bilaterali.','Rivalutazione','Confrontare ossigenazione, portata, pressione e lattato.'],
        de:['Kardiogener Schock mit Lungenödem','Pumpversagen und Minderperfusion.','Kalte Extremitäten, schwacher Puls, Oligurie und beidseits Rasselgeräusche.','Verlauf','Oxygenierung, Herzzeitvolumen, Blutdruck und Laktat vergleichen.'],
        fr:['Choc cardiogénique avec œdème pulmonaire','Défaillance de pompe et hypoperfusion.','Extrémités froides, pouls faible, oligurie et crépitants bilatéraux.','Réévaluation','Comparer oxygénation, débit, pression et lactate.'],
        en:['Cardiogenic shock with pulmonary oedema','Pump failure and hypoperfusion.','Cold extremities, weak pulse, reduced urine output and bilateral crackles.','Reassessment','Compare oxygenation, cardiac output, blood pressure and lactate.']
      }
    },
    {
      profile:'pulmonary-edema',mode:'dynamic',severity:'severe',progression:false,priorMinutes:0,reserve:75,
      stato:{hr:105,sys:148,dia:88,spo2:88,rr:28,drive:28,etco2:32,temp10:370,lRecl:65},
      metabolism:{hemoglobin:14,lactate:2,bicarbonate:23,paco2:36},
      translations:{
        it:['Edema polmonare cardiogeno · dinamico','Dispnea acuta e ortopnea in un paziente con disfunzione ventricolare sinistra.',
          'Rantoli bilaterali, sudorazione e difficoltà a parlare. Documentare la prima EGA.',
          'Rivalutazione','Confrontare sforzo, pressione, volumi ed EGA prima e dopo le variazioni del supporto.'],
        de:['Kardiogenes Lungenödem · dynamisch','Akute Atemnot und Orthopnoe bei Linksherzinsuffizienz.',
          'Beidseitige Rasselgeräusche, Schwitzen und Sprechdyspnoe. Erste BGA dokumentieren.',
          'Verlauf','Atemarbeit, Blutdruck, Volumina und BGA vor und nach Änderungen der Unterstützung vergleichen.'],
        fr:['Œdème pulmonaire cardiogénique · dynamique','Dyspnée aiguë et orthopnée sur dysfonction ventriculaire gauche.',
          'Crépitants bilatéraux, sueurs et difficulté à parler. Documenter les premiers gaz du sang.',
          'Réévaluation','Comparer effort, pression, volumes et gaz du sang avant et après modification de l’assistance.'],
        en:['Cardiogenic pulmonary oedema · dynamic','Acute dyspnoea and orthopnoea with left ventricular dysfunction.',
          'Bilateral crackles, sweating and difficulty speaking. Record the first blood gas.',
          'Reassessment','Compare effort, pressure, volumes and blood gases before and after changes in support.']
      }
    },
    {
      profile:'copd',mode:'dynamic',severity:'severe',progression:false,priorMinutes:0,reserve:100,
      stato:{hr:112,sys:150,dia:88,spo2:86,rr:30,etco2:54,temp10:378,co2On:false},
      metabolism:{hemoglobin:14,lactate:1.6,bicarbonate:32.2,paco2:64},
      translations:{
        it:['BPCO riacutizzata · dinamica','Prototipo sperimentale con fatica respiratoria e risposta alla NIV.',
          'Uomo di 71 anni, dispnea da tre giorni e ipercapnia cronica. Prelevare una prima EGA.',
          'Rivalutazione','Confrontare EGA, frequenza, volumi e sforzo. La rivalutazione lascia evolvere il paziente.'],
        de:['COPD-Exazerbation · dynamisch','Experimentelles Modell mit Atemmuskelermüdung und NIV.',
          '71 Jahre, seit drei Tagen Atemnot, chronische Hyperkapnie. Erste BGA abnehmen.',
          'Verlauf','BGA, Frequenz, Volumina und Atemarbeit vergleichen. Der Zustand wird weiter berechnet.'],
        fr:['Exacerbation de BPCO · dynamique','Prototype expérimental avec fatigue respiratoire et VNI.',
          'Homme de 71 ans, dyspnée depuis trois jours et hypercapnie chronique. Prélever les gaz du sang.',
          'Réévaluation','Comparer les gaz, la fréquence, les volumes et les efforts. Le patient continue à évoluer.'],
        en:['COPD exacerbation · dynamic','Experimental respiratory muscle fatigue and NIV response.',
          '71-year-old man with chronic hypercapnia and three days of dyspnoea. Obtain an initial blood gas.',
          'Reassessment','Compare gases, rate, volumes and effort. Reassessment leaves the simulation running.']
      }
    },
    {
      profile:'healthy',mode:'hybrid',
      stato:{hr:75,sys:117,dia:75,rr:14,temp10:370,lShunt:2,artOn:true},
      metabolism:{hemoglobin:14,lactate:1,bicarbonate:24.4},
      translations:{
        it:['Adulto sano a riposo','Osservare il paziente stabile in respiro spontaneo.',
          'Adulto di 70 kg in aria ambiente. Confrontare i parametri vitali e la prima emogasanalisi.',
          'Rivalutazione','Ripetere la gasometria e confrontarla con il valore iniziale senza riavviare il caso.'],
        de:['Gesunder Erwachsener in Ruhe','Stabile Vitalwerte bei Spontanatmung beobachten.',
          'Erwachsener, 70 kg, unter Raumluft. Vitalwerte und erste Blutgasanalyse vergleichen.',
          'Verlaufskontrolle','Die Blutgasanalyse wiederholen und ohne Neustart mit dem Ausgangswert vergleichen.'],
        fr:['Adulte sain au repos','Observer les constantes en ventilation spontanée.',
          'Adulte de 70 kg en air ambiant. Comparer les constantes et la première gazométrie.',
          'Réévaluation','Répéter la gazométrie et comparer les résultats sans redémarrer le scénario.'],
        en:['Healthy adult at rest','Observe a stable patient breathing spontaneously.',
          'A 70 kg adult breathing room air. Compare the vital signs and the initial blood gas.',
          'Reassessment','Repeat the blood gas and compare results without restarting the scenario.']
      }
    }
  ];

  // Same initial gases and review phase. Only the patient's mechanics differ.
  const copd=examples.find(item=>item.profile==='copd');
  for(const [variant,lR,lC,respiratoryReserve,inspiratoryStrength,labels] of [
    ['reserve',22,60,0.85,1,['Riserva conservata','Erhaltene Atemmuskelreserve','Réserve préservée','Preserved reserve']],
    ['trapping',25,70,0.85,1,['Iperinflazione dinamica','Dynamische Überblähung','Hyperinflation dynamique','Dynamic hyperinflation']],
    ['weakness',22,60,0.60,0.93,['Debolezza diaframmatica','Zwerchfellschwäche','Faiblesse diaphragmatique','Diaphragm weakness']]
  ]){
    const translations={};
    for(const [i,lang] of ['it','de','fr','en'].entries()){
      const [title,...rest]=copd.translations[lang];
      translations[lang]=[title.split(' · ')[0]+' · '+labels[i],...rest];
    }
    examples.push({...copd,variant,translations,respiration:{fio2:0.24,respiratoryReserve,inspiratoryStrength},
      stato:{...copd.stato,lR,lC}});
  }

  const categories={it:'Esempi fisiologici',de:'Physiologische Beispiele',
    fr:'Exemples physiologiques',en:'Physiological examples'};

  function cases(language='it'){
    const lang=typeof language==='string'&&Object.hasOwn(categories,language)?language:'it';
    const list=examples.map(({profile,variant,respiration,mode,severity,progression,priorMinutes,reserve,stato,metabolism,diseaseAction,translations})=>{
      const [titolo,descrizione,entryNote,review,reviewNote]=translations[lang];
      return {
        id:'sim-ex-'+profile+(variant?'-'+variant:''),titolo,descrizione,categoria:categories[lang],monitor:'icu',builtin:true,media:[],
        diseaseScenario:{version:1,mode,initial:profile==='healthy'?{profile}:{profile,severity,progression,priorMinutes,reserve},
          patient:profile==='healthy'?{weight:70,renalReserve:100,respiration:{variability:true,fio2:0.21},metabolism:{...metabolism}}:
            {metabolism:{...metabolism},...(['copd','pulmonary-edema','scape','hf-congestion','lv-shock'].includes(profile)?{respiration:{variability:true,...respiration}}:{})}},
        fasi:[
          {nome:titolo,note:entryNote,stato:{rhythm:'sinus',co2On:true,...stato},nibp:true,trend:0,mostra:'',
            dopo:[{label:review,fase:1,tipo:'',intervento:''}]},
          {nome:review,note:reviewNote,stato:{},nibp:false,trend:0,mostra:'',dopo:[],
            ...(diseaseAction?{diseaseAction:{...diseaseAction}}:{})}
        ]
      };
    });
    const advanced=structuredClone(list.find(x=>x.id==='sim-ex-hemorrhage'));
    advanced.id='sim-ex-hemorrhage-v2';
    advanced.titolo+=' · V2';
    advanced.fasi[0].nome=advanced.titolo;
    advanced.diseaseScenario.initial.hemorrhageModel=2;
    advanced.diseaseScenario.patient.renalReserve=100;
    advanced.diseaseScenario.patient.weight=70;
    const septic=['hyperdynamic','vasoplegic','mixed'].map((phenotype,i)=>{
      const example=structuredClone(list.find(x=>x.id==='sim-ex-sepsis'));
      const names={it:['iperdinamico','vasoplegico','misto'],de:['hyperdynamisch','vasoplegisch','gemischt'],
        fr:['hyperdynamique','vasoplégique','mixte'],en:['hyperdynamic','vasoplegic','mixed']};
      const source={it:'Controllo della fonte',de:'Herdkontrolle',fr:'Contrôle du foyer',en:'Source control'};
      const note={it:'La fonte è controllata, ma infiammazione e alterazioni microcircolatorie si risolvono gradualmente.',
        de:'Der Herd ist kontrolliert, Entzündung und Mikrozirkulationsstörung bilden sich jedoch langsam zurück.',
        fr:'Le foyer est contrôlé, mais les anomalies inflammatoires et microcirculatoires régressent progressivement.',
        en:'The infection source is controlled, but inflammation and microcirculatory dysfunction resolve gradually.'};
      example.id='sim-ex-sepsis-v2-'+phenotype;
      example.titolo+=' · V2 · '+names[lang][i];
      example.fasi[0].nome=({it:'Sepsi',de:'Sepsis',fr:'Sepsis',en:'Sepsis'})[lang]+' V2 · '+names[lang][i];
      Object.assign(example.diseaseScenario.initial,{sepsisModel:2,sepsisPhenotype:phenotype});
      example.diseaseScenario.mode='hybrid';example.diseaseScenario.patient.renalReserve=100;
      example.diseaseScenario.patient.weight=70;
      example.fasi[1].nome=source[lang];example.fasi[1].note=note[lang];
      example.fasi[1].diseaseAction={type:'control-infection'};
      example.fasi[0].dopo[0].label=source[lang];
      return example;
    });
    const mixed=['hemorrhage','cardiogenic-left','pulmonary-embolism'].map((profile,i)=>{
      const example=structuredClone(septic[1]);
      const names={it:['Emorragia','Disfunzione VS','Embolia polmonare'],de:['Blutung','LV-Dysfunktion','Lungenembolie'],
        fr:['Hémorragie','Dysfonction VG','Embolie pulmonaire'],en:['Haemorrhage','LV dysfunction','Pulmonary embolism']};
      const suffix=names[lang][i];
      example.id='sim-ex-mixed-'+profile;example.titolo='Sepsis V2 + '+suffix;example.fasi[0].nome=example.titolo;
      example.descrizione={it:'Due cause indipendenti, un solo sistema circolatorio.',de:'Zwei unabhängige Ursachen, ein Kreislauf.',
        fr:'Deux causes indépendantes, une seule circulation.',en:'Two independent causes, one circulation.'}[lang];
      example.fasi[0].note=example.descrizione;
      Object.assign(example.diseaseScenario.initial,{mixedWith:profile,mixedSeverity:'moderate'});
      return example;
    });
    return [...list,advanced,...septic,...mixed];
  }

  root.SimtactScenarioExamples=Object.freeze({cases});
})(globalThis);
