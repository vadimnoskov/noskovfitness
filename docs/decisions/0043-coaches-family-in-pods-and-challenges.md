# 0043. Coaches belong to the family pod, and coaches and family join challenges without moving

- Date: 2026-12-18
- Status: Accepted
- Decided by: Vadim ("Olga is not in our family pod… I cannot add myself to our first upcoming challenge… I want to be able to test the features of the challenge")
- Source: "Backend / Coaching Console" thread. Changes parts of 0027 (family pod) and 0041 (joining a challenge).

## Decision

- **Family pod:** the family pod fills itself with every coach as well as everyone in the family program. As before, this only applies to people who are in no pod yet; someone the coach placed in another pod stays there and can be moved in Console → Pods.
- **Pods console:** "Not in a pod" now lists everyone in no pod, including people in no program, so nobody can drop out of sight.
- **Challenges:** coaches can be added in Console → Challenges → Add people. Coaches and people in the family program join only the count and the board. They keep their own pod and program, and nobody is taken out of the family pod. Other members still move to the challenge's pod and program, as in 0041. The same rule applies when someone who already has an account opens a challenge link.
- `AppChallenge.podId` tells the phone which pod belongs to the challenge, so it shows the board in place of the week grid only inside that pod.

## Why

Vadim and Olga want to try the challenge themselves without leaving the family pod. Moving them would have hidden the family chat, and it would have put Vadim on the Minimal program in place of his own. Olga had dropped out of the family pod because the auto-fill only looked at the family program.
