# 0078. Any workout you can see can be done today, and it moves to the day it was done

- Date: 2026-12-29
- Status: Accepted (changes the weekend make-ups of decision 0047 and what Today shows during a challenge, decision 0039)
- Decided by: Vadim ("anyone can do any workouts they can see, including the future ones … upon finishing and recording the results the workout should move to Today, and appear done today … The day I "took" the workout from … should now not show that workout")
- Source: "Phone" thread.

## Decision

- **Let's go on every visible day**, past and future. How far ahead people see stays decision 0054.
- **The workout moves, for that person only.** The result is saved on the day it was done and keeps its program day (`results.day_id`). The person's Today shows it on the day it was done, on top, with its result; that day's own workouts stay below. Its own day no longer shows it: with nothing left it is a rest day, also in the week strip and the pod's week. The program itself (`program_days`) isn't touched, so nobody else sees a change.
- **It moves back** when the result is deleted. If the coach puts another workout on the day afterwards, that new workout shows as still to do.
- **"Already done? Log your result" on a past day** asks "When did you do it?": that day or today. Nothing is chosen in advance. A future day is always logged for today.
- **During a challenge** Today shows the day's own workout, as before the challenge starts, instead of the next undone one. The next challenge workout is offered on days with nothing planned (the weekend). Counting is unchanged: by the date the workout was done, days with a result, up to the weekly goal. A workout done in another week marks its own week's workout as done.
- The console's plan and the coach's logging page still show the program as written; results are on the day they were done.
- Older copies of the app keep working: they send the planned day, and the weekend rule of 0047 still applies to them.

## Why

People plan around their own week. Doing Wednesday's workout on Tuesday should leave Wednesday free, not show it twice or as missed. Keeping it per person, from the result alone, needs no new table and undoes itself when the result goes.
