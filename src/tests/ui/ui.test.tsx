// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

afterEach(cleanup);
import { App } from '../../App';
import { TEXT, formatCause } from '../../i18n/en';
import { catalogue } from '../../parts/catalogue';
import { starters } from '../../parts/places';
import { workshopStarters } from '../../parts/workshop';
import { computeFitCheck, computeSlipperyGrip, rankGroupGuesses } from '../../ui/reality-checks';
import { runSimulation } from '../../ui/sim-runner';
import { decodeSceneHash, encodeSceneHash, loadSavedCreations, saveCreation } from '../../ui/storage';

describe('3D App UI', () => {
  it('renders kitchen starter by default and switches starters and tabs', () => {
    render(<App />);
    expect(document.querySelector('.brand-wordmark')?.textContent).toBe(TEXT.app.title);
    expect(screen.getByRole('button', { name: TEXT.place.environments.kitchen }).className).toContain('on');

    fireEvent.click(screen.getByRole('button', { name: TEXT.place.environments.hospital }));
    expect(screen.getByRole('button', { name: TEXT.place.environments.hospital }).className).toContain('on');

    fireEvent.click(screen.getByRole('button', { name: TEXT.nav.predict }));
    expect(screen.getByText(TEXT.labels.predictTitle)).toBeTruthy();
    expect(screen.getByText(TEXT.labels.pinNotPlaced)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: TEXT.nav.checks }));
    expect(screen.getByText(TEXT.realityChecks.slippery.title)).toBeTruthy();
    expect(screen.getByText(TEXT.realityChecks.fit.title)).toBeTruthy();
    expect(screen.getByText(TEXT.realityChecks.tip.title)).toBeTruthy();
  });

  it('computes slippery median, fit check, and group ranking', () => {
    const slip = computeSlipperyGrip(20, [65, 67, 70]);
    expect(slip?.medianGrip).toBe(0.299);

    const fit = computeFitCheck(0.64, 60);
    expect(fit?.fits).toBe(false);
    expect(fit?.marginCm).toBeCloseTo(-4);

    const ranked = rankGroupGuesses(
      [{ playerIndex: 0, x: 1, y: 2 }, { playerIndex: 1, x: 3.6, y: 2 }],
      { x: 3.7, y: 2 },
    );
    expect(ranked.find((r) => r.playerIndex === 1)?.isClosest).toBe(true);
    expect(ranked.find((r) => r.playerIndex === 0)?.isClosest).toBe(false);
  });

  it('runs real Rapier3D simulation via sim-runner on kitchen starter', async () => {
    const out = await runSimulation(starters.kitchen, catalogue);
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(out.result.cause?.code).toBe('SLID_TOO_FAR');
      expect(out.ghost?.belief).toBe('brakes-always-work');
      expect(out.frames.length).toBeGreaterThan(10);
    }
  });

  it('shows W1 Wiring tab for workshop starters, hides faults until Switch on, and supports Undo', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: TEXT.nav.wiring }));
    fireEvent.change(screen.getByRole('combobox', { name: TEXT.wiring.exercise }), { target: { value: 'findTheFault' } });
    // Faults must stay hidden while wiring in findTheFault until Switch on & check
    expect(screen.queryByText(/left motor wires are swapped/i)).toBeNull();

    // Switch between Mode A (3D) and Mode B (Circuit Schematic)
    fireEvent.click(screen.getByRole('button', { name: 'Circuit Schematic' }));
    expect(screen.getByRole('img', { name: 'Circuit schematic diagram' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Physical 3D Wiring' }));

    fireEvent.click(screen.getByRole('button', { name: TEXT.labels.wiringSwitchOnBtn }));
    expect(screen.getByText(/left motor wires are swapped/i)).toBeTruthy();

    // Enable guided help, auto-wire, then test Undo
    fireEvent.click(screen.getByLabelText(TEXT.labels.wiringGuidedToggle));
    fireEvent.click(screen.getByRole('button', { name: TEXT.labels.wiringWireAll }));
    expect(screen.queryByText(/left motor wires are swapped/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: TEXT.nav.build }));
    expect(screen.getByRole('button', { name: /Undo \(2\)/ })).toBeTruthy();

    const wOut = await runSimulation(workshopStarters.findTheFault, catalogue);
    expect(wOut.ok).toBe(true);
    if (wOut.ok) {
      expect(wOut.result.passed).toBe(false);
      expect(wOut.result.cause?.code).toBe('MOTOR_BACKWARDS');
      expect(wOut.result.cause?.fix).toBe('wiring');
    }

    const bothMsg = formatCause({ code: 'MOTOR_BACKWARDS', params: { motor: 'both' }, fix: 'wiring' });
    expect(bothMsg.toLowerCase()).not.toContain('both motor is');
  });

  it('supports Phase 2 Build tab (add obstacle + undo/redo), Confirm pin, and #scene= URL sharing', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: TEXT.boxes.box }));
    const stage = document.querySelector('.place-stage');
    expect(stage?.querySelector('button[aria-label="Undo (1)"]')).toBeTruthy();
    expect(stage?.querySelector('button[aria-label="Fit"]')).toBeTruthy();
    expect(stage?.querySelector('button[aria-label="Full screen"]')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Undo \(1\)/ }));
    expect(screen.getByRole('button', { name: /Redo \(1\)/ })).toBeTruthy();

    // Confirm pin creates a pin even without editing X/Y
    fireEvent.click(screen.getByRole('button', { name: TEXT.nav.predict }));
    fireEvent.click(screen.getByRole('button', { name: TEXT.labels.pinConfirm }));
    expect(screen.getByText(/Pin:/)).toBeTruthy();

    const hash = encodeSceneHash(starters.kitchen, 'run');
    const decoded = decodeSceneHash(hash, catalogue);
    expect(decoded.ok).toBe(true);
    expect(decoded.scene?.place.pack).toBe('kitchen');

    saveCreation('default', 'Test Kitchen', starters.kitchen);
    expect(loadSavedCreations('default', catalogue).length).toBeGreaterThan(0);
  });

  it('supports theme toggle, W2 ProgramPanel + Install on chip, and W3 workshop part assembly', () => {
    render(<App />);
    const shell = document.querySelector('.app-shell');
    expect(shell?.getAttribute('data-theme')).toBe('light');
    fireEvent.click(screen.getByRole('button', { name: 'Toggle color theme' }));
    expect(shell?.getAttribute('data-theme')).toBe('dark');

    // W2: Rules tab shows ProgramPanel and Install on chip
    fireEvent.click(screen.getByRole('button', { name: TEXT.nav.rules }));
    fireEvent.click(screen.getByRole('button', { name: TEXT.brain.views.python }));
    expect(screen.getByText(TEXT.labels.programTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: TEXT.labels.installButton }));
    expect(screen.getByText(TEXT.labels.installOk)).toBeTruthy();

    // W3: Workshop Build tab allows swapping chassis via assembleScene
    fireEvent.click(screen.getByRole('button', { name: TEXT.nav.wiring }));
    fireEvent.change(screen.getByRole('combobox', { name: TEXT.wiring.exercise }), { target: { value: 'empty' } });
    fireEvent.click(screen.getByRole('button', { name: TEXT.nav.build }));
    fireEvent.click(screen.getByRole('button', { name: /Medium \(26×20 cm\)/ }));
    expect(screen.getByRole('button', { name: /Undo \(2\)/ })).toBeTruthy();
  });
});
