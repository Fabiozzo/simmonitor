# SIMTACT Medical — UX and design system

## Product principle
The instructor console is a control room, not another medical device and not a long settings page. It should minimize time looking at the screen while the instructor observes the team. Participant monitors/ventilators retain real-device-inspired controls, appearance, behavior and clinical waveform fidelity.

## Progressive Disclosure

A standard simulation must be operable by an instructor without advanced knowledge of pathophysiology, haemodynamics or pharmacokinetics. Show simple, intuitive controls for common actions first and offer physiologically coherent presets. Once the instructor enables a physiological mode, the engine manages interactions between systems automatically. Keep manual vital controls directly accessible, including on smartphones.

Keep advanced variables hidden by default and make specialist settings available in expandable sections. Reserve coefficients, equations and validation tools for the future Physiology Lab. Apply these rules incrementally to new features while physiology development continues.

## UX-first development

Design the normal instructor workflow and validate responsive mockups before implementation. An instructor unfamiliar with SIMTACT must be able to start a case, change a vital, request an EGA, pause and reconnect, and finish and export the debrief using the visible controls. Record where facilitators had to intervene, critical mistakes and the corresponding retests. Demonstrated usability on desktop, tablet and smartphone is a blocking 3.0 gate. [2.29 design and mockups](UX-2.29.md)

## Live workspace
Desktop (approximately 1050 px and above): scenario, phase and device connectivity on the left; passive monitor preview and patient engine in the middle; rapid interventions and recent events on the right. Technical settings are collapsed by default. Manual control remains one obvious action away. Hide the duplicate header vitals on desktop Live when preview is present; retain them on other tabs. Keep session code and connection status accessible. MAP is included in preview.

Mobile: same functionality, different hierarchy. Compact sticky vital summary and connection status; monitor preview, rapid interventions, current scenario, physiology, manual override, events and technical settings. Provide direct section shortcuts. Target comfortable one-handed usage with 44 px touch targets where practical, no horizontal scrolling, safe-area support and clear feedback. On short landscape screens avoid a header that consumes the entire viewport. Tablet adapts fluidly. Never assume desktop is the only instructor interface.

## Monitor preview
The selector in Live lets instructors follow an individual monitor. The LIVE badge and sample age apply to numeric readings, NIBP, ART and alarm state received from that browser. The canvas uses the existing waveform functions and is explicitly labelled as reconstructed. The view can be expanded without opening a new device connection.

When a selected monitor loses freshness or disconnects, the panel switches to the clearly labelled local target projection and removes the remote details. The device becomes available again on reconnect. Each monitor keeps its own NIBP result, measurement progress, alarms and configuration.

## Style
Dark navy canvas (approximately #0e1823); panel #172635; elevated controls #233747; border #324757; text #eef4f8; muted #a7b9c9; turquoise accent #4bd5bd. Use semantic danger/warning colors sparingly. Preserve device-specific colors for signals, not as decoration in the instructor interface. Use system/UI sans for controls and monospaced tabular numerals for physiological data. Consistent spacing, compact sections, rounded panels, strong visual hierarchy. Avoid low-contrast tiny labels and excessive borders. Visible focus states and accessible labels.

## Modes and information
Manual and linked physiology are explicit modes; never silently activate automation. Scenario phases and existing scripted workflows retain priority. Clearly distinguish baseline/driver inputs, effective physiology, predicted equilibrium and measured/observed values. On override or auto-unlink explain why. Avoid a wall of numeric inputs: common controls first, advanced controls collapsible. Clearly label relative volume changes as percentage points. Use a single source of truth for session state.

In 2.19-dev the baroreflex toggle reports its shared active state. The adjacent manual button releases physiological control and opens the vital controls. Reserve and relative volume actions stay visible. Additional parameters and static transition time sit under a collapsible control. The engine shows intrinsic → effective HR and effective SVR beside patient CO, MAP and the reference MAP. The preview retains an explicit target label.

In 2.20.1-dev the global reflex reserve remains visible in Live. A collapsible group offers separate chronotropic, inotropic and vasoconstrictor reserves. The group explains how the global setting scales individual settings. Active or paused v1 trajectories keep a single editable reserve and identify the original behavior. A fresh activation uses all three controls.

In 2.21-dev the mobile CPR shortcut opens the instructor's resuscitation panel. The panel groups explicit phase controls, ECG changes and ventilation while displaying relative myocardial activity and simulated perfusion by source. Compression quality and rate use a collapsible group. The panel shows a paused state when the clock owner disconnects. The instructor can resume explicitly or take manual control. The expanded monitor preview keeps measured ART and NIBP alongside the reconstructed traces, with simulated perfusion context labelled separately.

In 2.21.1-dev three quick compression quality presets sit beside the main CPR controls. Independent compression mechanics, alveolar ventilation, pseudo-PEA and post-ROSC contractility are in the expandable settings. Pressure estimates, simulated flow and timing have a separate expandable group. The ventilation toggle supplies a quick 0% or 100% setting, and the simulated capnography state distinguishes apnea, lack of signal and a measured value.

In 2.22-dev the Therapies shortcut opens the instructor panel on mobile. Drug, route, amount and explicit units stay grouped, with no preset dose. Keep running infusions and residual effects in view. Put the chronological register and settings in expandable groups. Show paused simulation time before settings that control existing infusions. Use the existing manual controls for legacy outcomes.

In 2.22.1-dev the first compatible therapy activates physiology from the current vital state. The instructor can stay in the Therapies panel. If the current state cannot be fitted, show the reason where the action was taken and leave the manual controls accessible.

In 2.23-dev a single Integrated physiology action starts the model for a compatible adult patient. The first compatible therapy can start the same mode. Ventilator settings stay on the participant device. The instructor sees the current respiratory source and can select spontaneous breathing or apnea from Ventilation. Gas, alveolar ventilation and pleural estimates sit in a closed group. The simplified CPR breaths control is available when the ventilator is out of use. Manual controls remain available during the simulation. [Sprint 2.23](SPRINT-2.23.md)

In 2.24-dev Diagnostics offers a single action to collect an arterial sample. Pending samples show when results will be ready on the simulated clock. A short chronological history and an explicit publish action remain accessible on mobile. Template, units, manual supplements and metabolic settings use closed sections. The participant reads the released report in the existing diagnostics overlay. [Sprint 2.24](SPRINT-2.24.md)

In 2.24.1-dev Therapies keeps the same drug form and places quick oxygen and manual ventilation next to the respiratory summary. The instructor can prepare oxygen before induction and see awareness, analgesia, muscle function, airway patency and ventilation source independently. Pain, respiratory reserve and airway obstruction sit in a closed group alongside the existing specialist therapy settings. The participant sees the device readings and the instructor can switch to manual vital control from the existing shortcuts. [Sprint 2.24.1](SPRINT-2.24.1.md)

In 2.25-dev Diseases offers profile, severity and evolution in a free adult session. Quick actions address an active cause, such as bleeding control or relief of obstruction. Prior duration, compensatory reserve and specialist settings sit in closed details. Manual remains available from Live. The Diagnostics templates retain the same result layout and show a sample-time note when modeled flow is low or absent. [Sprint 2.25](SPRINT-2.25.md)

In 2.26-dev Live distinguishes authored phase control, active physiology, pause and manual control. Keep the monitor preview and the current phase close to the visible vitals. The scenario editor groups mode, pathology, severity and evolution before the closed patient settings. Preserve direct access to respiratory support, therapies, resuscitation, diagnostics and relevant causal actions. Repeat presents the current phase again. Restart creates a new run from the authored initial patient. The Diagnostics view distinguishes case findings and blood gas samples drawn during the exercise. [Instructor workflows](INSTRUCTOR-WORKFLOWS.md)

In 2.27-dev Live shows recent confirmed events and a compact CRM action alongside the existing workspace. Debriefing gives instructors a shared cursor for the event timeline, sampled trends and nearby context, with the original time of each sample visible. The interface distinguishes canonical physiology, temporary overrides and values displayed on connected monitors. Source labels separate accepted interventions, simulated changes, device observations and instructor notes. Diagnostics, resuscitation counters, conclusions and report exports belong to the Debriefing tab. [Debriefing guide](DEBRIEFING.md)

In 2.28-dev the instructor header distinguishes manual state, active physiology, confirmed pause and an unverified state during a connection interruption. Keep resume close to the pause indication. DEV separates the session code for participant devices from the private instructor invitation, which is available in an expandable section. Older debriefing trends display their effective resolution and visibly mark gaps and retention loss. [Instructor pilot](PILOT-INSTRUCTORS.md) · [Retention rules](EVENT-ENGINE.md)

## Planned information architecture
Live / Scenario Studio / Device Manager / Library / Debrief. Current tabs remain Live, Scenarios, Monitor, Ventilation and Exams where available; do not remove working functionality to achieve the target information architecture.

## Acceptance checks
- Run a representative standard simulation with advanced sections closed. Verify that presets and common actions suffice, that coupled physiology responds without specialist configuration, and that manual vital controls remain accessible.
- Test widths 360, 390, 768, 1024, 1440 px, plus short landscape; no horizontal overflow.
- Check scenario active/free, disconnected/reconnected and multiple device states.
- Test preview expand/close, focus return, canvas rendering after resize and hidden tabs.
- Check language expansion in IT/DE/FR/EN, especially on mobile.
- Confirm manual overrides, rhythm changes, interventions, device settings, alarm and sensor actions remain accessible.
- For usability review, capture actual desktop/mobile screenshots. Do not pass off mockups as tested UI.
