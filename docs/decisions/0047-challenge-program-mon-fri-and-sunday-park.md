# 0047. Challenge program: Minimal Mon–Fri from sign-up, Sunday park for park people, weekend make-ups

- Date: 2026-12-19
- Status: Accepted (replaces the "Sunday + 2" program of decision 0041; counting is unchanged)
- Decided by: Vadim ("everyone who starts from the website link at any point … added to the Minimal program track, with 5 workouts programmed per week, Monday through Friday, with Saturday and Sunday reserved as Rest days … if they do the workout on the weekend … the completed workout should be moved to that weekend day … a separate program for the Sunday Olga's park workouts only … for the purpose of the Challenge we will only count them doing 3 workouts per week")
- Source: "Backend / Coaching Console" thread. Phone Profile switch for the park is the "Phone app Build" thread's.

## Decision

- **Program.** A challenge's program fills, every week from today on, Monday to Friday with the first five training days of that week's Minimal Equipment plan (with all of a day's parts). Saturday and Sunday are rest days. It keeps going before and after the challenge dates, so people who join today start training today and keep going after January 31. Days the coach added, days already done and past days are never changed. Propose/Re-plan are refused on a challenge program.
- **Sunday park.** Instead of a second program, one switch per person, `athletes.sunday_park` (console Members card; phone `POST /fitness/app/park`, `AppChallenge.sundayPark`). The coach writes the park workout with "+ Add" on a Sunday of the challenge program (full planner). Only people with the switch on see Sunday workouts in a challenge program; everyone else sees a rest day.
- **Weekend make-ups.** A member's own new result for an earlier day of the same Monday-to-Sunday week, logged on Saturday or Sunday (New York time), is saved on the day it was logged. The missed day shows as done (its result is listed on it and its week-strip dot is filled). An edit keeps the result's saved date. Weekday late logging stays on its own day.
- **Counting** is unchanged (decision 0041): Sunday-to-Saturday weeks inside the challenge dates, up to `per_week` each, extras shown apart.
- **Testing.** Real members only see the published app; Replit's workspace preview has its own development database. For tests in production, "New challenge" makes a separate test challenge (own pod, program and link; dates editable), and the coach adds test people with "Add people" (no card).

## Why

Members should train from the day they sign up, with a simple weekday rhythm and the weekend for catching up. A per-person switch gives park people their Sunday without two programs per person, which nothing else in the app supports yet.

## Added 2026-12-24

People who join through the WhatsApp group link (decision 0048) start with the Sunday park switch on, because that group is the park group; those who had already joined got it once. They can turn it off in Profile. Decided by Vadim: "We want the Minimal equipment one for these people. Plus the one Sunday workout that I or Olga add for the park people."
