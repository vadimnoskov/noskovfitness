# 0071. More than one head coach

- Date: 2026-12-27
- Status: Accepted
- Decided by: Vadim ("She needs to be able to see all the members", about Olga)

## Decision

- A head coach can make another adult of the family a head coach in Members, and take it back. It is the existing `athletes.is_coach`, so it means the same access everywhere: every member, challenge and program, and also passwords, prices, archive and delete.
- The person needs a password of their own first. Nobody changes their own access, so one head coach always stays.
- Before this, Olga coached only the programs with her as coach. A challenge's program has no coach of its own, so its people showed only to the head coach.

## Not chosen

- Making Olga the coach of the challenge's program: the next challenge would be missing again.
- A separate "sees everyone, changes nothing" role: a third set of rules on every screen.
