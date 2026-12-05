"use strict";

const byId = id => document.getElementById(id);
const vitals = byId("vitals");
const feedback = byId("edit-feedback");
const monitor = document.querySelector(".monitor-review");
const isManualExample = new URLSearchParams(location.search).get("modalita") === "manuale";
let mode = isManualExample ? "manual" : "canonical";
let paused = false;

if (isManualExample) {
  byId("overview-title").textContent = "Sessione libera";
  byId("phase").hidden = true;
  document.querySelector('[data-action="Fase successiva"]').hidden = true;
  byId("open-ega").href = "ega.html?modalita=manuale";
}

const controls = [...vitals.querySelectorAll('input[type="range"]')].map(slider => ({
  slider, number: byId(slider.id + "-number"), baseline: slider.value,
}));

function renderAuthority() {
  const names = { canonical: paused ? "Fisiologia in pausa" : "Fisiologia attiva", manual: "Controllo manuale", override: "Override temporaneo" };
  const labels = {
    canonical: "Valori canonici del motore. Scegli come intervenire per modificarli.",
    manual: "Valori impostati dalla regia.",
    override: "Valori temporanei della regia. Il motore mantiene il proprio stato.",
  };
  byId("authority").textContent = names[mode];
  byId("authority-caption").textContent = labels[mode];
  vitals.disabled = mode === "canonical";
  byId("manual").hidden = mode === "manual";
  byId("override").hidden = mode !== "canonical" || paused || isManualExample;
  byId("resume").hidden = mode !== "manual" || isManualExample;
  for (const id of ["clear", "canonical", "override-duration"]) byId(id).hidden = mode !== "override";
  byId("pause").textContent = paused ? "Riprendi esercitazione" : "Pausa";
  byId("connection").textContent = paused ? "● Connesso · In pausa" : "● Connesso";
}

function chooseMode(next, focusId) {
  mode = next;
  if (mode === "canonical") {
    for (const { slider, number, baseline } of controls) {
      slider.value = number.value = baseline;
      slider.removeAttribute("aria-invalid");
      number.removeAttribute("aria-invalid");
    }
    byId("rhythm").selectedIndex = 0;
  }
  feedback.textContent = "";
  renderAuthority();
  byId(focusId).focus();
}

byId("manual").onclick = () => chooseMode("manual", "hr");
byId("override").onclick = () => chooseMode("override", "hr");
byId("resume").onclick = () => { paused = false; chooseMode("canonical", "manual"); };
byId("clear").onclick = () => chooseMode("canonical", paused ? "manual" : "override");
byId("pause").onclick = () => { paused = !paused; renderAuthority(); };
renderAuthority();

function confirmEdit() {
  const reversed = Number(byId("sys").value) < Number(byId("dia").value);
  for (const id of ["sys", "dia"]) {
    for (const field of [byId(id), byId(id + "-number")]) {
      if (reversed || !field.validity.valid) field.setAttribute("aria-invalid", "true");
      else field.removeAttribute("aria-invalid");
    }
  }
  feedback.textContent = reversed
    ? "La sistolica deve essere almeno pari alla diastolica."
    : "Valore dimostrativo aggiornato.";
}

for (const { slider, number } of controls) {
  slider.oninput = () => {
    number.value = slider.value;
    number.removeAttribute("aria-invalid");
    feedback.textContent = "";
  };
  slider.onchange = confirmEdit;
  number.oninput = () => { if (number.validity.valid) slider.value = number.value; };
  number.onchange = () => {
    if (!number.validity.valid) {
      number.setAttribute("aria-invalid", "true");
      feedback.textContent = "Inserisci un valore compreso fra " + number.min + " e " + number.max + ".";
      return;
    }
    number.removeAttribute("aria-invalid");
    confirmEdit();
  };
  number.onkeydown = event => { if (event.key === "Enter") number.blur(); };
}
byId("rhythm").onchange = confirmEdit;

const actionDialog = byId("action-dialog");
const actionFields = byId("action-fields");
const actionFeedback = byId("action-feedback");
const confirmAction = byId("confirm-action");
const actions = {
  "Terapie": { label: "Intervento", options: ["Supporto infusionale", "Somministrazione simulata"], command: "Conferma intervento" },
  "Ossigenazione": { label: "Supporto", options: ["Aria ambiente", "Ossigeno supplementare"], command: "Imposta supporto" },
  "Ventilazione": { label: "Modalità", options: ["Spontanea", "Manuale", "Ventilatore collegato"], command: "Imposta modalità" },
  "Rianimazione": { label: "Azione", options: ["Avvia RCP", "Interrompi RCP", "Conferma ROSC"], command: "Conferma azione" },
  "Defibrillazione": { description: "Conferma l’intervento sul defibrillatore virtuale.", command: "Conferma shock simulato" },
  "Reperti diagnostici": { label: "Reperto associato", options: ["ECG a 12 derivazioni", "Esame ematico"], command: "Mostra anteprima" },
  "Fase successiva": { description: "Passa da Compenso iniziale a Controllo della causa.", command: "Avanza fase" },
  "Registra evento": {
    label: "Categoria", options: ["Chiamata di aiuto", "Controllo ritmo", "RCP", "Defibrillazione", "Farmaco", "Accesso IV/IO", "Ventilazione", "Vie aeree", "ROSC", "Prelievi ed esami", "CRM", "Altro"],
    command: "Registra osservazione",
  },
  "Concludi esercitazione": { description: "Conferma la conclusione e apri il riepilogo dell’esercitazione." },
};

function addActionField(labelText, field) {
  const label = document.createElement("label");
  label.append(labelText, field);
  actionFields.append(label);
}
function addActionChoices(labelText, options) {
  const choice = document.createElement("select");
  for (const option of options) choice.add(new Option(option));
  addActionField(labelText, choice);
}

for (const button of document.querySelectorAll("[data-action]")) {
  button.onclick = () => {
    const title = button.dataset.action;
    const action = actions[title];
    byId("action-title").textContent = title;
    byId("action-description").textContent = action.description ?? "";
    actionFeedback.textContent = "";
    actionFields.replaceChildren();
    byId("finish").hidden = title !== "Concludi esercitazione";
    confirmAction.hidden = !action.command;
    confirmAction.disabled = false;
    confirmAction.textContent = action.command ?? "";

    if (action.options) addActionChoices(action.label, action.options);
    if (title === "Registra evento") {
      const note = document.createElement("textarea");
      note.rows = 2;
      addActionField("Nota facoltativa", note);
      const full = document.createElement("a");
      full.href = "observer.html#osservazione";
      full.textContent = "Vedi tutti i campi del registro";
      actionFields.append(full);
    }
    if (title === "Reperti diagnostici") addActionChoices("Destinatario", ["Monitor letto", "Schermo partecipanti"]);
    confirmAction.onclick = () => {
      if (title === "Fase successiva") {
        const phase = byId("phase");
        phase.textContent = "Controllo della causa";
        button.disabled = true;
        actionDialog.close();
        phase.tabIndex = -1;
        phase.focus();
        return;
      }
      actionFeedback.textContent = title === "Registra evento"
        ? "Osservazione registrata nell’esempio."
        : "Azione selezionata nel mockup.";
      confirmAction.disabled = true;
    };
    actionDialog.showModal();
  };
}

const canvas = byId("wave");
function drawMonitor() {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const scale = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.strokeStyle = "#1c393e";
  ctx.beginPath();
  for (let x = 0; x < width; x += 16) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
  for (let y = 0; y < height; y += 16) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
  ctx.stroke();
  const channels = [["ECG II", "#73e8a7"], ["Pletismografia", "#76dcf1"], ["Capnografia", "#f6cb82"]];
  channels.forEach(([label, color], index) => {
    const baseline = (index + .72) * height / 3;
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.font = "12px system-ui";
    ctx.fillText(label, 8, index * height / 3 + 16);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let x = 0; x <= width; x++) {
      const period = [105, 105, 224][index];
      const phase = (x % period) / period;
      const pulse = (position, spread) => Math.exp(-((phase - position) ** 2) / spread);
      const offset = [
        3 * pulse(.16, .006) - 6 * pulse(.32, .0005) + 22 * pulse(.38, .0006) - 6 * pulse(.44, .001) + 5 * pulse(.68, .01),
        15 * pulse(.37, .023) + 6 * pulse(.65, .025),
        Math.max(0, Math.min(20, (phase - .23) * 145, (.78 - phase) * 190)),
      ][index];
      if (x === 0) ctx.moveTo(x, baseline - offset);
      else ctx.lineTo(x, baseline - offset);
    }
    ctx.stroke();
  });
}

byId("device").onchange = () => {
  const selected = byId("device").value;
  const backup = selected === "backup";
  byId("monitor-source").textContent = selected === "offline"
    ? "Telemetria assente · proiezione locale di esempio"
    : "Misure del dispositivo · tracciati ricostruiti";
  byId("measured-hr").textContent = backup ? "106" : "108";
  byId("measured-spo").textContent = backup ? "94" : "95";
  byId("measured-bp").textContent = backup ? "110/68" : "112/70";
};
monitor.open = !matchMedia("(max-width: 760px)").matches;
monitor.addEventListener("toggle", drawMonitor);
addEventListener("resize", drawMonitor);
drawMonitor();
