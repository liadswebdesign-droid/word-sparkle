// DEV PAGE: the adventure's runner (src/adventure/Puppet.jsx) in very different clothes, each in the widest poses of
// view.js: a stride both ways, a leap, sitting on the small cloud. Look here when clothes or the avatar's legs change.
import { render } from 'preact';
import { Puppet } from '../src/adventure/Puppet.jsx';
import { pieceUrl } from '../src/adventure/art.js';
import '../src/styles/tokens.css';
import '../src/styles/app.css';
import '../src/styles/adventure.css';

const LOOKS = [
  { skin: 'cocoa', hair: 'braids', hairColor: 'licorice', outfit: 'witch', hat: 'witch' },
  { skin: 'almond', hair: 'bob', hairColor: 'lilac', outfit: 'ballet' },
  { skin: 'pearl', hair: 'buns', hairColor: 'bubblegum', outfit: 'pyjamas' },
  { skin: 'golden', hair: 'ponytail', hairColor: 'ginger', outfit: 'popstar' },
  { skin: 'caramel', hair: 'braids', hairColor: 'ginger', top: 'stripes', pants: 'flares', shoes: 'sneakers' },
  { skin: 'espresso', hair: 'ponytail', hairColor: 'butter', top: 'rainbow', pants: 'joggers', vest: 'knit' },
  { skin: 'pearl', hair: 'wavy', hairColor: 'licorice', top: 'tee', pants: 'jeans', shoes: 'sneakers' },
  { skin: 'caramel', hair: 'wavy', hairColor: 'licorice', outfit: 'unicorn', pants: 'leggings' },
  ...JSON.parse(new URLSearchParams(location.search).get('more') ?? '[]'),
];
// left leg, right leg, lean, lift left, lift right
const POSES = [[0, 0, 0, 0, 0], [-40, 40, 9, 0, 0], [40, -40, 9, 0, 0], [30, -36, 9, 8, 18], [-38, -22, -6, 0, 0]];

const Posed = ({ look, pose: [l, r, lean, ll, lr], lifted }) => {
  const at = { body: `rotate(${lean}deg)`, legL: `rotate(${l}deg) translateY(${-ll}px)`, legR: `rotate(${r}deg) translateY(${-lr}px)` };
  const set = (name) => (el) => { if (el && at[name]) el.style.transform = at[name]; if (el && name === 'cloudlet') el.style.opacity = lifted ? 1 : 0; };
  return <div style={{ position: 'relative', width: '180px', height: '250px' }}><div style={{ position: 'absolute', left: '90px', top: '236px' }}><Puppet recipe={{ v: 2, ...look }} expr="happy" set={set} cloudlet={pieceUrl('cloudlet')} /></div></div>;
};
render(
  <div style={{ display: 'grid', gridTemplateColumns: `repeat(${POSES.length * 2}, 180px)`, background: '#DDF3E4', height: '100vh', overflow: 'auto', alignContent: 'start' }}>
    {LOOKS.flatMap((look, i) => POSES.map((pose, k) => <Posed key={`${i}:${k}`} look={look} pose={pose} lifted={k === 4} />))}
  </div>,
  document.getElementById('root'),
);
