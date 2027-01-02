# Changelog

What changed, in plain words, newest first. Each phone release gets its own heading; these notes double as release notes for TestFlight and Google Play testers.

The engine and web app history before December 14, 2026 is in [docs/MANUAL.md §9](docs/MANUAL.md#9-change-log).

## Unreleased

### Easier sign-in with a code (decision 0084)

- Every code we email works for its full 10 minutes, even after asking for another one.
- A phone number or name to correct no longer uses up the five tries.
- After "Send a new code" the screen says that a new code was sent.
- Console, App use: "failed tries to sign in" stops asking for a hand once the person is in. The count stays in its column.

### Today asks for the icon first (decision 0083)

- In a browser, Today has one big banner: "Put the app on your phone's screen". It stays until the person opens the app from the icon and signs in there.
- "Invite a friend" and the Food Assistant card wait until then. The invite is still in Profile, and Food keeps its tab.
- On a computer the banner shows too, and the steps page gives the address to open on the phone.

### People, Follow up and Results (decision 0082)

- People: everyone we know, in the app or not, with search, notes and what happened. Bring in a list from GoHighLevel, gym software or a spreadsheet (CSV), see a summary first, and undo it if it was wrong.
- Follow up: who to write to today and why, with a draft in their language. They leave the list by themselves once they get in, train or join.
- Results: where people came from, how many trained, added a card, pay or left, and what each email brought.
- Emails can now go to people who aren't in the app. Dead addresses and spam complaints are taken out by themselves once Amazon is connected.

### Emails from the console (decision 0081)

- Console, new group Grow, Emails: write an email in English and Russian, choose the list and the time, see it as people will, send yourself a test, then schedule it. Afterwards: who got it, clicked, opened the app and trained.
- The January welcome series is there as eight drafts. Nothing goes out until a coach schedules it.
- People can unsubscribe with one button. Sign-in codes and membership notices still reach them.

### The challenge can end on a finale Sunday (decision 0080)

- The January challenge can end on Sunday, January 31, the repeat of the first workout. That day counts as part of the last week (January 24 to 31), so it can make up a missed workout.
- The count stops at the goal: nobody sees 13 of 12. Free access still ends on January 31 and billing still starts February 1.

### Put the app on your phone's screen (decision 0079)

- In a phone's browser, Today starts with a banner: "Put the app on your phone's screen", with "Show me how" and "I've already done it". It replaces the question after the first workout.
- The steps are only for the phone and browser someone is using, one tap each. Opened inside Instagram, they first lead to Safari or Chrome. Many Android phones can add the app with one button.
- Console, App use: shows who says the icon is on their phone.

### Do any workout, any day (decision 0078)

- "Let's go" is on every workout you can see, also the ones for the coming days.
- A workout done on another day moves to the day you did it: it shows there on top, done, with its result and notes. That day's own workout stays below. The day it came from no longer shows it, and becomes a rest day if nothing is left. Only for you: nobody else's plan changes.
- "Already done? Log your result" on a past day asks whether you did it that day or today.
- During a challenge, Today shows the day's own workout. On days with nothing planned it offers the next challenge workout.

### Shorter Today screen

- The orange box "Build up gradually: 50 deadlifts: none in the last 12 months" is gone from the phone app. Coaches still see it in the console.
- Gone from Today: "Coming up." under later workouts, the place ("Home: light dumbbells"), and the gift line on the challenge card. The gift is still on the sign-up page, and the card still says so when someone finishes all workouts.
- "Your version" no longer explains weights as "standard Rx 25 lb; the heaviest pair here". It names a weight only when the coach set it or it comes from the person's own recent results, in plain words, and still lists changed reps and movements.

### One clip, several movements (decision 0076)

- Movements: any demo clip can be linked to a movement, also one that already shows another movement. So Dumbbell Power Snatch can use the DB Snatch clip.
- Barbell and kettlebell movements no longer show a dumbbell clip unless the coach links one (decision 0077 for the barbell).
- A version such as Dumbbell Snatch opens with its own equipment and clip; the settings shared by every Snatch are folded below.

### App use (decision 0075)

- New console page, Data → App use: when each member last opened the app, from the Home Screen icon or only the browser, on which phone, and how often signing in went wrong. People who may need a hand are on top.
- It also lists phones where someone asked for a code and never got in.

### How the app is used (decision 0074)

- The app records which screens, workouts, demos and cards people use, how far they get in sign-up, and what goes wrong. It starts on the join page, before someone signs up. Nothing people type, eat or weigh is recorded, and nothing goes to an analytics company.
- Nothing looks different in the app. A dashboard comes later.

### Where members came from (decision 0073)

- Members shows how each person came in: WhatsApp group, Website, invited by a member, or another link. New filters: Website and Friends.
- The totals at the top of Members follow the chosen filter.
- Nobody can sign up without a last name, also from an older version of the app.

### Last names (decision 0072)

- Sign-up asks for a first and a last name. Whoever signed up with only a first name is asked once on Today, and anyone can change their name in Profile.
- Members → a person → Name: coaches can add or fix it. Add member has both fields.
- The challenge board shows the whole name, like the pod already does.
- Profile said "Family and staff" under every member's name; it now says "Member" for members.
- Signing in with a first name and password still works after a last name is added. If two people with a password share a first name, they type both names.

### More than one head coach (decision 0071)

- Members → an adult of the family → **Make … a head coach**: the same access as Vadim, so Olga sees every member, also those of the January challenge. It can be taken back.
- Saving a challenge's program on the old Athletes page can no longer change its track.

### Archive and delete people

- Members → a person: **Archive** takes someone who stopped paying out of Members, their pod and challenge boards, with their history kept; **Delete for good** is for test accounts (type DELETE). Members → Archived lists the archived, with Bring back (decision 0070).
- An archived person sees "Your membership has ended" in the app and comes back by subscribing again.
- After an account is deleted, Stripe's last message about its subscription no longer fails.

### Macros, calories and fiber in Food (decision 0069)

- Food settings has three switches: Macros (protein, carbs, fat), Calories and Fiber. All are off at first. Macros show in grams or in percent of the calories.
- Each entry shows the numbers you turned on, and the day's total is at the top. It says "so far" until everything is in. Weighed food shows one number, a guess shows a range.
- The first time, a short note says that these are estimates and that nobody needs them to start.
- 1:1 coaching: the coach chooses None, what to show, or lets the client choose. New clients start with None.
- Everyone who saw numbers before still sees them, now with carbs and fat next to protein.
- The app doesn't offer calories to someone in Food Assistant whose weight is low for their height.

### The console on a phone (decision 0068)

- The menu is a slim bar with a menu button. Waiting messages show there.
- Members, Movements, Benchmarks, Challenges, Food and Workouts fit without scrolling sideways. Calendar is a list of days.
- Program starts at today. Tap a card to read, swap or move it.
- Add the console to the Home Screen and it opens like an app, "NF Coach".

### The console at its own address (decision 0067)

- coach.noskovfitness.com opens the console. Emails to coaches link there once `COACH_APP_URL` is set. The old addresses still work.

### Food photos on the iPhone (app version 1.0.1, needs a new build)

- The Photo button asks first: Take Photo or Photo Library. Also for pod and profile photos.
- A picked photo shows at once, with its small version made in the background. Before, an iPhone turned every photo into a full-size JPEG first, which took seconds.
- After saving, Food scrolls to the new entry. Save works on the first tap with the keyboard open.
- "Fix it" can take photos out and add new ones, and the entry is read again with them.
- The weight box is empty until you type. The last weight is written under it.

### Fixes from the first day on an iPhone

- Switching tabs no longer pushes the page down and slides it back up. The spinner at the top shows only when you pull down.
- The back arrow no longer says "(tabs)".
- The clock and battery are dark on light pages, also when the phone itself is in dark mode.
- Pages with a back arrow no longer start with a large empty gap.

### Security and speed check (decision 0066)

- The app is smaller: it carried 30 font files it never used (about 3 MB). Data from the server is compressed.
- One person's wrong passwords or codes can no longer lock other people out for 15 minutes.
- Profile, pod and challenge photos are stored without the place where they were taken.
- Email package updated for known security problems. Ask Coach takes up to 30 questions a day per person.

### Ready for the first iPhone build (decision 0064)

- The app can be built for TestFlight. Installed on an iPhone it talks to app.noskovfitness.com, like the web version.
- The workout clocks beep on an iPhone too, over your own music and with the ring switch on silent. Before, the phone app only vibrated.
- Changed screens reach installed apps over the air, without a new build. Profile shows, at the bottom, when the version you have was published.

### Food Assistant is for adults (decision 0065)

- Before Food Assistant starts, the app asks "Are you 18 or older?", in English and Russian. Only people who open Food Assistant see it, and only when we don't have their birth date. People who already started answer it once and go on where they were.
- Under 18 there is no Food Assistant, also when the whole challenge has it. The workouts stay the same.
- Console: Members shows "Under 18", and Food Assistant can't be turned on for someone whose birth date says so. After a wrong answer a coach can turn it on again, and the app asks once more.

### Food Assistant: one choice per person, one Food page (decision 0063)

- Console: each person has one Food choice in Members: Off, Food Assistant or 1:1 coaching. It decides whether the Food tab is in their app. It works for everyone, also for people who had the other version before.
- Console: "Food journal" and "Food members" are one page, Food, with People, Suggestions and Settings. Members has a Food column.
- Food Assistant for a whole challenge with one switch, also for people who join later. It starts switched off. Everyone gets the Food tab and a card on Today; "Not now" closes the card only.
- No limit on how many people can have Food Assistant.
- AI money: a forecast at the current pace, a button to raise a limit, and emails a week ahead, at 80% and when a limit is reached. Someone close to the limit per person is shown too.
- Moving to other readers keeps what was written, and the app asks again before they can see it.

### A timer and log for heavy days (decision 0062)

- "Let's go" on a heavy day opens a rest clock instead of a stopwatch. There is no Start and no time limit: tap Set done (or Missed) after each set, and the clock shows how long you've rested. Weight and reps change with big buttons, or tap the weight to type it.
- 5-5-5-5-5 and 10-8-6-4-2: warm up first, then "Make this heavy set 1 of 5". A missed set is tried again.
- A prescribed rest ("Rest 1:30 between sets") counts down and beeps. A lift every minute or every 2 minutes runs by itself.
- Your sets and rests fill in the log. Without the timer one number is still enough; you can also type your sets: 45x10, 95x5, 255.
- The workout's page puts your last two recorded heavy days side by side: jumps, rests and misses.
- The timer keeps your sets if you leave the app between sets.
- Coaches can write "Every 2:00 for 10 sets:" and "Rest 1:30 between sets"; the app reads both.

### Logging a max lift works again

- A max day ("Back Squat : 1 Rep Max") had no box for the weight on the phone, so it couldn't be saved. The log now asks for one number: your heaviest weight today.

### Food: two ideas to choose from, and polite limits (decision 0060)

- "Your week" now says what we noticed and why it matters, and offers two ideas. Pick one, or neither.
- An optional goal weight, without a deadline. When you reach it, the goal becomes "Stay as I am".
- No question about allergies or diet at the start. Say what you never eat in your journal, under "Your week" or in Food settings, and it isn't suggested.
- The assistant answers only about food. Off-topic, rude or inappropriate messages get a short, polite answer, and your coach sees them. "What you can ask" in Food settings explains it.
- Everyone who already started the members' version sees the start screen once more, because its text changed.
- Console: "Food test" is now "Food members". It has the patterns "Your week" looks for, and "Messages to check" with "It's fine", "Write a warning" and "Switch the assistant off". "Write it now" in someone's journal makes "Your week" at once.

### Workout clock: ready from the first second, no pause (decision 0061)

- "Let's go" opens the clock itself, already set to 0:00 or to the AMRAP's time, with a large Start clock button where the movement button will be. The screen that repeated the workout first is gone.
- There is no pause any more.
- The movement button lost its circle, and NEXT is bigger.
- One card for the movement you're on. Tap it and Olga's clip loops in the middle of the screen with the clock running on top; Back to the timer closes it. On an iPhone the clip no longer opens the phone's own full-screen player.
- Simple timer: the whole workout is listed under NEXT, with the movement you're on highlighted. A workout without any clips shows the list too.
- Fixed: round times in Notes ran over the edge of their card when you log.

### Web app: an open app picks up every update

- The app reloads itself after a new version is published, but it missed updates that changed only some of its files, so a phone that kept it open showed the old screens. It now notices every change. It still never reloads while you log, time a workout or sign up.

### Your balance: the first dots sit in the middle

- In the first days the dots only mark your days, but they were drawn near the top, next to "Eating more than you use". Now they sit in the middle, and the page says it's too early to tell which side you're on. The coach's graph too.

### Food: no more comments under what you eat (decision 0059)

- The assistant no longer remarks on food ("a good source of protein"). It says what it understood and nothing else. Comments saved earlier are hidden too.
- It asks a question only when the answer makes the energy estimate more accurate: how much, cooked in oil or not, which kind, what was in the drink. It still answers a question you write.
- Fixed: since the several-photos update, what you wrote next to a photo, or without one, didn't reach the assistant, so "80 grams of pate" was guessed from the picture. Your words are used again, and an amount you write always wins over the photo. Entries from those days are read again by themselves.

### Workout clock: one big button and round times (decision 0058)

- Before you start, the clock shows the whole workout. Once it runs, the middle of the screen is one big button for the movement you're on; tap it when done. What comes next is written under it, with "Undo last tap" for a mis-tap.
- The round is now big and orange under the clock: "Round 3 of 5", "Round of 15" for 21-15-9 (with 21 · 15 · 9 chips), "Round 6" in an AMRAP. Under it, your last round's time. "Counts up" is gone.
- Now and Next demo cards: tap one to watch Olga's clip full screen while the clock keeps running on top. "Done with this one" ticks the movement.
- Pause is a small button in the corner that you press and hold for a second, so a bump can't stop the clock.
- Bigger confetti, and "Round 3 done!" with the round's time at the end of each round.
- Your round times are filled into Notes when you log (split and running clock), ready to edit.
- Don't want the videos? Profile › Display › Workout clock › Simple timer: the same clock without them. With videos is the default.

### Food: several photos in one entry

- Add up to 6 photos of the same meal before you save, one after another or several at once. They are read together, and a food that is in two photos counts once.
- Console, a client's journal: all photos of an entry side by side; click one to see it large.

### Food for the challenge's WhatsApp group (decision 0057)

- For people who joined the January challenge through the WhatsApp group link. **Everyone else's app is unchanged, and nobody sees anything until a coach switches "New people can join" on.**
- A card on Today, "Your personal food assistant" («Твой личный помощник по еде»): Try it or Not now. Not now moves it to a row in Profile.
- To start: a goal (lose body fat slowly, stay, gain slowly), height and weight, four health questions, and one agreement that names who reads it. When weight is already low for the height, losing body fat means strength training and protein, not eating less, and the app says so.
- Your week, on Mondays: what went well, what stands out, one thing to try from a list the coaches approved, and "What got in your way this week?".
- Pause Food at any time, change the goal, or stop and delete everything.
- Console, Food test: who uses it and how it goes, who to contact, their answers, the limits (change them any time) and the list of ideas. A tester's journal has the same tabs as a private client's, plus Your week.
- In the Russian app coaches' names are written in Russian (Ольга, Вадим).

### Food: "Your balance", a graph without numbers (decision 0056)

- Only for clients whose coach switched Food on. **Everyone else's app is unchanged.**
- The tab is now called Food («Еда»), and the first screen says what it is: your personal food assistant.
- Your balance: warm colors for eating more than you use, green for even, blue for less. No calories. Every full day and every weigh-in adds color right away. After 7 full days and 5 weigh-ins your own line starts, from about week three it says which side you are probably on, and around week six it is fairly sure. Missed days fade it a little, nothing starts over.
- "That's everything I ate today" is now one tap on the Food screen.
- Choose a green or a cream middle in Food settings.
- The first screen now also says that Claude gets your weight. People who already started read it and agree once more; everything they wrote stays.
- Console, a client's journal, Balance and weight: the same graph with maintenance in logged calories and how sure it is. In Settings: who sees the graph, and the goal band (lose body fat slowly, stay, gain slowly).

### Food journal, Beta (decision 0055)

- For clients whose coach switches it on. **Everyone else's app is unchanged.**
- A Journal tab: write or say what you had, or add a photo. It understands the foods, asks at most one short question and answers in a sentence or two. One tap for your usual foods, three taps for the evening, one field for weight. English and Russian.
- Only your own coach reads it. No calories, no targets, no streaks.
- Console, Food journal: each client's days with every estimate, alerts, a call sheet before you talk, things to try, the weight trend and the full log. Also how it is used and what it costs, the model and a monthly spending limit.
- Members: switch the food journal and the workouts on or off for each person.

### Park group: Sunday workout on, right track shown

- People who join through the WhatsApp group link see the Sunday park workout from the start, including everyone who already joined. They can turn it off in Profile.
- Members shows "Minimal Equipment" for people in a challenge built from it. It said "Full equipment"; their workouts were the home ones all along.

### How far ahead people see, per program (decision 0054)

- Each program has its own number of days that show ahead in the app, moving one day every day. Challenges start at 7; other programs stay at this week and the next two.
- Change it in the console, in Settings or on the Program screen. It works right away.
- In the app, a later day says "Not open yet" and when it opens.

### A control board for the program (decision 0053)

- Program is rebuilt in three tabs. **Plan**: short cards with the worksheet's tags, how well the weeks fit your targets, and drag to move. **Balance**: drag the targets, step the rules, and see the Level 2 guide's analysis worksheet filled in from the plan. **To check**: barbell workouts with no weight.
- Re-plan shows the new plan next to the current one before anything is saved. Approved days and your own picks stay.
- Click a day to swap it (readable choices, best first, with what each changes), move it, plan it again in 4 weeks to 6 months, or see why it is there.
- An empty day takes any library workout, one you write, or the planner's pick. A skipped day can be filled again.
- Undo after every change.
- The old full planners are gone. Old links open the new screen.

### The planner counts like the Level 2 guide (decision 0052)

- Total reps count every round of an AMRAP, timed stations and Tabatas, so Cindy is high volume, not low. Running and rowing are on the guide's scale (800 m counts like 50 reps).
- Time is under 5, 5–10, 11–20 and over 20 minutes, everywhere in the app. Couplets and triplets have their own targets, and total reps is a new one.
- Load is judged per lift: a 225 lb deadlift is medium, as in the guide.
- A barbell workout with no weight in its text no longer counts as bodyweight. It waits for the coach and is not planned.
- New rules in Settings: heavy days and cardio days a week, most working reps on a heavy day (30), enough short couplets and triplets, and bringing back movements that have been missing for four weeks.
- Targets start from new defaults based on the guide. "Use the published mix" is still there.
- GHD sit-ups now get the stricter volume warning they were meant to have.

### The planner looks at muscles, not only movements (decision 0051)

- Never heavy the day after a lot of volume for the same muscles: no heavy bench press after a day of push-ups, no heavy squat after a day of lunges. Otherwise the same muscles two days in a row are avoided.
- Planned days that break this show "Breaks a rule here", with Re-plan this day.
- Short days (8 minutes of work or less, such as Fran) get a 10–15 minute skill practice. In Minimal and the challenge they get about 10 minutes of mobility, in English and Russian.
- About one benchmark a week, on a different weekday each week. Once in four weeks there can be two (Settings → Rules), and a week can have none.
- If the week's heavy day can't be filled, the next open day of that week becomes the heavy day.

### Replanning a week keeps its balance

- When later weeks were already planned, replanning an earlier one pushed away every movement used later, however far off, and forgot when those movements were last done. Now the nearest day counts, before or after. Plans with nothing after them stay the same.
- "Why this workout" shows how long ago each movement was really done, also when it is planned again later.
- Movements screen: the note under "Kind of movement" now says what it is used for today.

### Movements in the database

- **One name for Dumbbell and Double Dumbbell** (decision 0050): "Double Dumbbell Thruster" is now "Dumbbell Thruster" everywhere, with one clip and one count of workouts. One dumbbell is "Single-arm". A Dumbbell Snatch and a Turkish Get-up already mean one dumbbell, so those lose the "Single-arm".
- A kettlebell swing turned into its dumbbell version is "Dumbbell Swing", no longer "Single-arm Dumbbell Swing".
- Power: dumbbell snatches, swings, goblet squats and get-ups count one dumbbell's weight. They counted two when the workout didn't say.
- Console → Programming → **Movements**: every movement the app knows, as a List or a Grid of clips. Add a movement, or edit one: name, other spellings, type, how it's counted, equipment, what the planner needs to know, instructions, clip. "No clip yet, coming up in the plan" is on top.
- **Demo clips moved here** from Workouts. "Not linked" is now "Clips with no movement". Old links to the clips tab open the new screen.
- A new spelling shows which library workouts it would change before you save, and those are read again. Logged results stay as they are.
- What the planner knows about each movement (seconds per rep, warm-up drill, home version, extra equipment, skill, easier versions) is now part of its own record in the database, instead of about a dozen separate lists in code. Nothing plans differently.
- The list of movements the app knows now lives in the database, and the engine reads it from there (decision 0050). Nothing looks or plans differently yet: every library workout and eight weeks of planning were checked both ways.

### Plank Pull-through

- New movement **Plank Pull-through** (it used to read as Plank): weightlifting, counted in reps, one dumbbell or kettlebell. Workouts → Demo clips now lists every movement the app knows, so a clip can be linked to one before any workout uses it.

### App icon after the first workout

- Sign-up no longer stops on "You're in" with iPhone/Android steps: email code, the 4 questions, then Today (decision 0049).
- After the first workout someone logs in a phone's browser, a sheet asks "Nice work! Want an app icon on your phone's Home Screen?" **Show me how** opens a 2-step guide (iPhone or Android, picked for you, with pictures of the buttons and the real icon); **Not now** asks again in a week.
- Profile has an "App icon on your phone" card for later. Never shown when the app is already opened from the icon, or on a computer.

### WhatsApp group link without a card

- Console → Challenges → **WhatsApp group link (no card)**: make the link with the last day it works, move that day later (the same link works again), or turn it off. Shows how many came through it and how many added a card (decision 0048).
- People from the link sign up with email and phone, no card, and train free until January 31. They get three emails (January 17, 24, 29) and a card on Today to add a card; the first charge is on February 1. Without a card the app locks on February 1; nothing is deleted.
- Members has a **WhatsApp group** filter, and shows each person's phone.
- **Mobile phone is now required** for every new account. A new account keeps the language its sign-up screens were in.

### Challenge link says "Olga invited you"

- The join screen for a coach's link (the challenge link) names Olga, whoever made the link. Members' own links still show the member's name.

### Emails to the owner

- With the Replit Secret `NOTIFY_EMAIL` (e.g. vadim@noskovfitness.com), the app emails a short note when someone makes an account, when they put a card on file in Stripe (checkout done, with trial end and price), and when they cancel. Sent from the same Workspace mailbox as sign-in codes; never blocks the sign-up.

### Tabata clock

- A workout written as a Tabata ("Tabata:", "Tabata, 4 times:") now gets its own clock: 10 s "Get ready", then 8 rounds of **20 s work / 10 s rest**, a big seconds countdown, orange for work and teal for rest, **Round 1/8 … 8/8**, and the movement (during rest: "Next: …").
- Beeps 3-2-1 before every switch, a high "Go" beep when work starts and a lower beep when rest starts; works on web after tapping Start (phones vibrate in Expo Go).
- Several movements each get their own Tabata with 1 minute's rest between ("Tabata 2 of 4"). At the end, Finish opens the log for the one score, as before.

### Sunday park switch in Profile

- Challenge members see **Sunday park** in Profile: "I come to Olga's Sunday park workouts". On, Sunday shows the park workout; off, Sunday is a rest day (decision 0047). Today reloads after a change.

### Challenge: train from sign-up, Sunday park, weekend make-ups

- The challenge program now puts each week's Minimal Equipment workouts on **Monday to Friday**, starting the day someone joins and continuing after the challenge. Saturday and Sunday are rest days (decision 0047).
- **Sunday park:** Members → a person → "Sunday park" switch (phone: `POST /fitness/app/park`). Write the park workout with "+ Add" on a Sunday of the challenge program in the full planner; only park people see it.
- A missed weekday workout logged on **Saturday or Sunday** is saved on that day, and the missed day shows as done.
- Propose / Re-plan are refused on a challenge program. New challenges get a "(Mon–Fri)" program.

### Stripe test → live switch

- When the server first runs with a Stripe key of the other mode (sk_test_ → sk_live_ or back), it forgets every stored Stripe customer and subscription id once, so checkout and "Manage membership" make fresh customers instead of failing with "No such customer". Comps, comp notes and free days stay. The mode last seen is kept in `app_meta` `stripe_mode`.

### Workout details in Profile

- Profile → **Workout details**: Warm-up, Stimulus and Plan for today each set to Default, Full, Simple or Off. Default is what the coach set for you or your program (shown under each row). Today hides a section that's Off; a Simple stimulus is one line (decision 0046).

### Simpler workout details (console and API)

- Today's warm-up, stimulus and plan each show at Full, Simple or Off (decision 0045). Simple warm-up = General and Specific only (no skill block); simple stimulus = one line with effort and time; simple plan = only today's goal.
- Console → Settings → "Workout details on Today" sets each program's default (a challenge is its own program). Without a saved choice, the family program shows everything; Minimal Equipment and challenges show the simple warm-up and stimulus and no plan.
- Console → Members → a person's panel → "Workout details" sets one person. Members can choose for themselves in the app's Profile (phone side next), and their choice wins.

### Edit a result, see the next weeks

- The Done box on Today has an **Edit** button. It opens the log form filled in with what was saved (score, Rx or scaled weights, notes) and saves over it. Results imported from BTWB stay read-only. "Log another result" is gone.
- The week strip on Today has ‹ and › arrows: back to earlier weeks, and up to two weeks ahead. Days past the last planned one show no "rest" mark, and tapping one says "Not planned yet" instead of "Rest day" (`AppToday.plannedThrough`).

### Invite a friend, with or without your pod

- **Pod → + Invite** puts the friend in your pod, in every pod (the family pod too).
- **Profile → Invite a friend** has an **Also add them to my Pod** check box, off by default. Off: the friend joins the app with no pod, and Olga or Vadim places them in Console → Pods. On: they join your pod. Challenge invites still put friends in the challenge and its pod (decision 0044).

### Workout clock, after the family's first try (Dec 18)

- Ticking the last movement of the last round now finishes: the clock stops, a bigger confetti burst plays, and the top button becomes **Finish**, which opens the log with the time filled in. Rounds count by themselves when you tick the last movement of a round ("3 rounds", and rep schemes like 21-15-9 count as 3 rounds, with the reps for the round shown: "Round 1 of 3 (21 reps)"). On AMRAPs the rounds counter stays, also counted by itself, and can be fixed by hand.
- **Start clock** gives a 10-second "Get ready" countdown with a beep at 3, 2 and 1 and a longer, stronger beep on Go. Resume after a pause starts at once. On iPhone the sound plays even in silent mode only if the ring switch allows web audio; without sound the countdown still shows.
- The screen stays on during the workout in the web version too (Wake Lock, Safari 16.4+ and Chrome). Where the browser doesn't allow it, the clock says so: "Your phone may dim. Set Auto-Lock to Never while you train."
- The clock, round and Start/Pause buttons stay pinned at the top while the movements scroll under them. The list only scrolls when the next movement is out of view.
- A little confetti on each ticked movement.

### Members: home ZIP

- Console → Members has a ZIP column (hover shows the town). Each person's panel has a Home ZIP card where the coach can set, change or remove it, with the same checks as the app's Nearby pods (decision 0037).

### Challenge board for coaches and family

- Coaches and family members who join a challenge keep their own Pod. There the challenge shows as a folded line at the top ("January challenge · 0 of 12 · See the board"); tap it to open the board. In the challenge's own pod the board stays in place of the week grid, as before.

### Coaches in the family pod and in challenges

- Coaches (Olga, Vadim) belong to the family pod when they're in no other pod. Console → Pods lists everyone in no pod, also people in no program (decision 0043).
- Console → Challenges → Add people lists coaches too. Coaches and the family program's people join only the count and the board, and keep their own pod and program. The phone gets `podId` on the challenge so it shows the board only inside the challenge's own pod.

### Full screen from the home screen

- Added to the home screen (Share → Add to Home Screen on iPhone, Install app on Android), the web version opens full screen with the Noskov Fitness icon, without the browser's address bar and buttons. The home-screen name is "Noskov Fitness". In a normal browser tab they stay; browsers don't let a page hide them.

### Web version updates itself

- A browser tab left open now picks up a newly published version: when you come back to the tab, and every 10 minutes while it's showing, it checks for a new version and reloads. It waits while you're logging a result, on the workout clock or signing in.

### Challenge photo on the phone

- When the coach adds a challenge photo, it shows as a strip across the top of the challenge card on Today (day and night colors). Without a photo the card looks as before (decision 0042).

### Today without the check-in

- "How do you feel today?" is gone from Today for now, so the challenge card and the workout fit higher on the screen. The planner only used the answers for people whose answers predicted their results, so planning doesn't change. It can come back as an option later.

### Challenge photo (console and API)

- Console → Challenges: a challenge can have a photo. Upload, replace or remove it in the challenge's settings card. The browser shrinks it to 1200 px wide before saving (decision 0042).
- The phone receives it as the challenge's `photo` and shows it across the top of the challenge card; no photo means the card stays as it is.

### Challenge card and tab bar

- The challenge card on Today has a thin orange frame, so it stands out from the workout cards (day and night colors).
- The tab you're on is orange, as in the prototype.
- The Coach tab shows a count of the coach's answers you haven't opened yet; opening Coach clears it. Like the Pod count, it works in the web version and checks every minute and when you come back to the app.

### Challenges (backend and console)

- Console → Coaching → Challenges.
  - **New challenge** sets the name, dates, workouts a week, goal, reward (English and Russian) and the date billing starts. Saving makes the challenge's pod, its "Sunday + 2" program and its invite link.
  - The overview shows each person's dots for every week, their total, extras and how they joined, plus Add people and Remove. It also lists each week's training days, with a picker for Sunday's workout (decision 0041).
- Any workout a member logs counts, one per day, up to 3 a Sunday-to-Saturday week. Extras don't add to the 12.
- The "Sunday + 2" program takes three of each week's Minimal Equipment training days: Sunday's, then the next two for home. It follows any changes to Minimal Equipment, never changes a day already done, and shows nothing outside the challenge dates.
- The challenge link and challenge members' own links join the challenge, its pod and its program. Joining is free until the day before billing starts, with the card entered at sign-up: Stripe Checkout runs its trial to that fixed date.
- For the phone: Today's challenge card (count, weeks, this week's workouts, next workout), the board with the group total, the count after logging, and challenge details on invite links.

### January challenge, part 2: challenge screens and sign-up

- Today: a challenge card with "2 of 12", a bar, 4 weeks of 3 dots (weeks start Sunday), the reward and a link to the board. Before January 3 it counts down ("Starts Sunday, January 3, in 17 days"). During the challenge Today shows the next challenge workout, Sunday's or a home one, instead of the date's. When the week's 3 are done it says "Done for the week! Want an extra workout?" with links to repeat one (decision 0039).
- Pod: the challenge board (everyone's count and bar, you marked, the group's total) on top, and the pod chat folded below it.
- After logging: a big "3 of 12" with what it meant (counted, week done, extra, finished), and the WhatsApp share text tells friends the count.
- Sign-up from a challenge link: a landing page with the dates and "$0 today, free until January 31, from February 1 $19 a month", the email code, then the card on Stripe's secure page, then a "You're in!" page that shows how to add the app to the home screen on iPhone and Android (or store buttons once the apps are live).
- All the new text is in Russian too.

### January challenge, part 1: invite and a faster web version

- Invite a friend is easy to find: an orange "+ Invite" button at the top right of Pod, a card at the top of Profile, and a card once right after someone new joins with an invite link. The copy reads "Training is more fun together. You both get a month free." (decision 0039).
- The invite screen sends your link on WhatsApp. After logging a result, "Share to WhatsApp" tells your friends.
- The web version refreshes by itself: when you come back to the tab, when you switch tabs in the app, and every few minutes. Left open overnight, Today moves to the new day. Today shows what it had at once while it loads.
- The web version starts faster: files are sent compressed (the main script is a quarter of the size) and the screen draws before the fonts arrive.

### Russian language (part 2: texts the server writes)

- In Russian mode, the texts the server writes are Russian too: how it should feel (stimulus), the plan for today, why your version changed, the warm-up, slow-set instructions in plain words (also inside the workout lines), build-up warnings, the chips over the workout, the comparison after you log, the membership line, distances to pods and error messages. Movement names, benchmark names, workout lines and lb still stay English (decision 0038).
- Console → Note for the week has an "In Russian" box. Members who chose Русский see that version, or the English note when it's empty.

### Russian language (part 1: phone screens)

- Profile → Language: English or Русский, saved per person. The sign-in screen has an English/Русский link too, and follows the phone's language until someone chooses (decision 0038).
- Every phone screen in Russian: tabs, buttons, labels, messages, the first-run questions, the workout clock, the log sheet, Pod, Coach, membership, pause and delete account. Movement names, benchmark names, workout lines and lb stay English.
- Russian uses the Manrope font (DM Sans has no Cyrillic letters).
- Still English in Russian mode until part 2: texts the server writes (slow-set instructions, stimulus, "why it changed", chips, the membership line, distances, error messages) and Olga's weekly note.

### Pods near you (by ZIP code)

- Phone: add your ZIP code (Pod tab when you're in no pod, or Profile → Pods near you) to see pods within 50 miles, how many people are in each and about how far away they are, and ask to join one. Only coaches see your ZIP (decision 0037).
- Console Pods: "Asking to join a pod near them" with Yes / No (also counted on Needs you); each pod's area, an optional home ZIP and a "Show under Pods near you" switch in its panel; people in no pod show their town and the 2 nearest pods.

### Console: workout library review

- Workouts → Library is now a review view of every workout, all loaded at once (no "load more"). The source is a colored dot (crossfit.com, your history, coach and drafts) and the status is a pill (Needs review, Reviewed, Hidden). You can search and filter by text check, kind, plannable or reference only, and sort.
- **The planner proposes only Reviewed workouts** (decision 0040). On the first start these are marked Reviewed for you: lifts and max efforts, the Girls, Heroes, Open and tests, crossfit.com workouts whose reading keeps every number of the original, your own workouts, and history workouts done on 2+ days. Everything else needs review.
- The review panel shows the original text next to what the planner reads (men's and women's), with a text check. Edit the text, then use Read it again and Save and mark reviewed. You can also Hide, or Delete if nobody has done or planned it. Tick many rows for bulk marks. Keys: J, K, R, H, E.
- Add a workout: write it, "Have the planner read it" to see the reading and buckets, then save it as Reviewed or review it later.
- Program marks a day whose workout isn't Reviewed yet ("New draft · not reviewed") and lets you review it there. A day shows the text as written when the reading can't show all of it, or when you wrote or edited it.
- Library imports never change workouts you reviewed, hid, deleted or edited. The old Workouts page is still there as "Import and search (old page)".

### Delete my account

- Profile → Delete my account (at the bottom): offers Pause first, then deletes everything after you type DELETE. Any subscription is cancelled at once, and photos are removed from storage (decision 0036). Apple requires this before the App Store listing.

### Console: memberships at a glance

- Members now has a Membership column (Paying · $19/mo with the renewal date, Trial with the date it ends, Cancelled, Payment problem, free days left, Free days over, On the house, Family/Coach) and filters for Paying, Free days and Needs attention.
- The top row shows how many people pay and the monthly total, and how many are in their free days.
- Sign-in shows Email or Password; people who sign in with an email code no longer show as "No password".

### Ask Coach: Claude drafts, a coach sends

- When a member asks a question, Claude drafts an answer from their program, first-run answers, today's workout and recent results. Only coaches see it, in Messages: put it in your answer and edit it, write it again, or discard it. Members only ever get what a coach sends (decision 0035).
- Questions about pain, injuries or health get a holding answer and a note for the coach.
- The inbox shows "draft ready". New table `coach_drafts`. Needs `ANTHROPIC_API_KEY`.
- Console night colours: panels on Messages and other pages no longer show as white boxes in the evening.

### Membership and payments (Stripe, test mode)

- Profile → Membership shows where someone stands: Family or Coach (free), On the house (comped), free days left, their subscription, or a payment problem. Subscribe opens Stripe Checkout; Manage or cancel opens Stripe's customer portal.
- Free days come from the invite link (7 without one) and carry over as a trial if they subscribe early. Founding members pay $19 a month; the head coach can switch new subscriptions to $29 in Settings → Membership price.
- Console: each person's panel shows their membership and a Comp button with a note. Pausing a membership pauses billing too (decision 0034). New table `memberships`; Stripe webhook at `/api/stripe/webhook`. Nothing locks unless `BILLING_REQUIRED=1`.

### Sign in with an email code; invite a friend

- The phone's sign-in asks for an email and sends a 6-digit code (no password). "Sign in with name and password" is still there for the family.
- Joining is by invite: Profile → Invite a friend (also "+ Invite a friend" on the Pod tab) gives each member a link; a friend who joins lands on Minimal Equipment and in your pod, then answers the first-run questions.
- Console: Members → Invite links makes links with a label, program, pod, free days and a number of uses (and turns them off); each person's panel has their sign-in email (decision 0033). New tables `login_codes`, `invites`; new columns `athletes.email`, `invited_by`, `joined_at`.

### Pause membership

- Profile → Pause membership: 2 weeks, 1 month, 2 months or 3 months, starting today; up to 90 days in any 12 months. "I'm back" ends it early.
- While paused, Today says so (workouts stay visible), and the console's Members shows "Paused until …" and leaves the person out of "Gone quiet" (decision 0032). New table `membership_pauses`.
- New `docs/BACKLOG.md`: what's left, what needs Vadim, and what's waiting.

### A note for the week

- Coaches write a short note for the week on the console's home (Needs you → Note for the week), for this week or next. It shows on everyone's Today under the workout, with the writer's name and picture.
- A program (for example Minimal Equipment) can have its own note that replaces the one for everyone (decision 0031). New table `weekly_notes`.

### First-run questions

- The first time someone opens the app, it asks four quick questions, one per screen: what they train with, days a week, up to 3 goals, and anything to be careful with (plus a note). "Skip for now" is there; Profile → Your answers changes them any time.
- No place to run outside, or "No running or jumping", makes Today open the indoor version of runs for that person.
- Coaches see the answers in each person's panel on Members, and edit the questions and options in Settings → First-run questions. New column `athletes.intake`.

### App icon and splash

- The app icon is the Noskov Fitness kettlebells in the logo's red on cream. Android gets an adaptive icon (and a one-color icon for themed home screens); the web build gets a favicon.
- The splash screen shows the kettlebells on cream, or on black when the phone is in dark mode. Expo Go shows its own icon; these appear in real builds (TestFlight and Play testing).

### Profile picture

- Tap your initial on Today to open Profile, then "Add a picture" (or tap the circle). The phone cuts it to a square and makes it small (512 px) before sending. "Change picture" and "Remove" are next to your name.
- Your picture shows on Today, next to your posts and comments in the Pod, and in the pod's "This week" grid. Stored on Cloudflare R2 under `avatars/`, like pod photos. New column `athletes.photo`; new endpoint `POST /api/fitness/app/photo`.

### Workout page: anyone's results

- Opening a workout from someone's history, Fitness page or results now shows that person's results, not yours.
- The workout page has an Athlete picker, and an Everyone table (times done, best, latest) where each name opens that person's results.

### Can't run outside? Indoor version

- Home-track workouts with a run show "Can't run outside? Do this instead" on Today. Tap it and each run becomes a short mix of jumping jacks, toe-taps and mountain climbers, plus 5 m shuttles and light dumbbell swings for longer runs. Each mix takes about as long as the run at an easy pace. A run-only workout becomes rounds for time of the mix.
- Start the clock or log it as usual. It's saved as scaled ("Indoor version") and never compared with your run times.

### Coach console: Settings

- Settings in the new console (/coach/settings) for either track: cards for Schedule (training days as tap pills, location, look-back window), Mix of workouts (each group shows its live total and the published share), How the planner picks, and Rules grouped as variety, tests, length, safety and group. Saving stays on the screen and says "Saved".
- The workout library, usual weights and a pointer to Members for logins sit underneath; first-run questions are a placeholder until sign-up comes.
- The Minimal Equipment tab says plainly that only its home location matters while it follows the family's plan.
- The old page stays at /coach/settings/full.

### Targets from recent form

- "Plan for today" sets a for-time target from your recent form: the middle of your last 3 times in the past 2 years, about 1% faster, on a :05 mark (7:35 → under 7:30). Before, it used your all-time best, even one from 2011. The all-time best is still named, and a better time within 2 years is shown as "Best in the last 2 years". AMRAP and lifting targets and the stimulus time window also use the last 2 years.
- Single row and ski pieces show the pace for the target ("That's 1:52 per 500 m or faster"); runs show per km and per mile.
- Earlier results and workout pages show the year on every date ("Nov 14, 2025").

### Pod: question of the week, new bests, photos, @mentions

- A coach can pin a post to the top of the Pod (Olga's question of the week); the answers show under it. Pin from the phone or from the console's Pods screen.
- When you beat your old score on a workout, a "New best" post goes to your pod by itself so they can cheer (turn it off in Profile → Pod).
- Add a photo to a post (resized on the phone, stored on Cloudflare R2).
- Type @ to mention someone in your pod; mentions are highlighted and count as replies to them (decision 0029). New columns `pod_posts.kind`, `pod_posts.pinned`, `pod_posts.photo`, `athletes.pod_share_bests`.

### Pod: see what's new

- The Pod tab has a badge when there's something new: posts, comments, and 💪 on your posts. In Profile → Pod you choose Everything, Replies to me, or Off.
- The chat shows the newest activity on top, so a new comment brings its post up. Comments show open (the latest 3, and the rest a tap away), new posts and comments since your last visit are in orange, and "💪 from Olga and Sasha" shows who cheered (decision 0028). New columns `athletes.pod_notify` and `pod_members.seen_at`.

- New console Program: show 1, 2, 3 or 4 weeks at once (the choice is remembered); from 3 weeks the days are compact (title and status only).

### Minimal Equipment: you can change any day

- On the Minimal Equipment program you can now approve, swap to an alternative (the family day's alternatives in home versions) or any library workout (it goes in as its home version), move, skip, set a time cap or warm-up, and add a workout on a rest day. A day you change there is marked **yours**, and the family's re-plans leave it alone. **Use the family's version again** (under More…) undoes that (decision 0026). New table `follow_holds`.
- Home versions are named after what they are: the family's "Row 2 km TT" is "Run 1.6 km TT" on Minimal Equipment.

### New coach console (at /coach; the old console stays)

- Step 4 (first part): **Fitness** and **Benchmarks**. Fitness is one page with a person picker and four tabs. **Overview** shows conditioning level, the last 3 weeks against their usual, training days a week, results logged, recent results, benchmark bests and repeated workouts. **Fitness details** is the full fitness page (measurements, curve, skills, weaknesses). **Results** is their history with search and edit. **Program mix** is the old Analysis page (/coach/analysis opens it). **Benchmarks** is one table, benchmarks down the side and people across the top, with each person's best (Rx first), when they did it, their latest if different, and Due. It works for either track, with kind tabs, "only ones someone has done" and search. The old page is at /coach/benchmarks/full. No API or database change.
- Step 3 (last part): **Workouts** with two tabs. **Library** is the old Workouts page for now. **Demo clips** shows all of Olga's clips with a preview and the movement each one shows, filters for clips shown on workouts, not linked and hidden, and the movements in the next two weeks' plans that have no clip. The head coach can add a clip, replace a take, rename it, change its movement or hide it. The video goes from the browser straight to R2, then the server shrinks it like the first 92 (decision 0028). New table `demo_clips`, seeded from the built-in list at startup. API `GET /api/fitness/coach-demos`, `POST /api/fitness/coach-demos/upload-link`, `POST /api/fitness/coach-demos/action`. New server packages: `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `@ffmpeg-installer/ffmpeg`.
- Step 3 (second part): **Calendar** and **Log results**. Calendar shows a month (or a week) for either track: past days with what was done and how many people logged, days ahead with the plan, proposed days faded. Click a day for the full workout and everyone's result, with links to change it in Program or log results for it. The old calendar with its year view is at /coach/calendar/full. Log results shows one day for everyone: each program's workout and a row per person with what they logged; click a person to log their own version (their weights), edit or delete what they logged, or log a different workout for them. The paper-journal entry and per-person plan edits stay on the old Today page (/coach/today). No API or database change.
- Step 3 (first part): **Pods**. Create pods and place people (one pod per person; moving someone takes them out of their old pod), see who trained in the last 7 days and how active each pod's chat is, with quiet pods flagged (no post, comment or cheer in 7 days, or fewer than half trained). Open a pod to read its chat, post to it as the coach, and (head coach) rename it, delete posts or comments, or delete the pod. The family pod no longer pulls back people the coach placed elsewhere (decision 0027). API `GET /api/fitness/coach-pods`, `GET /api/fitness/coach-pods/posts`, `POST /api/fitness/coach-pods/action`; no database change.
- Step 2: a new **Program** screen. One week, both tracks side by side: each day shows the family's workout and, under it, the Minimal Equipment (home) version, or only one track with the tabs. Tags are plain words ("Cardio + weights · 12–20 min") instead of the W/G/M, load and volume badges, and the planner's scores sit inside **Why this workout**. Click a day for a panel with approve/unapprove, the alternatives, pick any library workout, move, rest day, push forward, **Use the family's version again** on days marked yours, and on empty days let the planner pick, add a run, or pick any workout. **Approve proposed this week** covers both tracks. Warm-ups, repeats, time caps, drafts and multi-week planning stay in the full planner (the old Program page, now at /coach/program/full). No API or database change.
- Fix: the Minimal Equipment days' alternatives now keep the family alternative's score, so the old Program page no longer crashes on a Minimal day that has alternatives.
- Step 1: a sidebar like the coach admin prototype, night colors in the evening, and links between the old and new consoles (decision 0025). **Needs you** lists questions waiting for an answer, days to approve, rule checks and people with no result in 4+ days. **Members** shows everyone you coach in one table (program, track, pod, last trained, sign-in) with filters, **Add member**, and a panel per person: set password, change track, and links to History, Log a result, Fitness and Messages. Every other screen is the old page inside the new layout for now. API `GET /api/fitness/coach-overview` (no database change). Server errors now log their cause.

### Phone app, Phase 1 (family alpha)

- **See how**: Olga's demo clips show as stills under the workout on Today, on the workout clock and on workout pages; tap one to watch it loop, silent, full screen (tap to pause). Clips are small MP4s on Cloudflare R2 (decision 0024), made from the Drive originals by `pnpm --filter @workspace/scripts run demo-clips`. Shown only once `MEDIA_BASE_URL` is set. API: `demos` on Today's workouts and workout pages (no database change).
- **Coach tab** replaces Profile (decision 0023); Profile and settings open from your initial on Today. **Ask Coach**: members ask a question (with quick starters like "Swap a movement" or "Which dumbbells?"); Olga or Vadim answer on the console's new **Messages** page (members waiting for an answer first), and the answer shows in the member's Coach tab. New table `coach_messages`; API `GET/POST /api/fitness/app/coach`, `GET /api/fitness/coach-inbox`, `GET /api/fitness/coach-thread`, `POST /api/fitness/coach-reply`.
- **Pod**: the family pod ("Noskov family", made on first use from the family program's members). This week's grid shows who trained each day (dashed = rest day). The pod chat has posts, a 💪 cheer, comments and delete for your own posts (the coach can delete any). When you log your own new result, **Share with my pod** is on by default, with an optional message; the pod sees the workout and score, not your notes. A retried offline save never posts twice. Photos come later. New tables `pods`, `pod_members`, `pod_posts`, `pod_cheers`, `pod_comments`; API `GET /api/fitness/app/pod` and `POST /api/fitness/app/pod/{posts,cheer,comments,delete}`; `shareToPod` and `podMessage` on result saves.
- Tabs: Today, Pod, Progress and Profile now have line icons, and their names are no longer cut off at the bottom of the screen. **Progress** shows days trained in the last 30, weeks in a row with 3 or more training days (rest days never break the run), the last six weeks as dots, "Getting better" (workouts done more than once: the first time, then your best, with dates) and your benchmarks; tap one to open the workout. **Profile** is laid out like the prototype: your initial and name, night colors (Evening, Always, Off), program and units, History, Sign out. API: `GET /api/fitness/app/progress` (no database change).
- Today now looks like the prototype: the date and a greeting with your initial (opens Profile), the week from Monday to Sunday (tap a day; a check means you logged, "rest" means nothing planned), the check-in, then the workout card with chips for how it should feel, about how long with the warm-up, and what equipment it needs; the workout in the big serif font, your version and the stimulus in tinted boxes, plan and earlier results folded inside. **Let's go** opens the workout screen: a big clock (counts up, or down for an AMRAP or EMOM, and stops at zero), movements you tap off as you go, a rounds counter when the workout has rounds, and **Finish and log**, which opens the log with the time or rounds already filled in. Night colors follow the prototype. API: Today also returns the week and a summary for each workout (no database change).
- First version of the phone app (`artifacts/mobile`): sign in with your name and password; Today with your own version of the workout, a 1–5 check-in, warm-up, plan and stimulus; log a result (time or capped reps, rounds and reps, loads per set, Rx or scaled with the weights used, notes), saved on the phone first so it works offline; History with search; workout pages with your best; Profile with night colors (evening by default, or always night or day) and sign out. The screen stays on while today's workout is open. Pod and Progress are placeholders for now.
- API for the phone app (`/api/fitness/app/...`): sign in with your name and password and get a token; Today, History and a workout page in simple typed shapes (workout lines written BTWB style, scores as text, what the log form needs); logging a result. Each new result from the phone carries its own id, so a save that is retried (for example after being offline) never creates a duplicate. New column `results.client_id`.
- Repo docs: decision files in `docs/decisions/`, an architecture overview in `docs/ARCHITECTURE.md`, this changelog and a pull request template.
