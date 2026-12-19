// Her avatar as a runner: the usual pictures (AvatarImg), split at the hips (its `part`), so that both legs can swing.
//   legs    two copies of her legs' picture, each cut to one leg, turned about its hip (view.js moves them)
//   hips    the piece between the legs' tops and her clothes: trousers and tights have their seat in the legs' picture,
//           and it stays with the body, so nothing opens between a shirt and its pants when a leg swings
//   body    all the rest of her, over the legs: a canvas that can look left, at us and right (turn.js)
import { AvatarImg } from '../components/AvatarImg.jsx';
import { AVATAR_CANVAS, LEGS } from '../avatar/recipe.js';
import { TurnBody } from './TurnBody.jsx';

export const HER_H = 212; // her picture's height in world px
const { width: W, height: H } = AVATAR_CANVAS;
const SOLE = 736; // canvas px: where her soles are
const HIP = { x: 42, y: 528 }; // canvas px: a hip joint, x from the gap between the legs
const LEG_TOP = 506; // a leg's picture starts here, a little above the joint, behind the hips
const HIPS_END = 548; // the hips' picture ends here
const HANDS_END = 542;
export const PETS_H = 78;

const share = (px, of) => `${((100 * px) / of).toFixed(2)}%`;
const joint = (side) => `${share(LEGS.mid + side * HIP.x, W)} ${share(HIP.y, H)}`;
/** One leg: from its hip down, one side of the gap. Above HANDS_END no wider than the legs: the base picture's hands hang beside them. */
function cutLeg(side) {
  const hip = side < 0 ? LEGS.left : LEGS.right;
  const out = side < 0 ? -40 : W + 40;
  return `polygon(${[[LEGS.mid, LEG_TOP], [hip, LEG_TOP], [hip, HANDS_END], [out, HANDS_END], [out, H + 40], [LEGS.mid, H + 40]].map(([x, y]) => `${share(x, W)} ${share(y, H)}`).join(', ')})`;
}

const Leg = ({ recipe, side, set }) => (
  <div ref={set} class="adv-leg" style={{ transformOrigin: joint(side) }}>
    <div class="adv-leg-cut" style={{ clipPath: cutLeg(side) }}><AvatarImg recipe={recipe} part="legs" size={HER_H} thumb title="" /></div>
  </div>
);

/** set: (name) => (element) => void, for view.js. mount: what she rides in the sky. */
export const Puppet = ({ recipe, expr, set, mount, cloudlet }) => (
  <div ref={set('her')} class="adv-her">
    <span ref={set('shadow')} class="adv-shadow" />
    {mount && <div ref={set('mount')} class="adv-mount">{mount}</div>}
    <div ref={set('squash')} class="adv-squash">
      <div class="adv-figure" style={{ width: `${Math.round((HER_H * W) / H)}px`, height: `${HER_H}px`, bottom: `${-(HER_H * (H - SOLE)) / H}px` }} aria-hidden="true">
        <Leg recipe={recipe} side={1} set={set('legR')} />
        <Leg recipe={recipe} side={-1} set={set('legL')} />
        <div ref={set('body')} class="adv-body" style={{ transformOrigin: `${share(LEGS.mid, W)} ${share(HIP.y, H)}` }}>
          <div class="adv-hips" style={{ clipPath: `inset(${share(380, H)} ${share(W - LEGS.right, W)} ${share(H - HIPS_END, H)} ${share(LEGS.left, W)})` }}><AvatarImg recipe={recipe} part="legs" size={HER_H} thumb title="" /></div>
          <TurnBody recipe={recipe} expr={expr} size={HER_H} api={set('turn')} />
        </div>
      </div>
    </div>
    <img ref={set('cloudlet')} class="adv-cloudlet" src={cloudlet} alt="" draggable={false} />
  </div>
);
