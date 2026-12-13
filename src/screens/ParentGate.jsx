// The parent PIN gate. Two uses:
//  1. As the screen 'parent-gate' in the start flow: first launch, no PIN yet -> set it twice -> params.next
//     (default 'profiles').
//  2. As <PinFlow> in front of every screen with meta.needsParent (App.jsx), and inside Parent for "change PIN".
// Adult-facing copy. The PIN is never shown, never hinted, and wrong tries lock the pad for a while (lib/pin.js).
import { useEffect, useRef, useState } from 'preact/hooks';
import { useNav } from '../lib/nav.js';
import { PinPad } from '../components/PinPad.jsx';
import { RoundButton } from '../components/RoundButton.jsx';
import { checkGate, checkPin, hasPin, lockedFor, makeGate, setPin } from '../lib/pin.js';
import '../styles/parent.css';

export const meta = { id: 'parent-gate', safeForUpdate: false };

const fmtWait = (ms) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * @param {{start?: 'auto'|'set', onDone: () => void, onCancel?: () => void, heading?: string}} props
 *   start 'auto': enter the PIN (or set one if none exists); 'set': choose a new PIN (change PIN).
 */
export function PinFlow({ start = 'auto', onDone, onCancel, heading = 'Grown-ups only' }) {
  const [stage, setStage] = useState(start === 'set' || !hasPin() ? 'set' : 'enter');
  const [first, setFirst] = useState('');
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(lockedFor());
  const gate = useRef(null);

  useEffect(() => {
    if (!wait) return undefined;
    const id = setInterval(() => setWait(lockedFor()), 1000);
    return () => clearInterval(id);
  }, [wait > 0]);

  const to = (s, msg = '') => {
    setError(msg);
    setStage(s);
    setTick((x) => x + 1);
  };
  const failed = (msg) => {
    const w = lockedFor();
    setWait(w);
    setError(w ? '' : msg);
    setTick((x) => x + 1);
  };

  let pad;
  if (stage === 'set') {
    pad = <PinPad title="Choose a 4-digit parent PIN" error={error} resetKey={stage + tick} onSubmit={(p) => { setFirst(p); to('confirm'); }} />;
  } else if (stage === 'confirm') {
    pad = (
      <PinPad
        title="Type the same PIN again"
        error={error}
        busy={busy}
        resetKey={stage + tick}
        onSubmit={async (p) => {
          if (p !== first) return to('set', 'The two PINs did not match. Please choose again.');
          setBusy(true);
          await setPin(p);
          setBusy(false);
          onDone();
        }}
      />
    );
  } else if (wait > 0) {
    pad = (
      <div class="pin-card pin-locked">
        <p class="pin-title">Too many tries.</p>
        <p class="pin-sub">The pad opens again in {fmtWait(wait)}.</p>
      </div>
    );
  } else if (stage === 'gate') {
    if (!gate.current) gate.current = makeGate();
    pad = (
      <PinPad
        title={`What is ${gate.current.a} × ${gate.current.b}?`}
        error={error}
        explicit
        length={3}
        resetKey={stage + tick}
        onSubmit={(v) => {
          // The old PIN stays valid until a new one is confirmed.
          if (checkGate(gate.current, v)) {
            gate.current = null;
            to('set');
          } else {
            gate.current = makeGate(); // a new sum after every wrong answer
            failed('Not quite. Here is a new one.');
          }
        }}
      />
    );
  } else {
    pad = (
      <PinPad
        title="Enter the parent PIN"
        error={error}
        busy={busy}
        resetKey={stage + tick}
        onSubmit={async (p) => {
          setBusy(true);
          const ok = await checkPin(p);
          setBusy(false);
          if (ok) onDone();
          else failed('That is not the PIN.');
        }}
      />
    );
  }

  const firstTime = start === 'auto' && stage !== 'enter' && stage !== 'gate' && !hasPin();
  return (
    <main class="screen-fill gate-screen">
      {onCancel && <RoundButton class="corner-tl" icon="back" label="Back" onClick={onCancel} />}
      <section class="gate-text">
        <h1 class="ui-title">{heading}</h1>
        {firstTime ? (
          <p class="gate-sub">Hello, grown-up! Choose a PIN that only adults know. It guards the settings, new players and extra play time.</p>
        ) : stage === 'gate' ? (
          <p class="gate-sub">Answer the sum to choose a new PIN.</p>
        ) : stage === 'set' ? (
          <p class="gate-sub">Choose a new PIN that only adults know.</p>
        ) : (
          <p class="gate-sub">Settings and extra play time are behind this PIN.</p>
        )}
        {stage === 'enter' && !wait && (
          <button type="button" class="link-btn" onClick={() => to('gate')}>I forgot the PIN</button>
        )}
        {(stage === 'gate' || (stage === 'set' && start !== 'set' && hasPin())) && (
          <button type="button" class="link-btn" onClick={() => to('enter')}>Back to the PIN</button>
        )}
      </section>
      <div class="gate-pad">{pad}</div>
    </main>
  );
}

export default function ParentGate({ params }) {
  const nav = useNav();
  const next = params.next || 'profiles';
  return <PinFlow onDone={() => nav.reset(next, params.nextParams)} onCancel={nav.depth > 1 ? nav.back : undefined} />;
}
