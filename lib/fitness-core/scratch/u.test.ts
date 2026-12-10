import { it } from 'vitest';
import { parsePublishedRow, workoutText } from '../src/index';
it('x', () => {
  const p = parsePublishedRow({ title: '', url: '', cleanID: '00180428', wodRaw: '5 rounds for time of:\n250-m row, sub 0:52♀/0:45♂\n50 double-unders, unbroken\nIf the row takes longer than 0:52/0:45, or if you trip up on your double-unders, redo that exercise before moving back to the other exercise.' });
  console.log(JSON.stringify(p.workout!.movements), p.flags); console.log(workoutText({ ...p.workout!, originalText: undefined }));
});
