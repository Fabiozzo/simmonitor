"use strict";

const byId = id => document.getElementById(id);
const vitals = byId("vitals");
const feedback = byId("edit-feedback");
const monitor = document.querySelector(".monitor-review");
const isManualExample = new URLSearchParams(location.search).get("modalita") === "manuale";
const narrow = matchMedia("(max-width: 800px)");
let mode = isManualExample ? "manual" : "automatic";
let paused = false;

if (isManualExample) {
  document.body.classList.add("manual-example");
  byId("overview-title").textContent = "Sessione libera";
  byId("phase").hidden = true;
  document.querySelector("[data-phase]").hidden = true;
  for (const link of document.querySelectorAll("[data-open-ega]")) link.href = "ega.html?modalita=manuale";
}

const controls = new Map([...vitals.querySelectorAll('input[type="range"]')].map(slider => [
  slider.id, { slider, number: byId(slider.id + "-number"), baseline: slider.value, committed: Number(slider.value) },
]));

function renderMode() {
  const names = { automatic: "Evoluzione automatica", manual: "Controllo manuale", temporary: "Modifica temporanea" };
  const labels = { automatic: "Valori calcolati", manual: "Valori impostati", temporary: "Valori temporanei" };
  byId("mode-status").textContent = names[mode];
  byId("mode-caption").textContent = labels[mode];
  vitals.disabled = mode === "automatic";
  byId("manual").hidden = mode === "manual";
  byId("override").hidden = mode !== "automatic" || paused || isManualExample;
  byId("resume").hidden = mode !== "manual" || isManualExample;
  for (const id of ["clear", "calculated", "override-duration"]) byId(id).hidden = mode !== "temporary";
}

function chooseMode(next, focusId) {
  mode = next;
  if (mode === "automatic") {
    for (const { slider, number, baseline } of controls.values()) {
      slider.value = number.value = baseline;
      controls.get(slider.id).committed = Number(baseline);
      slider.removeAttribute("aria-invalid");
      number.removeAttribute("aria-invalid");
    }
    byId("rhythm").selectedIndex = 0;
    byId("vt-pulse").hidden = true;
    byId("calculated").open = false;
  }
  showEdit();
  renderMode();
  paintMonitor();
  byId(focusId).focus({ preventScroll: true });
}

byId("manual").onclick = () => chooseMode("manual", "hr");
byId("override").onclick = () => chooseMode("temporary", "hr");
byId("resume").onclick = () => chooseMode("automatic", "manual");
byId("clear").onclick = () => chooseMode("automatic", paused ? "manual" : "override");
byId("pause").onclick = () => {
  paused = !paused;
  byId("pause").textContent = paused ? "Riprendi" : "Pausa";
  byId("pause").setAttribute("aria-pressed", String(paused));
  renderMode();
};
renderMode();

const phaseButton = document.querySelector("[data-phase]");
phaseButton.title = "Controllo della causa";
phaseButton.onclick = () => {
  const phase = byId("phase");
  phase.textContent = phaseButton.title;
  phaseButton.textContent = "Ultima fase";
  phaseButton.disabled = true;
  phase.tabIndex = -1;
  phase.focus({ preventScroll: true });
};

function showEdit(message = "", error = false) {
  feedback.textContent = message;
  feedback.classList.toggle("error", error);
}

function commit(control) {
  const { slider, number } = control;
  if (!number.validity.valid) {
    number.setAttribute("aria-invalid", "true");
    showEdit("Inserisci un valore compreso fra " + number.min + " e " + number.max + ".", true);
    return;
  }
  number.removeAttribute("aria-invalid");
  const isPressure = slider.id === "sys" || slider.id === "dia";
  if (isPressure) {
    const pressure = ["sys", "dia"].map(key => controls.get(key));
    const reversed = Number(pressure[0].slider.value) < Number(pressure[1].slider.value);
    for (const field of pressure) {
      field.slider.setAttribute("aria-invalid", String(reversed));
      field.number.setAttribute("aria-invalid", String(reversed || !field.number.validity.valid));
    }
    if (reversed || pressure.some(field => !field.number.validity.valid)) {
      showEdit(reversed ? "La sistolica deve essere almeno pari alla diastolica." : "Completa entrambi i valori di pressione.", true);
      return;
    }
    for (const field of pressure) field.committed = Number(field.slider.value);
  } else {
    control.committed = Number(slider.value);
  }
  showEdit("Valore dimostrativo aggiornato.");
  paintMonitor();
}

for (const control of controls.values()) {
  const { slider, number } = control;
  slider.oninput = () => {
    number.value = slider.value;
    number.removeAttribute("aria-invalid");
    showEdit();
  };
  slider.onchange = () => commit(control);
  number.oninput = () => { if (number.validity.valid) slider.value = number.value; };
  number.onchange = () => commit(control);
  number.onkeydown = event => { if (event.key === "Enter") number.blur(); };
}

const rhythmPresets = {
  sinus: 78, stachy: 130, sbrady: 42, bav1: 64, bav2a: 54, bav2b: 48, bav3: 38,
  af: 120, svt: 180, vt: 180, tdp: 230, asys: 0, pea: 60, paced: 70,
};
byId("rhythm").onchange = () => {
  const variant = byId("rhythm").value;
  byId("vt-pulse").hidden = variant !== "vt";
  byId("pulse").checked = false;
  if (Object.hasOwn(rhythmPresets, variant)) {
    const hr = controls.get("hr");
    hr.slider.value = hr.number.value = rhythmPresets[variant];
    commit(hr);
  } else {
    showEdit("Ritmo dimostrativo aggiornato.");
    paintMonitor();
  }
};
byId("pulse").onchange = paintMonitor;

const sensors = Object.fromEntries([...document.querySelectorAll(".channels input")].map(input => [input.id.slice(7), input]));
const measured = {
  bed: { hr: 108, spo: 95, et: 33, rr: 22, temp: 36.7, pressure: "112/70", map: 84, art: "110/68", artMap: 82 },
  backup: { hr: 106, spo: 94, et: 32, rr: 21, temp: 36.6, pressure: "110/68", map: 82, art: "109/67", artMap: 81 },
};
const temperatureFormat = new Intl.NumberFormat("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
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
  const channels = [
    ["ECG II", "#73e8a7", "ecg", 105],
    ["Pletismografia", "#76dcf1", "spo", 105],
    ["Capnografia", "#f6cb82", "capno", 224],
    ["Pressione arteriosa", "#f4a39a", "art", 105],
  ];
  channels.forEach(([label, color, sensor, period], index) => {
    const baseline = (index + .79) * height / channels.length;
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.font = "12px system-ui";
    ctx.fillText(label, 8, index * height / channels.length + 13);
    if (!sensors[sensor].checked || (sensor === "art" && byId("device").value === "offline")) return;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 0; x <= width; x++) {
      const phase = (x % period) / period;
      const pulse = (position, spread) => Math.exp(-((phase - position) ** 2) / spread);
      const offsets = [
        3 * pulse(.16, .006) - 6 * pulse(.32, .0005) + 22 * pulse(.38, .0006) - 6 * pulse(.44, .001) + 5 * pulse(.68, .01),
        15 * pulse(.37, .023) + 6 * pulse(.65, .025),
        Math.max(0, Math.min(20, (phase - .23) * 145, (.78 - phase) * 190)),
        16 * pulse(.26, .009) + 10 * pulse(.50, .021) + 4 * pulse(.72, .03),
      ];
      if (x === 0) ctx.moveTo(x, baseline - offsets[index]);
      else ctx.lineTo(x, baseline - offsets[index]);
    }
    ctx.stroke();
  });
}

function paintMonitor() {
  const device = byId("device").value;
  const projection = device === "offline";
  const values = measured[device] ?? Object.fromEntries([...controls].map(([key, control]) => [key, control.committed]));
  byId("monitor-source").textContent = projection
    ? "Telemetria assente · proiezione locale"
    : "Misure del dispositivo · tracciati ricostruiti";
  byId("measured-hr").textContent = sensors.ecg.checked ? values.hr : "—";
  byId("measured-spo").textContent = sensors.spo.checked ? values.spo : "—";
  byId("measured-et").textContent = sensors.capno.checked ? values.et : "—";
  byId("measured-rr").textContent = values.rr;
  byId("measured-temp").textContent = sensors.temp.checked ? temperatureFormat.format(values.temp) : "—";
  byId("nibp-label").textContent = projection ? "PA impostata" : "NIBP";
  const pressure = projection ? values.sys + "/" + values.dia : values.pressure;
  const map = projection ? Math.round(values.dia + (values.sys - values.dia) / 3) : values.map;
  byId("measured-bp").textContent = sensors.nibp.checked ? pressure : "—";
  byId("measured-nibp-map").textContent = sensors.nibp.checked ? "PAM " + map + " mmHg" : "Non disponibile";
  byId("measured-art").textContent = sensors.art.checked && !projection ? values.art : "—";
  byId("measured-art-map").textContent = sensors.art.checked && !projection ? "PAM " + values.artMap + " mmHg" : "Non disponibile";
  drawMonitor();
}

byId("device").onchange = paintMonitor;
for (const sensor of Object.values(sensors)) sensor.onchange = paintMonitor;
monitor.open = !narrow.matches;
monitor.addEventListener("toggle", drawMonitor);
new ResizeObserver(drawMonitor).observe(canvas);
paintMonitor();

document.addEventListener("simtact:mock-event", event => {
  byId("action-summary").textContent = event.detail.label;
});

let viewportFrame;
function adjustForKeyboard() {
  cancelAnimationFrame(viewportFrame);
  viewportFrame = requestAnimationFrame(() => {
    const viewport = window.visualViewport;
    const field = document.activeElement;
    const editing = field?.matches('input[type="number"], textarea');
    const inset = narrow.matches && editing && viewport && viewport.scale === 1
      ? Math.max(0, innerHeight - viewport.height - viewport.offsetTop)
      : 0;
    document.body.style.setProperty("--keyboard-inset", Math.round(inset) + "px");
    document.body.classList.toggle("keyboard-open", inset > 0);
    if (!narrow.matches || !editing) return;
    const dockTop = document.querySelector(".mobile-dock").getBoundingClientRect().top;
    const rect = field.getBoundingClientRect();
    if (rect.bottom + 8 > dockTop || rect.top < (viewport?.offsetTop ?? 0)) {
      field.scrollIntoView({ block: "center" });
    }
  });
}
window.visualViewport?.addEventListener("resize", adjustForKeyboard);
window.visualViewport?.addEventListener("scroll", adjustForKeyboard);
addEventListener("resize", adjustForKeyboard);
document.addEventListener("focusin", adjustForKeyboard);
document.addEventListener("focusout", adjustForKeyboard);
