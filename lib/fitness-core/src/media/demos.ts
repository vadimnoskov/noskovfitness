/**
 * Olga's demo clips (Drive folder "demo videos", 92 files, shot 2025-2026).
 *
 * Each clip is shrunk to a small MP4 plus a still (scripts/src/demo-clips.ts) and served from
 * MEDIA_BASE_URL as demos/<slug>.mp4 and demos/<slug>.jpg.
 *
 * key: the catalog movement it demonstrates (keyOf), or null for a second take of the same movement
 * or a movement the catalog doesn't have yet. Null clips stay in the library but never show on a workout.
 * These are the built-in clips. Since decision 0028 the coach console keeps the live list in the database (demo_clips),
 * seeded from this one: new clips, replaced takes and changed movement links live there, not here.
 */
import { keyOf, type MovementRef } from '../movements/resolver';
import { FAMILY_BY_ID, type Implement } from '../movements/catalog';

export interface DemoClip {
  slug: string; title: string; drive?: string; key: string | null;
  /** More movements it shows (decision 0076). */
  also?: string[] | null;
  /** Where it is stored under MEDIA_BASE_URL, without .mp4/.jpg; default demos/<slug>. A replaced take gets a new name. */
  file?: string;
}
export const demoFile = (c: DemoClip) => c.file ?? `demos/${c.slug}`;
/** Every movement a clip shows. */
export const clipKeys = (c: Pick<DemoClip, 'key' | 'also'>): string[] => [...(c.key ? [c.key] : []), ...(c.also ?? [])];
export type DemoIndex = Map<string, DemoClip>;
/** Clips by the movement they show (clips with no movement are left out). */
export const demoIndex = (clips: DemoClip[]): DemoIndex => new Map(clips.flatMap((c) => clipKeys(c).map((k) => [k, c] as const)));

export const DEMO_CLIPS: DemoClip[] = [
  { slug: "air-squat", title: "Air Squat", drive: "1Z7ukpqwoAnIsEdTHZfAXPhe-i4Rbh1Br", key: "air-squat" },
  { slug: "alt-v-ups", title: "Alt V-Ups", drive: "1fszOrLoltI7ld_rclP93ysdvW5-yddGk", key: null },
  { slug: "alternative-v-ups", title: "Alternative V-Ups", drive: "1Plx7uz-9skkYimJJ4Lx17SLFv9XVZBMC", key: null },
  { slug: "bird-dog", title: "bird-dog", drive: "1TZELvWaYaaJM6Lkaa3NUZBPQHUA9DGzz", key: null },
  { slug: "bodyweight-single-leg-deadlift", title: "Bodyweight Single Leg Deadlift", drive: "1B_d_oEMLdn5ngFr2e5kNsVr7AIOxtGHY", key: "deadlift|variant=single-leg" },
  { slug: "box-jump", title: "Box Jump", drive: "10ZrMfaUy0wq2xWTuh69TDSffHzvorlrv", key: "box-jump" },
  { slug: "broad-jump", title: "Broad Jump", drive: "1KBjo65fz9-B0vjWlgIKa_1e-bfzXtHwy", key: "broad-jump" },
  { slug: "bulgarian-split-squat", title: "Bulgarian Split Squat", drive: "1TY2fuaMH674VdMhpcW0b7aMLA8sp2vlU", key: "split-squat|variant=bulgarian" },
  { slug: "burpee", title: "Burpee", drive: "1Jp5DhDp6sb34dlbEJMOHo-Lt17JBTAmy", key: "burpee" },
  { slug: "butt-kicks-hands-on-waist", title: "Butt Kicks, hands on waist", drive: "12vIOzXxr_ndSoDnXDBHdPGesgHcMIvhP", key: null },
  { slug: "butt-kicks", title: "Butt Kicks", drive: "1TPPlgMIpGaGaxT1dxXw__uhlCZ-3f3OX", key: null },
  { slug: "db-bent-over-rows", title: "DB Bent Over Rows", drive: "1QaT-t07a8SEAQ8puEYS_49-9xE_8GEOI", key: "bent-row|implement=dumbbell" },
  { slug: "db-bulgarian-split-squat", title: "DB Bulgarian Split Squat", drive: "1zr1UAD1eQNVoUo8q1DqLLWNX2JT54xdX", key: "split-squat|implement=dumbbell|variant=bulgarian" },
  { slug: "db-clean-and-push-jerk", title: "DB Clean & Push Jerk", drive: "1BW8F_ZefNmj25N_c_k50HTSZ7A539boY", key: "clean-and-jerk|implement=dumbbell|variant=push-jerk" },
  { slug: "db-deadlift", title: "DB Deadlift", drive: "1UA3AvR-iFap5dvkC3vqp3zoNmo-i13Fw", key: "deadlift|implement=dumbbell" },
  { slug: "db-floor-press", title: "DB Floor Press", drive: "1Ke-7qipE_N6I14a56H7E8q0wqR6QCZkg", key: "bench-press|implement=dumbbell|variant=floor" },
  { slug: "db-front-rack-forward-lunges", title: "DB Front Rack Forward Lunges", drive: "1BA2SMrBhoU0FdM7jnI4Kd2kfYuqxvZYA", key: "lunge|implement=dumbbell|position=front-rack" },
  { slug: "db-front-rack-reverse-lunge", title: "DB Front Rack Reverse Lunge", drive: "1Sz77_5fkN30qF-dTwX23rdNQgVT_Glg1", key: "lunge|implement=dumbbell|position=front-rack|variant=reverse" },
  { slug: "db-front-squat", title: "DB Front Squat", drive: "1bCDQr0bAYW9LMFVwxW8ZrrEegXBx2BZF", key: "front-squat|implement=dumbbell" },
  { slug: "db-goblet-squat", title: "DB Goblet Squat", drive: "1FJ6KvVglvcYEuxYB_9UVn6fHw_eXA9b9", key: "goblet-squat|implement=dumbbell" },
  { slug: "db-hang-clean-and-press", title: "DB Hang Clean & Press", drive: "1f5AMa3i5avLuKV31zAqrElyPFx6uOIdc", key: null },
  { slug: "db-hang-power-clean-and-push-jerk", title: "DB Hang Power Clean & Push Jerk", drive: "1aM32S5_yZ8nkBSZOMBZ7e5ZGa6qcCK9q", key: "clean-and-jerk|implement=dumbbell|start=hang|receive=power|variant=push-jerk" },
  { slug: "db-hang-power-clean", title: "DB Hang Power Clean", drive: "1FswomGypzlh0_Jxc3Uje-JwnZF_3051V", key: "clean|implement=dumbbell|start=hang|receive=power" },
  { slug: "db-hang-power-snatch", title: "DB Hang Power Snatch", drive: "1tXjY4Pc8p5JicB4sxMzzBSb4_Tfuds-k", key: "snatch|implement=dumbbell|start=hang|receive=power" },
  { slug: "db-hang-squat-clean-thruster", title: "DB Hang Squat Clean Thruster", drive: "1niP9RJCqzRmsdLWuNWUUR15MCTRar7MV", key: "cluster|implement=dumbbell|start=hang" },
  { slug: "db-hang-squat-clean", title: "DB Hang Squat Clean", drive: "1XY8ZlNdNaVnUcWtloyRGYWlcvQNdgpua", key: "clean|implement=dumbbell|start=hang|receive=squat" },
  { slug: "db-one-arm-single-leg-deadlift", title: "DB One Arm Single Leg Deadlift", drive: "13PnPeO4Dvkl0gtgpQX3-I67P-9l4l1DZ", key: "deadlift|implement=dumbbell|count=single|variant=single-leg" },
  { slug: "db-overhead-lunges", title: "db overhead lunges", drive: "1YRMNJhS7PXaHy8M2Ux1wT-11d8S7VEcx", key: "lunge|implement=dumbbell|position=overhead" },
  { slug: "db-overhead-walking", title: "DB Overhead Walking", drive: "1pyZkNXBXR-d-q_bfCoGjXFveDhK7B-XC", key: "carry|position=overhead" },
  { slug: "db-power-clean-and-press", title: "DB Power Clean & Press", drive: "1FuxijNR6bQeRrV2I3jqgK8NW8Qd4omnc", key: null },
  { slug: "db-power-clean", title: "DB Power Clean", drive: "1Qc9VAgiVVnjYxhvvRLwaznO0rAkw2kyD", key: "clean|implement=dumbbell|receive=power" },
  { slug: "db-push-jerk", title: "DB Push Jerk", drive: "1kyMmIQd3V1Vz8NgWTnJPJ6BOcvR3sSE5", key: "jerk|implement=dumbbell|variant=push" },
  { slug: "db-push-press", title: "DB Push Press", drive: "1aL-yKxEYv2JmYeKPlzq3obEeFTVe75B_", key: "push-press|implement=dumbbell" },
  { slug: "db-rdl", title: "DB RDL", drive: "1-0xkGpXivp2xNRZ1uZeqEXa_7mwDnpZc", key: "deadlift|implement=dumbbell|variant=romanian" },
  { slug: "db-renegade-rows", title: "DB Renegade Rows", drive: "15V_Z2ednxkZKFhTFA_UwMzwTUqmsRYZs", key: "bent-row|implement=dumbbell|variant=renegade" },
  { slug: "db-russian-twist", title: "DB Russian Twist", drive: "1gaLFaOIIXj4EmuxI83PQHRdC4Xk_Dz1p", key: "russian-twist|implement=dumbbell" },
  { slug: "db-shoulder-press", title: "DB Shoulder Press", drive: "1ZWjbBYZR5Q7Nfdsuj5d2zi73YF1lfpez", key: "press|implement=dumbbell" },
  { slug: "db-single-arm-bent-over-row", title: "DB Single Arm Bent Over Row", drive: "1VvDSpIoGOk0R8_NvaJusKoslwpbPgGWn", key: "bent-row|implement=dumbbell|count=single" },
  { slug: "db-sit-up", title: "DB Sit-up", drive: "1qSCYRXfg0AZ_gujSSC5peYUlIqaZ0ksb", key: "sit-up|implement=dumbbell" },
  { slug: "db-snatch", title: "DB Snatch", drive: "1lvyKr6INnYF-CORRIoTqI65E4tIvz3FW", key: "snatch|implement=dumbbell" },
  { slug: "db-squat-clean-thruster", title: "DB Squat Clean Thruster", drive: "1sTXvalFiLxU31jK9SjRy5UOCxKeieh2L", key: "cluster|implement=dumbbell" },
  { slug: "db-squat-clean", title: "DB Squat Clean", drive: "1NG1Nhw-lbFpa8nlHmr3WkJAIhW1JbSPY", key: "clean|implement=dumbbell|receive=squat" },
  { slug: "db-stationary-lunge", title: "DB Stationary Lunge", drive: "1Ewp6oB3yj6shLnSkxdnLuxNIzqy4qyy4", key: "lunge|implement=dumbbell|variant=stationary" },
  { slug: "db-sumo-deadlift-high-pull", title: "DB Sumo Deadlift High-Pull", drive: "1zbh7Z8wdk31MPD4FUvbHirK-qATXeFA7", key: "sdhp|implement=dumbbell" },
  { slug: "db-sumo-deadlift", title: "DB Sumo Deadlift", drive: "1-Ps-zNBV6-nD5uPLSNiZQ1RO_U7jAwLM", key: "deadlift|implement=dumbbell|variant=sumo" },
  { slug: "db-swing-chest-level", title: "DB Swing, Chest Level", drive: "1obWIx2Lj4lKhvH2zRBXXtSbC_acyhVAS", key: "kb-swing|implement=dumbbell|variant=russian" },
  { slug: "db-swing-overhead", title: "DB Swing, Overhead", drive: "1lKVwDEMwpMwq7oSJoU6FVvUZzVWV1p4v", key: "kb-swing|implement=dumbbell|variant=american" },
  { slug: "dead-bug", title: "Dead Bug", drive: "1lWFedje3B31bmqZ8IvGMBwes8YDA1WUY", key: null },
  { slug: "devil-press", title: "Devil-Press", drive: "1gZ7PzJj6H_C7WnxggNdSPxZ0sw56sDW4", key: "devil-press" },
  { slug: "dips", title: "Dips", drive: "1XanOiVYC93HZCTBvRlTRdKgrf83lsulV", key: "dip|implement=box" },
  { slug: "dus", title: "DUs", drive: "1fEO2kvx_SShuTE8hD9nzf4Lq0lI91kF0", key: "jump-rope|variant=double-under" },
  { slug: "farmer-walk-in-place", title: "Farmer Walk in place", drive: "1OZbVWNUeLgGax46mHZOFFKLv78juCotU", key: null },
  { slug: "farmer-walk", title: "Farmer Walk", drive: "1dOgIX9eLJtdxQgMqP36l7D8WBNc35M5A", key: "carry|position=farmers" },
  { slug: "flutter-kicks", title: "flutter kicks", drive: "1H8FHwxl06X2QydE9-8IpL9wVl8bmTjkK", key: null },
  { slug: "forward-lunge", title: "Forward Lunge", drive: "1Di1jQnoxsiVaV55RNILSgUWvVG9C57nR", key: "lunge" },
  { slug: "glute-bridges", title: "Glute Bridges", drive: "1ZcMWRp8N6HU9-4r2z5OcpA6E-sPUEmiy", key: null },
  { slug: "goblet-lunge", title: "Goblet Lunge", drive: "1tkrLeosZA8aJe5atODqEvs2d56-3ISel", key: "lunge|position=goblet" },
  { slug: "goblet-reverse-lunge", title: "Goblet Reverse Lunge", drive: "1IBX99K6uHEKxh_sWSJQaL9cnVNF1hXqS", key: "lunge|position=goblet|variant=reverse" },
  { slug: "goblet-step-up", title: "Goblet Step Up", drive: "1VqxN1uhcvoPgAO4cVThPPedwCnNvcOnY", key: "step-up|position=goblet" },
  { slug: "hand-release-push-up", title: "Hand Release Push-up", drive: "1cJhXZcamjyJSE4ZjkhHbltKI3TWDsXQs", key: "push-up|variant=hand-release" },
  { slug: "high-knees", title: "High Knees", drive: "1d5JH7Eezw2pZh9UpxLOglmCSp-HQpo9W", key: null },
  { slug: "hollow-hold", title: "Hollow Hold", drive: "17hp699WC2SA5rLTxRtLTLq2ZDo51sxrg", key: "hollow|variant=hollow" },
  { slug: "jumping-jacks", title: "Jumping Jacks", drive: "1bab-25T90NpYB50J4eDFbetM2bOZB8Fk", key: "jumping-jack" },
  { slug: "jumping-lunges", title: "Jumping Lunges", drive: "1-DQQFvL1yVkaAuBZJmxUmI2Jtd3g45Dl", key: "lunge|variant=jumping" },
  { slug: "jumping-squat", title: "jumping squat", drive: "1E-5Zai1xni5tB42RL4gRLs-ItfOVXwHj", key: null },
  { slug: "lateral-burpee", title: "Lateral Burpee", drive: "17UXBG32AQfbBcNemO4z6vob_60bDs6IC", key: "burpee|variant=lateral-over" },
  { slug: "lateral-hops", title: "Lateral Hops", drive: "1bo-UO1XNoPUox2sBSkcyszRSsJ0Vact_", key: null },
  { slug: "lying-leg-raises", title: "Lying Leg Raises", drive: "1BzA_NTWzlQYyVDr1fQb_Y1nk-CR7GKaW", key: "v-up|variant=leg-raise" },
  { slug: "man-maker", title: "Man Maker", drive: "1uYLaXUh11Ym7pL_s4vyC_7-IGfO0kwit", key: "man-maker" },
  { slug: "mountain-climbers", title: "Mountain Climbers", drive: "1zExUjy0INvoOWiXNpUSjcGuGKz5Jq5uq", key: "mountain-climber" },
  { slug: "muscle-snatch", title: "Muscle Snatch", drive: "1iPVs2-7Ns2KMJzpsUuvA1T8z8G614rh3", key: null },
  { slug: "no-jumping-jacks", title: "No Jumping Jacks", drive: "1X4EaLSY8ce4bc-xR2RLqp7i-WO1Oadgr", key: null },
  { slug: "plank-hold", title: "Plank Hold", drive: "1VikaYYosrWmOsy_UgH6BXJe8dCPH89hY", key: "plank" },
  { slug: "plank-pull-throughs", title: "plank pull-throughs", drive: "1EmeXjnAxHAskBZ0bkOGFsMbPWn_1FW73", key: null },
  { slug: "plank-shoulder-taps", title: "Plank Shoulder Taps", drive: "1JZ647Jvlcv-XYGZXSixaqVXMisxq8ELS", key: "plank|variant=shoulder-taps" },
  { slug: "plank-up-and-downs", title: "Plank Up and Downs", drive: "1kHAWC53Z1OxN1VRZln22gwPdSyUSaJW3", key: null },
  { slug: "plank-up-downs", title: "Plank Up Downs", drive: "1iCpOPsGw7KZsT_GE2AE9QM58tqmMdKDs", key: null },
  { slug: "push-up", title: "Push-up", drive: "1_5oe0aJAZMrL8ylr3vwTInH0em42lmgf", key: "push-up" },
  { slug: "reverse-lunge", title: "Reverse Lunge", drive: "112ZiKdbbAzOjqYphguD37wQaw7dilcL4", key: "lunge|variant=reverse" },
  { slug: "sit-up", title: "Sit-up", drive: "1d6s5u4hoJw_S0oZPYnZkX_dW6CMO7i4M", key: "sit-up" },
  { slug: "squat-jump", title: "Squat Jump", drive: "14VGa4N5xba1bCaIe_UMhHZGXvvK9j2Af", key: "air-squat|variant=jumping" },
  { slug: "squat-jumps", title: "Squat Jumps", drive: "1r2runKty1MSJRhudQBzMtMi6hPCKCVRs", key: null },
  { slug: "squat", title: "squat", drive: "1bE09jWCLIxnmqt-J9GiJk-HZXF145hWf", key: null },
  { slug: "star-plank-static", title: "Star Plank static", drive: "1hVssdnyeCTKZDUg9F6W62tlxzolPCmal", key: null },
  { slug: "star-plank", title: "star plank", drive: "1Fwp_raokx2hf-22nFW2aVkuaYFpdX2P4", key: null },
  { slug: "stationary-lunge", title: "Stationary Lunge", drive: "1XXAk3-o8L12igkGMPpkvZiix3EYJd9Fj", key: "lunge|variant=stationary" },
  { slug: "step-up", title: "Step-Up", drive: "1HQ7q8vo6AqqStyo2t8pznIu1SF-8zNY4", key: "step-up" },
  { slug: "thruster", title: "Thruster", drive: "19Zk6fE5iLYgFgRKzvN_vB5NeFpDawnag", key: "thruster" },
  { slug: "toe-taps", title: "Toe Taps", drive: "1A0dfUDvzpjDYIyuhXDNTKyot6nOIpw_n", key: "skill-drill|variant=toe-taps" },
  { slug: "tuck-jump", title: "Tuck Jump", drive: "10OgCLvRrc4zaCSIQYoRRz_SWgEZ0CBQI", key: null },
  { slug: "v-ups", title: "V-Ups", drive: "1ZDwoWAsyIug-jbRKe1ErM2rd6ljCThR8", key: "v-up" },
  { slug: "weighted-step-ups", title: "Weighted Step Ups", drive: "1Qw8cmRw6utjK22yu8QEO3zunQTUwUX2U", key: "step-up|implement=dumbbell" },
];

const BUILT_IN = demoIndex(DEMO_CLIPS);

/**
 * The clip that shows this movement, if Olga has one.
 * Order: exact; without count (single/double arm); then the usual version's clip for a dumbbell version
 * (Olga's "Thruster" for a DB thruster), and a dumbbell clip for a movement whose usual version is bodyweight. Barbell and
 * kettlebell movements never borrow a dumbbell clip (decisions 0076, 0077). The coach can link one by hand.
 * Position and variant are never dropped: a goblet lunge is not a front-rack lunge, an RDL is not a deadlift.
 */
export function demoFor(ref: MovementRef, index: DemoIndex = BUILT_IN): DemoClip | undefined {
  const near: (Implement | undefined)[] = ref.implement === 'dumbbell' ? [undefined] : !ref.implement && !['barbell', 'kettlebell'].includes(FAMILY_BY_ID[ref.family]?.implements[0] ?? '') ? ['dumbbell'] : [];
  const tries: MovementRef[] = [ref, { ...ref, count: undefined }];
  for (const implement of near) tries.push({ ...ref, implement }, { ...ref, implement, count: undefined });
  for (const t of tries) {
    const hit = index.get(keyOf(t));
    if (hit) return hit;
  }
  return undefined;
}
