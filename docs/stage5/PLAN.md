# Stage 5 plan: friends, chat, parties, custom lobbies, spectating, owner panel and mod menu

Spec section 46, stage 5: "Friends, chat, parties, custom lobbies, spectating, owner panel and mod menu." Started on
2026-12-22, right after stage 4 and the new menu look, because the owner wrote: "after u are done with everything, dont
stop for anything and continue onto the next thing in the prompt".

Every spec rule for this stage is a line below with its section. A line is ticked only after it was run and checked.

## Where things live

- **Accounts** (one database): friends, requests, blocks, mutes, privacy, reports, bans, owner rights, given items,
  announcements, events, the action log.
- **Lobby** (one object, the socket every menu already keeps open): who is online, chat and its history, parties,
  custom lobbies, challenges, the live match list. It keeps a copy of each player's blocks and mutes, which Accounts
  sends it on every change, so no message or invite slips past a block.
- **Match** (one object per duel): match chat, people watching, custom rules, owner mods.

Free-plan cost: a chat message is one incoming socket message (counted 20 to 1). People watching send almost nothing.

## Build, in this order

### 1. Friends, requests, online status, blocking (sections 19, 25, 28, 29, 30, 41)
- [x] A Friends tab in the top bar with Friends, Requests, Messages, Party and Blocked; each with its loading, empty,
      error and normal state. (Clan joins in stage 9.)
- [x] Add a friend by username or by friend code; see, accept, decline and take back requests; remove a friend.
- [x] Online status and what a friend is doing; Challenge, Watch, Invite and Message from any row.
- [x] Block and unblock: no messages, requests, invites or challenges either way, their chat is hidden, and the queue
      does not pair you.
- [x] Report a player from anywhere they show, with a reason; the username always shows in reports (section 40).
- [x] Privacy: who may send friend requests, who may message, who may invite, who may watch; appear offline. Also in
      the first setup (section 27).
- [x] Head-to-head record with each friend, with streak and most played kit; weekly friends table (section 30).
- [x] Friends online on Home (section 25), with one-click Challenge and Watch (sections 19, 34).

### 2. Notifications (section 31)
- [x] Small corner cards: friend online, friend request, challenge, party and lobby invites, event starting, item
      unlocked or given. Never over the fight, held until the round ends. Each kind has a switch; Do not disturb.

### 3. Chat, reactions, reports (sections 10, 21, 28, 29, 41, 43)
- [x] Lobby, match, party, custom lobby and direct messages (team chat joins team modes in stage 6), emoji, history,
      replies. Enter opens chat in a match.
- [x] No word filter and no automatic deletion. Spam limits. Text is always shown as text, never run as code.
- [x] Mute, block and report on every message. The owner can delete a message and mute a player.
- [x] Kept 30 days, then deleted. The rules page says what is kept.
- [x] GG and quick reactions during and after a match.

### 4. Parties and custom lobbies (sections 16, 19, 28, 30)
- [x] Parties up to 6: invite, join, leave, kick, new leader, party chat, bring the party into a custom lobby.
- [x] Custom lobbies, public and private, with a 6-character code: seats, watchers, kit, map (vote, random without
      repeats, or one arena), rules, ready, host controls (kick, swap, new host, start), chat. The list of public ones
      with one-click Join.
- [x] Challenge a player directly, with your own kit, map and rules (section 30). No wagers.

### 5. Watching duels (sections 13, 19, 34)
- [x] The list of live duels; Watch from it, from a friend, a party member or a custom lobby. Follow either player or
      fly freely. Both players see how many are watching.
- [x] Watchers send nothing into the fight: the server ignores any input from them.

### 6. Owner panel (sections 28, 40, 41, 42)
- [x] Owner rights with a code kept only as a Cloudflare secret, checked on the server, few tries, bound to one account.
- [x] Players: search, ban, kick, mute, one-time password, give and take back items. Reports (players, messages,
      skins, posts, pictures). Live matches with Watch. Announcements. Events. Server numbers. Action log.
- [x] Every action is checked and logged on the server. A test tries every one of them as an ordinary player.
- Coins and ranks: they do not exist before stage 8, so giving them is hidden until then (section 44).

### 7. Mod menu (section 42, tools approved 2026-12-04 in docs/SPEC_ADDITIONS.md)
- [x] In every mode, owner only, checked by the server: search, favorites, a key per tool, saved sets, all off.
- [x] A visible owner badge for everyone while a mod is on; that match changes no ratings, records or unlocks.
- Tools that need more than two players in one match (several bots at once, swapping teams), and flags and beds, join
  the modes that bring them in stages 6 and 7.

### 8. Test, deploy, checklist
- [x] Server tests for every rule above, two-browser tests for chat, party, lobby, challenge and watching, and the
      non-owner test. Everything on the live site and in the file, then docs/stage5/CHECKLIST.md.

## How it was checked (2026-12-23)

| Part | Test |
|---|---|
| Rules on the server: friends, blocks, privacy, chat, parties, lobbies, bans, items, reports | `tests/online/social.test.ts` (15 tests) |
| Accounts, queue, full online duels, reconnect | `tests/online/online.test.ts` (11 tests) |
| Friends, chat, party, custom lobby, challenge, privacy and every corner card switch, on two real pages | `tests/screens/social.mjs` |
| A player who is not the owner tries all 22 owner actions: every one is refused | `tests/screens/owner.mjs guest` |
| Owner panel: players, reports, news and events, live duels | `tests/screens/owner.mjs` |
| Mod menu against a bot and online, badge on both screens, no record | `tests/screens/mods.mjs`, `mods-online.mjs` |
| Watching: cameras, count, nothing sent into the duel | `tests/screens/watching.mjs` |
| Bots answering chat honestly | `tests/screens/bot-chat.mjs`, `shared/test/talk.test.ts` |
| Everything fits from 1200x640 to 1920x1080, with a long name and the owner button | `tests/screens/fit.mjs` |

## Choices (where the spec gives no number)

| What | Choice |
|---|---|
| Message length | 200 letters |
| Spam limit | 5 messages in 6 seconds, then a short wait that is shown |
| Most friends | 200 |
| Friend code | 8 letters and numbers, two groups of four, can be renewed |
| Rules of a custom duel | first to 1, 2, 3 or 5; damage, knockback, gravity and speed in three steps each; same start for both |
| Custom rules and records | a duel with changed damage, knockback, gravity or speed counts for nobody's record |
| Watching | everyone, friends only or nobody; the owner always |
| A ban | the owner picks 1 hour, 1 day, 7 days, 30 days or for good, and writes why; the player reads both |
