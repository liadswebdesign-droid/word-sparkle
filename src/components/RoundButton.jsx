// The 64 px round icon button (STYLE.md 5.1): Cloud fill, Lilac ring, jelly lip. `label` is the accessible name.
import { Icon } from './Icon.jsx';

export function RoundButton({ icon, label, onClick, class: cls = '', children }) {
  return (
    <button type="button" class={`round-btn ${cls}`} aria-label={label} title={label} onClick={onClick}>
      {children || <Icon name={icon} />}
    </button>
  );
}
