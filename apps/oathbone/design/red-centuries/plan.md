# The Red Centuries: a 5v5 lane game in the world of Oathbone

The plan of the game itself. Built so far, in plain blocks (`src/centuries`): steps 1 to 4 of section 10, all twenty-five heroes and forty items among them, in plain blocks. Play it at
`/centuries.html` (`npm run dev -w oathbone`), online with `npm run centuries -w oathbone`. The heroes are in [heroes.md](heroes.md), the items in [items.md](items.md).
"The Red Centuries" is what the long war is called in the story; it is a working name for the mode.

The game is **Oathbone** and its demons are the **Dreadmourn** (both chosen 30 December). In this mode the four bones that are carried home are the
oathbones of the story, so the game's name is what a match is fought over.

## 1. The game in one page

Two teams of five fight over a dead battlefield. Three lanes, a jungle between them, a core in each base. Destroy the enemy core to win.

**What makes it ours:** the dead do not stay down, and everything the map offers has a price.

- **At night the dead walk.** Whoever killed most since the last night has the dead coming for them.
- **At dawn an Oathbone wakes.** Its guardian is a puzzle, not a sack of health, and the bone has to be carried home on foot.
- **Late, the Last Door opens.** It wants a life. Somebody on your team has to choose to walk in.

| Fact      | Value                                                            |
| --------- | ---------------------------------------------------------------- |
| Teams     | 5 against 5, bots fill empty places                              |
| Length    | 25 to 35 minutes; nearly all should end by 33                    |
| Heroes    | 25, each once per team                                           |
| Abilities | A passive, three basics (Q, W, E) and an ultimate (R)            |
| Top level | 15. Basics have 4 ranks, the ultimate 3 (at levels 5, 10 and 15) |
| Items     | 40 in the pool, 6 slots, and one more slot for wards and potions |
| Ranked    | No. Casual only                                                  |

### What comes from where

| From LoL                                  | From Dota                                    | Our own                               |
| ----------------------------------------- | -------------------------------------------- | ------------------------------------- |
| Aimed abilities with short cooldowns      | Ultimates that turn a whole fight            | The dead march at night               |
| A passive for every hero                  | Items you use, not only wear                 | Oathbones you carry home              |
| Tall grass to hide in, going home at will | Day and night, with less sight at night      | A boss that walks and swallows heroes |
| A clear jungle with two strong camps      | Buying yourself back, once a match           | A door that wants one of you          |
| No gold lost when you die                 | High ground, and trees that can be destroyed | A last night that does not end        |

**Left out on purpose:** killing your own minions to deny them, couriers, runes to set up before a match, hero bans.
Each adds things to learn or slows the start.

## 2. The clock

One rule players can remember: **the dead at night, the bones at dawn.** A day lasts 4 minutes, a night 2.

| Time      | What happens                                                   |
| --------- | -------------------------------------------------------------- |
| 0:00      | Buy, walk out                                                  |
| 0:30      | First minions, then every 40 seconds                           |
| 1:15      | Jungle camps wake                                              |
| **4:00**  | First night. A small Dead March, so everybody learns it        |
| **6:00**  | Dawn. First Oathbone                                           |
| **10:00** | Night. Dead March, and the Gaol walks for the first time       |
| **12:00** | Dawn. Second Oathbone. The protection of the outer towers ends |
| **16:00** | Night. Dead March, the Gaol                                    |
| **18:00** | Dawn. Third Oathbone                                           |
| **20:00** | Buying yourself back becomes possible, once a match            |
| **22:00** | Night. Dead March, the Gaol                                    |
| **24:00** | Dawn. Fourth and last Oathbone                                 |
| **26:00** | The Last Door opens                                            |
| **28:00** | **The Long Night.** It does not end                            |
| **30:00** | The Last Door opens a second and last time                     |

### What keeps it fast

- First ultimate around minute 4, full level around minute 24.
- Little stands in the way: three towers in each lane (one near the river, one halfway, one at the base's mouth), then its gatehouse, then the core with two towers of its own.
- Coming back to life takes 6 seconds at level 1 and 40 at level 15.
- Going home takes 6 seconds, and you leave the base at a run until you reach your first tower.
- Gold comes by itself: about 3 a second. A carry has a full set around minute 27.
- A team that is behind catches up by ending streaks and defending against the dead. Nobody gets gold for nothing.

### The Long Night (from 28:00)

- The dead march on **both** bases, every 90 seconds, a little stronger each time.
- Towers and gatehouses lose a tenth of their armor each minute.
- Nobody can buy themselves back.

It is there so that no match drags on. It must never decide a match before 33:00 by itself.

## 3. The map: the Tithefield

A square of 144 by 144 cells, walled bases in opposite corners, a river across the middle. The jungle is open ground with islands of rock in it, and paths that wind between them (after the owner's pictures, 2 January 2027).
The size gets settled with plain blocks before anything is made pretty.

- **Three lanes:** the Salt Road (top), the Gallows Road (middle), the Ash Road (bottom).
- **The river:** half dry, with bodies in it. Two pits: one toward the top, one toward the bottom.
- **The middle of the river:** open ground. The Last Door comes up there late in the match, and nothing stands there before it.
- **Tall grass:** in the river, by the pits and at every way into the jungle.
- **High ground:** the bases, and a ridge over each pit. From below you cannot see up.
- **Through the fog:** what stands (towers, gatehouses, cores, shops) is always seen by both sides. Heroes, minions and beasts are not.
- **Trees:** can be burnt and felled by some abilities, and grow back after 2 minutes.
- **It changes:** the ground dies through the match. Grass and leaves at the start; bare, black and foggy by the Long Night. V12 has this already (the Withering).

### The two sides

| Side             | Light             | Minions: front, shooter, siege       | Big one, once a gatehouse is broken |
| ---------------- | ----------------- | ------------------------------------ | ----------------------------------- |
| **The Sworn**    | warm lantern gold | Shoalguard, Barbcaster, Conchbreaker | Clawtide                            |
| **The Forsworn** | cold pale blue    | Gustcleaver, Kitelancer, Boltwain    | Thunderram                          |

Both sides' minions have exactly the same numbers. Your own team is always shown in one color and the enemy in another, whichever side you are on.
Heroes of any people can be on either side.

A wave is 3 in front and 3 shooters, with a siege one in every third wave.

## 4. The jungle

Five camps a side, the same on both, back 100 seconds after they fall.

**The traders:** four stalls, two in each half, each behind two guards. With both guards down either side may buy there, until the guards are due back 100 seconds later. They sell what one uses up: healing, mana, speed, a shield, strength, a few seconds unseen, a look at a far place (`traders.ts`).

| Camp                 | Who                | For killing it                                                                      |
| -------------------- | ------------------ | ----------------------------------------------------------------------------------- |
| **The Lamp Hermit**  | One Lampkeeper     | **Lamplight**, 90 seconds: mana comes back fast, abilities are ready a tenth sooner |
| **The Gate-Eater**   | One Goreram        | **Marrow**, 90 seconds: your attacks burn and slow                                  |
| **The Choir**        | One Painchoir      | Most gold and experience. Screams: step out of its circle                           |
| **The Kiln Nest**    | Three Embermaws    | Good for heroes who hit many at once                                                |
| **The Hanging Wood** | Four Gloomstitches | They come from behind. Good for quick heroes                                        |

**In the river:** two **Gravediggers** (Marrowhands). They run from you. Killing one shows your team the river around that pit for 60 seconds.

Lamplight and Marrow pass to whoever kills the hero that has them.

## 5. The objectives

Four kinds. No two are fought the same way, and none is won by standing still and hitting it.

### 5.1 The Dead March (every night)

Everybody who dies leaves a body: minions, monsters and heroes. At nightfall the dead of that day get up in the lane where most of them lie, and walk
**against the team that killed more of them there.**

- Its size follows the number of dead, up to a limit of about two large waves.
- It always hits towers softly: a march alone can take at most a third of one tower's health.
- Every one put down pays its gold to whoever defends, so being marched on is a danger and an income.
- The minimap shows from minute 3 which lane is filling up, and against whom.

**Why it is good:** the winning team has to come home and defend, which gives the losing team a window. Nobody is given free gold.
A clever team can also end a day with fewer kills in a lane on purpose.

### 5.2 The four Oathbones (every dawn)

One wakes at each dawn, in one of the two pits, in random order. Both teams see which one and where 60 seconds before.

Each guardian has a trick. Hitting it without knowing the trick takes about four times as long.

| Oathbone       | Guardian    | The fight                                                                                                                                                                                                                                | What your team keeps for the match                                |
| -------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| **Salt Bone**  | Harborshell | **The tide.** Every 12 seconds the pit floods and drags everybody toward deep water; get up on the wrecks. It closes its shell while the lantern on its back burns: one of you has to climb the wreck behind it and put the lantern out. | A shield out of fights: a tenth of your health                    |
| **Ember Bone** | Kilnback    | **The heat.** Every hit makes it hotter, and at the top it bursts and heals itself. Lead it into the river at the right moment: it cracks, and takes triple damage for 6 seconds.                                                        | Your attacks and abilities burn towers and buildings              |
| **Storm Bone** | Stormroc    | **The sky.** It flies out of reach. It marks one hero with lightning: stand by one of three iron masts when it strikes, and it is pulled down for 8 seconds. A mast works once.                                                          | Faster on foot out of fights                                      |
| **Dusk Bone**  | Gloomstag   | **The dark.** The pit goes black, and there are three of it. Only one throws a shadow. Somebody must carry the lamp close enough to see which; the one with the lamp cannot attack.                                                      | You see at night as you do by day, and grass hides you 1 s longer |

**Then carry it home.** When the guardian falls, the bone lies in the pit. One hero takes it up and walks it to the altar behind their first tower.

- The carrier is seen by everybody, walks a sixth slower and cannot dash, jump or be carried by magic.
- If the carrier falls, the bone drops. Either team can take it.
- After 60 seconds on the ground it crumbles, and nobody gets it.

So the fight is often after the fight, and stealing it takes a chase, not one lucky hit.

### 5.3 The Gaol (nights, from 10:00)

A **Dreadhulk**, as tall as a tower: a prison that walks. It comes up from the river at one end 20 seconds after nightfall, walks its whole length, and goes under at dawn.
You fight it on the move, across all three lanes, in the dark.

- Every 15 seconds it **swallows the hero nearest to it.** Behind its ribs you cannot be hurt by the other team, and you can hit its heart for double damage, but its fire burns you.
- Your team can break its ribs from outside to get you out. After 6 seconds it spits you out, badly hurt.
- If both teams have somebody inside, they fight in there.
- It hits whoever is closest, so it can be led into the other team.

**For killing it: the Keys.** For 2 and a half minutes a freed giant walks with your wave in every lane, and your team is mended to three quarters.

### 5.4 The Last Door (26:00 and 30:00)

Three burning arches come up in the middle of the river for 90 seconds.

1. **Open it.** Stand in its circle for 12 seconds without an enemy in it. Each Oathbone your team brought home takes 2 seconds off.
2. **Pay.** A hero of the team has 8 seconds to walk in, freely. That hero is gone for 60 seconds, and cannot buy themselves back.
3. **Get what was paid for.** The Host comes out: a giant of the dead for the lane you choose, which only heroes and two towers together can stop.
   For 60 seconds, the four who are left are hurt a fifth less.

If nobody walks in, the door closes. The team gets nothing, and everybody saw it.

**Why it is good:** it ends matches, it asks a real question of a team (who, and is it worth fighting four against five?), and it is exactly the story of Oathbone.

## 6. Rules that keep fights fair

- **Holds are short.** The campaign's 3-second stuns become 0.75 to 1.5 seconds on heroes. A second hold within 4 seconds lasts half.
- **Nobody is taken over.** Abilities that steal units work on minions and monsters. On heroes they do something else ([heroes.md](heroes.md)).
- **Summons are few.** At most 6 for one hero, so that fights stay readable.
- **Every aimed ability shows** its width before it lands, in the enemy's color, on the ground.
- **Cooldowns:** basics 4 to 14 seconds. Ultimates 90, 75 and 60 seconds by rank.
- **What the peoples can do in the campaign** (shells, heat, the herd, the veil, raising the dead) is off here. What was good about it went into the heroes' passives.
- **Kills:** 300 gold, half of that shared by those who helped. More for ending a streak, up to 700.

### Vows

Each player picks one vow before the match: one more button (D), with a long cooldown.

| Vow        | What it does                                           |
| ---------- | ------------------------------------------------------ |
| **Slip**   | A short jump the way you point, over thin walls        |
| **Mend**   | Heals you and one ally near                            |
| **Claim**  | Heavy damage to a monster or minion. For the jungle    |
| **Fetch**  | After 3 seconds, you stand at one of your towers       |
| **Hobble** | One enemy hero is slower and hits softer for 3 seconds |
| **Unbind** | Takes off everything that holds or slows you           |

## 7. The screen in a match

The campaign's bottom panel goes completely: no command grid, no unit portrait box, no selection panel, no worker buttons, no supply.

```
 kills and towers      SWORN 12   [ 14:32 · night in 1:28 ]   9 FORSWORN        kill messages
 of your team                                                                   (fade after 5 s)
 (5 small faces)




                                    ( the fight )




 gold · shop key          [P] [Q] [W] [E] [R]   [D]   [1][2][3][4][5][6] [ward]        minimap
                          ====== health ======  ====== mana ======
```

- **One low bar in the middle.** Health and mana, five abilities, the vow, six items, the ward. About a third of the screen wide, no frame around it.
- **The health bar carries your shield, and what you just lost.** Your level is a number at its left end.
- **Gold** is one number at the left. Click it or press P for the shop.
- **The clock** says the time and what comes next: "night in 1:28", "Salt Bone, top pit, 0:40".
- **The minimap** at the right (left, if you like that better). It shows where the dead are piling up.
- **Your team:** five small faces at the top left, with health and whether the ultimate is ready.
- **Hold Tab:** everybody's score, items and levels. **Hold C:** your own numbers.
- **Click an enemy:** a small plate at the top left with health, items and level. Nothing else opens.
- **Learning an ability:** a small arrow over each one you can raise. Ctrl and the letter does it.

**Controls:** right click moves and attacks. Q, W, E, R, D cast at once where you point (a setting changes that to aim first). A and click attacks on the way. S stops.
B goes home. 1 to 6 for items, T for the ward or potion. Space centers on you, Y locks the camera to you. Alt and click pings.

**The shop:** opens over the left half. Six suggested items for your hero first, then all 40 on one page with no scrolling. Click a big item and its parts are bought in order.


### Practice

In the Play menu, or `centuries.html?practice`: the whole field with nobody on it but the player, who begins at level 6. A panel at the left asks for
everything else (`src/centuries/practice.ts`, `look/practice.tsx`): any hero, level and vow on the spot, gold, no cooldowns, free mana, no harm, minions,
night, slow motion, and somebody to try it on: dummies that cannot be beaten and heal after 3 seconds, or heroes of either side who stand still or fight.
It also says what the last blows came to. Every button is a debug command, and is refused in a match.

## 8. The client

Dark and quiet. Everything is a real place from the game, but every button is where people expect one, and nothing takes longer than a second to open.

### 8.1 First screen

The Tithefield at night, in the rain, seen from the ground. The hero you played last stands with their back to you, looking at the Last Door.
**Play, Heroes, Armory** (the items) and **Settings**, cut in iron at the left. Friends at the right. The clock of the map runs behind it: the sky goes from dusk to dawn.

### 8.2 Finding a match

Play, then: **Match** (5v5), **Against bots**, or **Own room** with a code for friends. While you wait, the bell over the field tolls. When a match is found everything goes dark,
one deep toll, and one button: **Swear in**. Ten candles show who has.

If 60 seconds pass, bots fill the empty places. With few players in the beginning this is what makes it playable at all.

### 8.3 Choosing heroes: the Vigil

Your five stand in a ruined chapel, in the dark. In front of each is an unlit brazier.

1. **Pick (45 seconds, everybody at once).** 25 faces in a low strip at the bottom, filtered by role. Point at one, and that hero steps out of the dark to your brazier, turns to you and does their own gesture.
2. **Swear.** Your brazier lights, the hero draws their weapon, and their line is spoken. Others on your team can no longer take that hero.
3. **The vow and the look** are chosen beside the hero while the rest decide.
4. **The other side (5 seconds).** The far wall falls away: five shapes stand there in cold light, and their faces are lit one after another.
5. **Fade into the match.** The map loads behind all of this, so there is no loading screen, or only a short one.

- Your team's five are always on screen, in full figure, so you see your team come together.
- If both teams pick the same hero, both may play it. Within a team, only once.
- No bans: with 25 heroes they would take too much away.

### 8.4 Heroes: the gallery

One hero. Nothing else: no wall, no trees, no room.

- **Black all round.** One hard light from straight above. Brows, shoulders and hands are lit; eyes and everything under the chin are in shadow.
  A little dust or rain falls through the light. The floor is wet black stone that shows a faint reflection, and ends in the dark.
- **The hero moves:** breathes, looks up at you once in a while, and their cloth and hair move.
- **Turn it** by dragging, **zoom** with the wheel. The camera never goes into the model.
- **Next and previous:** two arrows at the edges. The light goes out and comes on over the next one, in under half a second. The neighbors are always loaded ahead.
- **25 small faces** along the bottom, with a filter by role. They fade when you do not move the mouse.

**On the right, four sections.** One is open at a time, the others are a single line.

| Section        | Closed                   | Open                                                                                                           |
| -------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------- |
| **Type**       | "Tank · Top · Hard"      | Role, best place, how hard to play, three bars (damage, toughness, control), who is good with and against them |
| **Abilities**  | Five icons               | The five with what they do. Point at one and **the hero does it, there in the light, with its effects**        |
| **Base stats** | "620 health · 58 attack" | All numbers at level 1 and at 15, with a slider for the levels between                                         |
| **Lore**       | The first sentence       | The whole story, and one spoken line                                                                           |

It opens on **Type**, so nothing hides the hero at first.

### 8.5 After a match

The core falls in slow motion, then the field at dawn with everybody who lies there. Your team stands in front of it, best player a step ahead.
Score, damage, gold over time, and one button: **Again**.

## 9. What is there, and what has to be made

| Part                 | Already there                                                        | To make                                                                          |
| -------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Heroes               | 25 finished models with animations; 52 of 125 abilities, to be tuned | 73 abilities, with effects, sounds and icons; some new animations                |
| Lanes, towers, waves | In V12                                                               | The map, our numbers                                                             |
| Jungle               | Camps, coming back, holding their ground                             | Passing Lamplight and Marrow on, the Gravedigger                                 |
| Dead March           | Raising the dead, day and night                                      | Counting the dead by lane, the march and its limits                              |
| Oathbones            | The four guardians' models                                           | Four fights, carrying a bone, altars                                             |
| The Gaol             | The Dreadhulk's model                                                | Walking its road, swallowing heroes                                              |
| The Last Door        | The Door is in the campaign's script, not built                      | All of it                                                                        |
| Items                | Shop, recipes, items you use                                         | Our 40, with icons                                                               |
| Screen in a match    | V12 lets every part be taken out or replaced                         | The new bar, shop, score, pings                                                  |
| Client               | Menu stage, turning and zooming, camera that stays out of models     | First screen, the Vigil, the gallery, the end                                    |
| Playing online       | Game server, rooms, matchmaking, coming back after a drop            | Hono server for names, friends, rooms and history; testing with ten real players |
| Bots                 | A computer player for lanes                                          | Teaching it 25 heroes, the items and the objectives                              |

### The server, in short

- **Hono** does accounts (or a guest name), friends, rooms, the queue, the Vigil and match history, and hands out a ticket for each match.
- **V12's game server** runs the matches and checks the ticket. The server decides everything; pages only send what the player wants.
- Each match in a process of its own, so one that goes wrong takes no other with it.

### Size of the download

The game's models and sounds are over 600 MB today. This mode has a page of its own, and must load only what a match needs:

- first screen: under 25 MB
- a match: under 120 MB, loaded during the Vigil, the ten chosen heroes first

## 10. Order of work

1. **One lane in plain blocks.** Four heroes with all abilities (Orsen, Ilka, Torrun, Sylie), 10 items, the new bottom bar, 1v1 online. **Stop and see: does it feel good at 80 ms?**
2. **The whole map in plain blocks.** Three lanes, jungle, day and night, bots. **Stop and see: do matches end between 25 and 35 minutes?** Bots can play a hundred of them.
3. **The Dead March, the Oathbones, the Gaol, the Last Door.** One after another, each fun by itself before the next.
4. **All 25 heroes and 40 items.** In groups of five heroes, one for each place.
5. **The Tithefield made beautiful,** dying through the match.
6. **The client:** gallery, first screen, the Vigil, the end.
7. **Accounts, friends, history,** and a server in the open.
8. **Balance** with real players.

Steps 1 to 6 are built (2027-01-01). Step 7 and 8 are open.

## 11. Main risks

| Risk                                        | What we do about it                                                                               |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Your hero answers late on a slow connection | Built 2027-01-01: the page moves your own hero at once and the server corrects it                 |
| Too much happening for new players          | One clock, one line that says what comes next. The first night is small. Bots to practice against |
| The dead march feels like a punishment      | It pays gold, is limited, and can be seen coming a minute ahead                                   |
| Nobody ever pays the Door                   | Its reward gets raised until about half of the opened doors are paid                              |
| Dark heroes on a dark map cannot be seen    | Light from behind and a colored edge for both teams, as the campaign has since December           |
| Ten players and their effects are too slow  | At most 6 summons a hero; measured with ten heroes fighting in step 3                             |
| Too few players for a queue                 | Bots after 60 seconds, rooms with a code                                                          |
