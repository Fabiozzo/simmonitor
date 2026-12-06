(() => {
  const panel = document.querySelector('#action-panel');
  const title = document.querySelector('#action-title');
  const fields = document.querySelector('#action-fields');
  const feedback = document.querySelector('#action-feedback');
  if (!panel || !title || !fields || !feedback) return;

  const quickCpr = [...document.querySelectorAll('[data-cpr]')];
  let trigger = null;
  let activeAction = '';
  let cprActive = false;
  let cprLockedUntil = 0;
  let exerciseEnded = false;
  let oxygen = '';
  let ventilation = '';
  title.tabIndex = -1;
  feedback.setAttribute('role', 'status');

  function paragraph(text) {
    const element = document.createElement('p');
    element.textContent = text;
    fields.append(element);
    return element;
  }

  function button(text, onClick) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = text;
    element.addEventListener('click', onClick);
    fields.append(element);
    return element;
  }

  function link(text, href) {
    const element = document.createElement('a');
    element.className = 'button';
    element.textContent = text;
    element.href = href;
    fields.append(element);
  }

  function record(category, label) {
    feedback.textContent = label;
    panel.dispatchEvent(new CustomEvent('simtact:mock-event', {
      bubbles: true,
      detail: { category, label }
    }));
  }

  function syncCprButtons() {
    quickCpr.forEach(element => {
      element.textContent = cprActive ? 'Interrompi RCP' : 'Avvia RCP';
      element.disabled = exerciseEnded;
    });
  }

  function setCpr(nextState) {
    if (exerciseEnded || nextState === cprActive) return false;
    const now = performance.now();
    if (now < cprLockedUntil) {
      feedback.textContent = cprActive ? 'RCP simulata in corso.' : 'RCP simulata interrotta.';
      return false;
    }
    cprLockedUntil = now + 500;
    cprActive = nextState;
    syncCprButtons();
    record('RCP', cprActive ? 'RCP simulata avviata.' : 'RCP simulata interrotta.');
    return true;
  }

  const render = {
    Ossigenazione() {
      const current = paragraph(oxygen ? `Supporto simulato · ${oxygen}` : 'Seleziona il supporto di ossigenazione.');
      const choices = ['Aria ambiente', 'Cannula nasale', 'Maschera O₂'];
      const buttons = choices.map(choice => button(choice, () => {
        if (oxygen === choice) return;
        oxygen = choice;
        current.textContent = `Supporto simulato · ${oxygen}`;
        buttons.forEach((element, index) => {
          element.setAttribute('aria-pressed', String(choices[index] === oxygen));
        });
        record('Ossigenazione', `${choice} selezionata nel prototipo.`);
      }));
      buttons.forEach((element, index) => {
        element.setAttribute('aria-pressed', String(choices[index] === oxygen));
      });
    },

    Ventilazione() {
      const current = paragraph(ventilation ? `Ventilazione simulata · ${ventilation}` : 'Seleziona il supporto ventilatorio.');
      for (const choice of ['Spontanea', 'Manuale', 'Ventilatore collegato']) {
        button(choice, () => {
          if (ventilation === choice) return;
          ventilation = choice;
          current.textContent = `Ventilazione simulata · ${ventilation}`;
          record('Ventilazione', `Ventilazione simulata · ${choice}.`);
        });
      }
    },

    Terapie() {
      paragraph('Seleziona un intervento simulato.');
      for (const [label, confirmation] of [
        ['Cristalloidi', 'Cristalloidi registrati nel prototipo.'],
        ['Farmaco simulato', 'Farmaco registrato nel prototipo.']
      ]) {
        button(label, () => record('Terapie', confirmation));
      }
    },

    RCP() {
      const current = paragraph(cprActive ? 'RCP simulata in corso.' : 'RCP simulata non in corso.');
      const toggle = button(cprActive ? 'Interrompi RCP' : 'Avvia RCP', () => {
        setCpr(!cprActive);
        current.textContent = cprActive ? 'RCP simulata in corso.' : 'RCP simulata non in corso.';
        toggle.textContent = cprActive ? 'Interrompi RCP' : 'Avvia RCP';
      });
    },

    Defibrillazione() {
      paragraph('Comando del defibrillatore virtuale · Esercitazione dimostrativa');
      let armed = false;
      const arm = button('Simula carica', () => {
        if (exerciseEnded || armed || !panel.contains(arm) || panel.hidden) return;
        armed = true;
        arm.disabled = true;
        confirm.disabled = false;
        cancel.disabled = false;
        feedback.textContent = 'Carica simulata pronta. Conferma la scarica o annulla.';
        confirm.focus();
      });
      const confirm = button('Conferma scarica simulata', () => {
        if (exerciseEnded || !armed || !panel.contains(confirm) || panel.hidden) return;
        armed = false;
        confirm.disabled = true;
        arm.disabled = true;
        cancel.disabled = true;
        arm.textContent = 'Carica utilizzata';
        record('Defibrillazione', 'Scarica simulata registrata.');
        title.focus();
      });
      const cancel = button('Annulla carica', () => {
        if (!armed) return;
        armed = false;
        confirm.disabled = true;
        cancel.disabled = true;
        arm.disabled = false;
        feedback.textContent = 'Carica simulata annullata.';
        arm.focus();
      });
      confirm.disabled = true;
      cancel.disabled = true;
    },

    'Reperti diagnostici'() {
      paragraph('Seleziona un reperto dimostrativo.');
      const current = document.createElement('p');
      for (const label of ['ECG 12 derivazioni', 'Radiografia torace', 'Emocromo']) {
        button(label, () => {
          current.textContent = `${label} · Reperto dimostrativo selezionato`;
        });
      }
      fields.append(current);
    },

    'Registra evento'() {
      paragraph('Annota quanto osservato durante l’esercitazione.');
      const noteLabel = document.createElement('label');
      noteLabel.htmlFor = 'regia-event-note';
      noteLabel.textContent = 'Nota';
      const note = document.createElement('textarea');
      note.id = 'regia-event-note';
      note.rows = 2;
      note.maxLength = 250;
      fields.append(noteLabel, note);
      button('Registra osservazione', () => {
        const value = note.value.trim();
        if (!value) {
          feedback.textContent = 'Scrivi una nota per registrare l’osservazione.';
          note.focus();
          return;
        }
        note.value = '';
        record('Osservazione', value);
      });
    },

    Altro() {
      const shortcuts = [
        'Ossigenazione',
        'Ventilazione',
        'Defibrillazione',
        'Reperti diagnostici',
        'Registra evento'
      ];
      if (!exerciseEnded) {
        for (const action of shortcuts) {
          button(action, event => open(action, event.currentTarget));
        }
      }
      link('Collega Observer', 'observer.html');
      link('Configurazione', 'review.html#configurazione');
      button('Concludi esercitazione', event => open('Concludi esercitazione', event.currentTarget));
    },

    'Concludi esercitazione'() {
      if (exerciseEnded) {
        paragraph('Esercitazione dimostrativa conclusa.');
        link('Apri debriefing', 'debrief.html');
        return;
      }
      paragraph('Concludi questa esercitazione di esempio e apri il riepilogo.');
      button('Conferma conclusione', () => {
        if (exerciseEnded) return;
        exerciseEnded = true;
        syncCprButtons();
        fields.replaceChildren();
        link('Apri debriefing', 'debrief.html');
        record('Esercitazione', 'Esercitazione dimostrativa conclusa.');
        fields.querySelector('a').focus();
      });
    }
  };

  function open(action, source) {
    if (!Object.hasOwn(render, action)) return;
    if (source && !panel.contains(source)) trigger = source;
    activeAction = action;
    feedback.textContent = '';
    title.textContent = action;
    fields.replaceChildren();
    panel.hidden = false;
    const availableAfterEnd = ['Altro', 'Concludi esercitazione'];
    if (exerciseEnded && !availableAfterEnd.includes(action)) {
      paragraph('Esercitazione conclusa. Apri il debriefing per consultare il riepilogo.');
      link('Apri debriefing', 'debrief.html');
    } else {
      render[action]();
    }
    title.focus();
  }

  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    activeAction = '';
    fields.replaceChildren();
    feedback.textContent = '';
    if (trigger && !trigger.disabled) trigger.focus();
    else document.querySelector('[data-action="Altro"]')?.focus();
    trigger = null;
  }

  document.querySelectorAll('[data-action]').forEach(element => {
    element.addEventListener('click', () => open(element.dataset.action, element));
  });
  quickCpr.forEach(element => {
    element.addEventListener('click', () => {
      if (exerciseEnded) return;
      const nextState = !cprActive;
      const applied = setCpr(nextState);
      const acknowledgement = feedback.textContent;
      if (!applied && !panel.hidden && activeAction === 'RCP') return;
      open('RCP', element);
      feedback.textContent = acknowledgement;
    });
  });
  syncCprButtons();
  panel.querySelectorAll('button[data-close-action]').forEach(element => {
    element.addEventListener('click', close);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && activeAction && !event.defaultPrevented) {
      event.preventDefault();
      close();
    }
  });
})();
