# Stage 5 test checklist

Game: https://pvpcraft2-final.trybanme.workers.dev or https://pvpcraft2.pages.dev (use Chrome). The game file on GitHub
is the same game in one file. Most of this needs a second player: a friend, or a second account in a private window.
This list is for you to try; docs/stage5/PLAN.md says how each part was checked.

## 1. Friends
- [ ] **Friends** at the top. Type a friend's username or friend code and press Enter: a card pops up on their screen.
- [ ] They accept. You see them online, with what they are doing, and **Challenge**, **Watch**, **Message**, **Invite**.
- [ ] Click their name: their card, with your record against each other.
- [ ] Block someone, then look under **Blocked**. They can not write, ask, invite or challenge you any more.
- [ ] Settings, Friends and chat: choose who may ask, write, invite and watch, or appear offline.

## 2. Chat
- [ ] Press **T** in the menus: the lobby chat slides in. Send an emoji, answer a message.
- [ ] Friends, **Messages**: write to one friend. The number on the tab goes away once you read it.
- [ ] In a duel press **Enter** to write to your opponent; send **GG** or a quick reaction.
- [ ] Ask a bot "are you a bot?" in a bot duel. It always tells the truth.

## 3. Parties and custom lobbies
- [ ] Friends, **Party**: invite a friend, chat, make them the leader.
- [ ] Home, **Custom Lobby**, **Create**: pick kit, arena and rules. Give the 6-letter code to a friend, or leave it
      open so anyone can Join from the list.
- [ ] Both press ready, then **START**. A third player can watch from the lobby.

## 4. Watching
- [ ] Home or Friends: **Watch** a duel that is on. Follow either player or fly around freely.
- [ ] The two players see how many people are watching.

## 5. The owner panel (only you)
Do this once, in your own terminal, so nobody but you ever sees the code:
1. Open the game's `server` folder and run `npx wrangler secret put OWNER_CODE`.
2. Type a code of at least 8 letters or numbers that you use nowhere else, and press Enter.
3. In the game: Settings, **Account**, **Enter the owner code**.

- [ ] A crown button shows at the top: the owner panel. Look through Players, Reports, Live duels, News and events,
      Numbers, Mod menu and Action log.
- [ ] Announce something: every player online gets a card.
- [ ] Give a friend an item, then take it back.
- [ ] Everything you did stands in the **Action log**.

## 6. The mod menu (only you)
- [ ] In any duel press the **right Shift** key. Search "fly", switch it on, and star the tools you like.
- [ ] Give a tool its own key, save a set, then **All off**.
- [ ] The other player sees the owner badge while a mod is on, and that duel counts for nobody's record.

## Tell me
- Which mod menu tool is missing. These wait for the modes they need: several bots at once, swapping teams, more time,
  sudden death, a shrinking arena, jump pads on and off, flags, beds and pickups, coins and ranks.
- Which card, sound or button annoys you.
