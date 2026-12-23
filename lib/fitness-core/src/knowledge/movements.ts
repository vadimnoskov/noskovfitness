/**
 * Movement facts as shown in the Knowledge section (the facts themselves are part of each movement in the catalog), and
 * the points of performance and common faults for the 13 movements the CrossFit Level 1 Movement Guide covers,
 * summarized in our own words, with the page range.
 */
import { FAMILIES, type Modality, type PlannerFacts } from '../movements/catalog';

export interface MovementFacts extends Pick<PlannerFacts, 'mainStress' | 'alsoWorks' | 'role' | 'skill' | 'impact' | 'station' | 'easier' | 'harder' | 'note'> {
  /** Catalog family id. */
  key: string;
  name: string;
  modality: Modality;
  pattern: string;
}

export interface MovementGuide {
  key: string;
  /** The L1 name when it differs from the family (e.g. medicine-ball clean for the clean family). */
  title: string;
  pages: string;
  setup: string[];
  execution: string[];
  finish: string[];
  faults: { fault: string; fix: string }[];
}

/** Every movement with its facts, by type, pattern and name. */
export function movementFacts(): MovementFacts[] {
  const order = ['W', 'G', 'M'];
  return FAMILIES.flatMap((f) => {
    if (!f.facts) return [];
    const { mainStress, alsoWorks, role, skill, impact, station, easier, harder, note } = f.facts;
    return [{ key: f.id, name: f.name, modality: f.modality, pattern: f.pattern.replace(/-/g, ' '), mainStress, alsoWorks, role, skill, impact, station, easier, harder, ...(note ? { note } : {}) }];
  }).sort((a, b) => order.indexOf(a.modality) - order.indexOf(b.modality) || a.pattern.localeCompare(b.pattern) || a.name.localeCompare(b.name));
}

/** CrossFit L1 Movement Guide (pp. 170–255), summarized: points of performance and the main faults with their fix. */
export const MOVEMENT_GUIDE: MovementGuide[] = [
  { key: 'air-squat', title: 'Air squat', pages: '171–175',
    setup: ['Shoulder-width stance'], execution: ['Hips go back and down first', 'Lumbar curve held', 'Knees track over the toes'],
    finish: ['Hip crease below the knee', 'Heels down', 'Stand to full hip and knee extension'],
    faults: [{ fault: 'Lumbar curve lost at the bottom', fix: 'Chest up; raise the arms on the way down' }, { fault: 'Weight on the toes', fix: 'Lift the toes slightly, push the hips back and down' }, { fault: 'Not deep enough', fix: 'Cue “lower” and squat to a target below the knee' }, { fault: 'Knees cave in', fix: '“Push your knees out”, or a target outside the knee' }] },
  { key: 'front-squat', title: 'Front squat', pages: '176–177',
    setup: ['Shoulder-width stance', 'Hands just outside the shoulders, loose fingertip grip', 'Elbows high, upper arm parallel to the floor'], execution: ['As the air squat: hips back and down, lumbar curve held, knees over toes'],
    finish: ['Below parallel, heels down, full extension'],
    faults: [{ fault: 'Bar not on the torso', fix: 'Open the grip, bar on the fingertips; “elbows high”' }, { fault: 'Elbows drop in the squat', fix: 'Drive the elbows up through the whole squat' }] },
  { key: 'overhead-squat', title: 'Overhead squat', pages: '178–179',
    setup: ['Wide grip (wide enough for a pass-through)', 'Arms straight, shoulders pushing up into the bar', 'Armpits face forward'], execution: ['As the air squat'],
    finish: ['Below parallel, heels down, full extension', 'Bar stays over the middle of the foot'],
    faults: [{ fault: 'Bar drifts forward', fix: 'Push up into the bar and keep it over mid-foot; armpits forward' }] },
  { key: 'press', title: 'Shoulder press', pages: '180–183',
    setup: ['Hip-width stance', 'Hands just outside the shoulders, full grip', 'Bar on the torso, elbows slightly in front of it'], execution: ['Spine neutral, legs straight, heels down', 'Head moves back so the bar travels straight up'],
    finish: ['Arms locked out, shoulders pushing up', 'Bar over the middle of the foot'],
    faults: [{ fault: 'Over-arching the back', fix: 'Squeeze the glutes and brace the midline' }, { fault: 'Bar finishes forward', fix: 'Push the head through so the bar is over mid-foot' }, { fault: 'Bar arcs around the face', fix: 'Pull the head back and press in a straight line' }] },
  { key: 'push-press', title: 'Push press', pages: '184–187',
    setup: ['As the shoulder press'], execution: ['Dip: torso stays vertical, hips and knees bend', 'Drive: hips and legs extend fast, then the arms press', 'Heels down until hips and knees extend'],
    finish: ['Full hip, knee and arm extension', 'Bar over the middle of the foot'],
    faults: [{ fault: 'Leaning forward in the dip', fix: 'Dip straight down, weight on the heels' }, { fault: 'Pressing before the hips finish', fix: 'Hips first: drive, then press' }] },
  { key: 'jerk', title: 'Push jerk', pages: '188–193',
    setup: ['As the shoulder press'], execution: ['Dip and drive as in the push press', 'Press yourself under the bar, receive in a partial squat with arms locked'],
    finish: ['Stand up fully with the bar locked overhead before lowering it'],
    faults: [{ fault: 'Hips don\'t fully extend in the drive', fix: 'Finish the drive before going under' }, { fault: 'Soft overhead position on the catch', fix: 'Lock the arms and push up into the bar' }, { fault: 'Lowering before standing up', fix: 'Stand all the way, then lower' }] },
  { key: 'deadlift', title: 'Deadlift', pages: '194–200',
    setup: ['Hip- to shoulder-width stance, hands just outside the hips', 'Shoulders over or slightly in front of the bar', 'Arms straight, bar touching the shins, eyes on the horizon'], execution: ['Lumbar curve held', 'Hips and shoulders rise together until the bar passes the knee, then the hips open', 'Bar stays over the middle of the foot, heels down'],
    finish: ['Full hip and knee extension'],
    faults: [{ fault: 'Back rounds', fix: 'Chest up, set the lumbar curve before the pull' }, { fault: 'Hips rise first (stiff-legged)', fix: 'Push the floor away with the legs; hips and chest together' }, { fault: 'Bar drifts away from the legs', fix: 'Keep the bar in contact with the legs the whole way' }] },
  { key: 'sdhp', title: 'Sumo deadlift high pull', pages: '201–206',
    setup: ['Stance a little wider than the shoulders, knees over toes', 'Hands inside the legs, full grip, bar on the shins'], execution: ['Lumbar curve held; deadlift to extension', 'Hips extend fast, then the shoulders shrug, then the arms pull, elbows high'],
    finish: ['Bar just under the chin, elbows above the bar'],
    faults: [{ fault: 'Pulling early with the arms', fix: 'Hips and legs first; arms last' }, { fault: 'Wrong order on the way down', fix: 'Arms straighten before the hips bend' }] },
  { key: 'clean', title: 'Medicine-ball clean', pages: '207–217',
    setup: ['Shoulder-width stance, ball between the feet, palms on the ball', 'Shoulders over the ball, eyes on the horizon'], execution: ['Lumbar curve held; hips extend fast', 'Shrug, then pull under to the front rack'],
    finish: ['Receive in the bottom of the squat, then stand to full extension'],
    faults: [{ fault: 'No full hip extension', fix: 'Finish the jump before pulling under' }, { fault: 'Curling the ball', fix: 'Keep the arms long until the shrug' }, { fault: 'Receiving too high', fix: 'Pull under into a full squat' }] },
  { key: 'pull-up', title: 'Pull-up (kipping)', pages: '219–227',
    setup: ['Hands just outside the shoulders, hang with straight arms'], execution: ['Start the kip from the shoulders, not the legs', 'As the feet swing forward, push the bar down; chest up, eyes forward', 'Pull until the chin clears the bar; push away to start down'],
    finish: ['Return to full arm extension'],
    faults: [{ fault: 'Swing started by the legs', fix: 'Shoulders and hollow/arch drive the kip' }, { fault: 'Dropping straight down from the top', fix: 'Push away from the bar to follow the arc' }, { fault: 'Over-arching or over-swinging', fix: 'Keep the midline tight; smaller kip' }] },
  { key: 'thruster', title: 'Thruster', pages: '228–232',
    setup: ['Shoulder-width stance', 'Full grip, hands just outside the shoulders, bar in the front rack, elbows a little lower than in the front squat'], execution: ['Front squat below parallel, lumbar curve held, knees over toes, elbows off the knees', 'Hips and knees extend fast, then the arms press'],
    finish: ['Full hip, knee and arm extension, bar over mid-foot'],
    faults: [{ fault: 'Pressing before the hips extend', fix: 'Drive out of the squat first' }, { fault: 'Squatting before the bar is back in the rack', fix: 'Bring the bar to the shoulders, then descend' }] },
  { key: 'muscle-up', title: 'Muscle-up', pages: '233–243',
    setup: ['Rings about shoulder width, false grip, hang with straight arms'], execution: ['Pull the rings to the sternum while leaning back', 'Move the chest over the rings, hands and elbows close to the body'],
    finish: ['Press to full support above the rings'],
    faults: [{ fault: 'Losing the false grip', fix: 'Reset the grip; build false-grip hangs' }, { fault: 'Body too upright in the pull', fix: 'Lean back so the rings reach the sternum' }, { fault: 'Elbows flare', fix: 'Keep the rings close to the body through the transition' }] },
  { key: 'snatch', title: 'Snatch', pages: '244–255',
    setup: ['Hip-width stance, hook grip', 'Grip wide enough that the bar sits in the hip crease standing', 'Shoulders slightly in front of the bar, eyes on the horizon'], execution: ['Lumbar curve held; hips and shoulders rise together', 'Heels down until hips and knees extend; hips extend fast', 'Shrug, then pull under; receive at the bottom of an overhead squat'],
    finish: ['Stand to full extension with the bar overhead'],
    faults: [{ fault: 'No full hip extension', fix: 'Finish the jump before the pull under' }, { fault: 'Bar swings out around the body', fix: 'Elbows high and outside; bar close' }, { fault: 'Hips or shoulders rise first', fix: 'Hips and shoulders rise at the same rate off the floor' }] },
];
