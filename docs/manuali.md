# Manuali operatore di riferimento

I manuali **non sono nel repository** (copyright del produttore). Le copie PDF sono nella cartella condivisa del progetto (`/mnt/project-files/`). Il simulatore riproduce solo l'aspetto e il comportamento a scopo didattico: niente marchi, loghi o nomi commerciali nell'interfaccia.

| Vista del simulatore | Apparecchio di riferimento | File (cartella del progetto) |
|---|---|---|
| Monitor, layout `defib` | Defibrillatore/monitor ZOLL X Series (Operator's Guide 9650-002355-01 Rev B, 01/2018) | `Zoll+X+Series+Opporators+Guide+01.2018.pdf` |
| Monitor, layout `icu` | Monitor paziente Philips IntelliVue MX (Instructions for Use) | `philipps mx.pdf` |
| Ventilatore da trasporto (`#vent-`) | HAMILTON-T1, SW 3.1.x (Operator's Manual 10101879/02) | `HAMILTON-T1_ops-manual_v3.1.x_en_10101879.02.pdf` |
| Ventilatore d'emergenza (`#ventem-`) | HAMILTON-EM7, SW 1.1.x (Operator's Manual 10160370/01) | `HAMILTON-EM7_ops-manual_v1.1.x_en_10160370.01.pdf` |

## Dove cercare (sezioni utili)

### Defibrillatore (ZOLL X Series)
- Defibrillazione manuale, energie di default (1°/2°/3° shock adulto 120/150/200 J, pediatrico 50/70/85 J), disarmo dopo 60 s: cap. 15 (p. 15-1 e seguenti).
- Cardioversione sincronizzata (marcatore S sull'onda R, uscita dal SYNC dopo lo shock): cap. 15, p. 15-12.
- Analisi in modalità manuale (Advisory): cap. 16. Modalità AED e messaggi (SHOCK CONSIGLIATO, NESSUNO SHOCK CONSIGLIATO 10 s): cap. 13.
- Pacing: cap. 18 (modo Domanda/Fisso; frequenza 30-180 ppm a passi di 5, 10 sopra 100; uscita 10-140 mA, +10 mA in salita, -5 mA in discesa; soglia tipica 40-80 mA).
- Limiti di allarme e default per parametro: FC cap. 7, NIBP cap. 8, CO2 cap. 9, SpO2 cap. 10, IBP cap. 11, Temp cap. 12.
- Tempo di carica (< 7 s a 200 J con batteria nuova): appendice Specifiche.

### Monitor posto letto (Philips MX)
- Allarmi e limiti: cap. "Alarms" (p. 65-81).
- Intervalli e passi dei limiti: Specifiche, tabelle "Alarm Specifications" (ECG/FC, SpO2, NBP, Temp, CO2, pressioni invasive).
- Valori di fabbrica: appendice "Default Settings" (FC 50-120, Resp 8-30, apnea 20 s, SpO2 90-100, Desat 80, NBP 160/90-90/50, Temp 36-39, etCO2 25-60, ABP allarmi da Sist.).

### Ventilatore da trasporto (HAMILTON-T1)
- Plimit e allarme Pressione alta (sempre 10 cmH2O di differenza): sez. 5.6.1, p. 112-113.
- Apnea backup: sez. 5.6.3. Limiti di allarme: sez. 5.7.
- Intervalli e default dei comandi: Tabella 15-9, p. 324-328. Allarmi regolabili: Tabella 15-13, p. 336-338.

### Ventilatore d'emergenza (HAMILTON-EM7)
- Modalità disponibili: Tabella 5-1, p. 103 ((S)CMV e SIMV a volume controllato e flusso controllato, PCV+, DuoPAP, SPONT, ASV, NIV, NIV-ST, CPAP, Terapia O2).
- Comandi di pressione e Plimit (solo in ASV, sempre Pressione alta - 10 mbar): sez. 4.6.1, p. 89-90.
- Intervalli e default dei comandi: Tabella 12-10, p. 239-241. Allarmi: sez. 12.8, p. 245-246.

## Verifica del 30/11/2026 (v2.5)

Corretto nel codice perché diverso dal manuale:

- **Defibrillatore**: frequenza di stimolazione a passi di 5 ppm fino a 100 e di 10 ppm sopra; uscita +10 mA in salita, -5 mA in discesa. Dopo un'analisi con shock consigliato l'energia segue la scala di default (120/150/200 J adulto, 50/70/85 J pediatrico) invece di andare sempre a 200 J. "Shock non consigliato" resta 10 s. Intervalli dei limiti di allarme allineati a quelli dell'X Series.
- **Monitor posto letto**: limiti FC 15-300 (passi di 1 sotto 40), SpO2 sup. 50-100, Desat non sopra il limite inferiore, Resp inf. fino a 95, etCO2 inf. 10-90 mmHg (kPa: sup. 2-13, inf. 1-12), Temp a passi di 0,1 °C, Δ allarme grave pressione 0-25 mmHg. I limiti FR sopra 80 non vengono più tagliati a 80.
- **Ventilatori**: Plimit e Pressione alta legati (+10) in tutte le modalità; la pressione erogata non supera mai Plimit (allarmi "Limitazione pressione" e "Controllare Plimit", anche in DuoPAP/APRV). Intervalli: I:E 1:9-4:1, Plimit 5-60, Trigger 0,5-20 l/min, P alta fino a 60, T alta 0,1-40 s, T bassa 0,2-40 s, VolMin basso/alto 0,1-50 l/min, fTotale alta 1-99 (default 40). PSIMV+ tolto dal ventilatore d'emergenza (non esiste sull'EM7).

Decisioni del 30/11/2026 (v2.6):

- Ventilatore d'emergenza come l'EM7 in uso: (S)CMV a volume e flusso costante (onda di flusso quadra, la pressione segue Vt/C + flusso×R, l'inspirazione si interrompe a Pressione alta); niente SIMV, PSIMV+, APRV, DuoPAP, CPAP. Trigger a livelli 1-2-3 e P-Rampa Lenta/Intermedia/Veloce.
- Valori di default del reparto mantenuti (monitor posto letto). Tempo di carica del defibrillatore volutamente breve (2,8 s) per non allungare la simulazione.
- Differenze ancora aperte: Terapia O2 dell'EM7 (2-15 l/min) contro l'alto flusso fino a 60 l/min; default T1 (I:E 1:4, HiFlowO2 15 l/min) e EM7 (Ossigeno 60%).

## Revisione 2.18-dev

La [verifica comparativa](REVIEW-2.18.md#riscontro-sui-ventilatori) riporta i riferimenti ufficiali per Plimit, APRV e DuoPAP e distingue i modi disponibili nei manuali dai profili di servizio simulati.
