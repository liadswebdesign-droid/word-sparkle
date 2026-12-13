// On-screen number pad for grown-ups: 80 px keys (an adult thumb, STYLE tap floor 56), dots instead of digits so a
// child looking over a shoulder sees nothing. With `explicit` the typed number is shown and needs the OK key (the
// "I forgot" sum). Digits and Backspace also work from a laptop keyboard.
import { useEffect, useState } from 'preact/hooks';
import { Icon } from './Icon.jsx';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'ok', '0', 'erase'];

/**
 * @param {{title: string, error?: string, onSubmit: (value: string) => void, length?: number, explicit?: boolean,
 *          resetKey?: any, busy?: boolean}} props  resetKey: change it to clear the typed digits
 */
export function PinPad({ title, error = '', onSubmit, length = 4, explicit = false, resetKey, busy = false }) {
  const [v, setV] = useState('');
  useEffect(() => setV(''), [resetKey]);

  const submit = (val) => {
    setV('');
    onSubmit(val);
  };
  // PIN mode submits by itself once the last digit shows.
  useEffect(() => {
    if (explicit || v.length !== length) return undefined;
    const id = setTimeout(() => submit(v), 160);
    return () => clearTimeout(id);
  }, [v]);

  const press = (k) => {
    if (busy) return;
    if (k === 'erase') setV((x) => x.slice(0, -1));
    else if (k === 'ok') explicit && v && submit(v);
    else setV((x) => (x.length < length ? x + k : x));
  };
  useEffect(() => {
    const onKey = (e) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('erase');
      else if (e.key === 'Enter') press('ok');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div class="pin-card">
      <p class="pin-title">{title}</p>
      <div class="pin-dots" aria-label={`${v.length} of ${length} digits`}>
        {explicit ? (
          <span class="pin-num">{v || ' '}</span>
        ) : (
          Array.from({ length }, (_, i) => <span class={`pin-dot ${i < v.length ? 'on' : ''}`} key={i} />)
        )}
      </div>
      <p class="pin-error" role="alert">{error || ' '}</p>
      <div class="pin-keys">
        {KEYS.map((k) => {
          if (k === 'ok' && !explicit) return <span key={k} />;
          if (k === 'ok') return (
            <button type="button" key={k} class="pin-key pin-key-ok" aria-label="OK" disabled={!v || busy} onClick={() => press(k)}>
              <Icon name="check" />
            </button>
          );
          if (k === 'erase') return (
            <button type="button" key={k} class="pin-key pin-key-soft" aria-label="Delete last digit" onClick={() => press(k)}>
              <Icon name="erase" />
            </button>
          );
          return <button type="button" key={k} class="pin-key" onClick={() => press(k)}>{k}</button>;
        })}
      </div>
    </div>
  );
}
