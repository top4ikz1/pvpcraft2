# Connection (2026-12-15, network version 7)

Your words: "fix the bug where u like start bugging in one place like freeze and u bug" and "we get like 80-100 ping
on our shitty network so optimize as much as u can". Not live yet.

## What was wrong

The server takes one input per player every tick (20 a second). Inputs arrive two at a time over the network, a
little early or late. When more than three were waiting (after a short freeze of the connection), the server threw
the oldest away. It had already moved you with your last keys during the freeze, then dropped most of what you
really did: you were snapped across the map, and your screen corrected again and again.

## What it does now

- **Jitter buffer** (`shared/src/net/inputs.ts`): late inputs are stood in for with your last keys for 100 ms, then
  with the movement keys let go. Nothing is thrown away: a burst after a freeze is caught up as extra movement steps
  (`Duel.catchUp`), and the buffer shrinks again on a steady connection.
- **Undoing the guess** (`shared/src/net/feed.ts`): when the real inputs arrive, the stood-in steps are undone if
  nothing touched you meanwhile, and the real ones are played. Snapshots that still hold a guess are marked, and your
  screen keeps its own prediction instead of jumping there and back.
- **The other player** is drawn with a delay that follows your connection's jitter (70 to 200 ms), and moved on along
  their last movement for up to 3 ticks when a snapshot is late.
- **Movement is sent the moment your keys change**, not with the next batch.
- **Hits** are checked against up to 300 ms of history (was 200), for players at 80-100 ms with jitter.
- **Pings:** each player's ping is sent to the other; the HUD and the Tab scoreboard show it.

## Measured

`shared/test/netcode.test.ts` simulates a 45 ms link with jitter and freezes of 300 to 600 ms every 5 s, and counts
how often your own position on your screen is corrected:

| Connection | Before | Now |
|---|---|---|
| Steady | 0 | 0 |
| Jitter 100 ms | more than 30 | 0 |
| Jitter 150 ms | more than 30 | 0 |
| Freezes | more than 2 at the worst freeze | 0 |

Across the runs, the old code needed 27 to 137 corrections.

The online tests (two bot clients over real sockets on the dev server, a full first-to-3 duel) pass.
