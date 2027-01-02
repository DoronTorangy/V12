# The 40 items

10 parts, 4 boots, 4 to use up, 22 great items. **Every great item is made of exactly two parts,** so nobody has to study a tree.
Six slots, and one more for what is used up. Prices are a first guess: a full set (boots and five great items) is about 14,000 gold, which a carry has around minute 27.

**Use** marks the eight that have a button of their own. Those are the ones that change what a hero can do, as in Dota; the rest are worn, as in LoL.

## Who a hero is decides what they make of an item

Nothing is forbidden, but a mender with a headsman's axe is still a mender. Every hero has a trade (`src/centuries/trades.ts`), and makes this much of what an item
gives:

| Trade                       | Attack, attack speed, hard hits, healing by attacks | Magic power  |
| --------------------------- | --------------------------------------------------- | ------------ |
| Fighter, marksman, assassin | All of it                                           | All of it    |
| Mage                        | Half                                                | All of it    |
| Tank                        | Seven tenths                                        | Seven tenths |
| Support                     | Half                                                | All of it    |

Health, armor, magic resist, speed and sooner abilities are worth the same to everybody. A **support** gets more out of every item for the team: each makes their heals
and shields 6% stronger and their abilities 4% sooner.

The shop shows the numbers as they are for your hero, what the item gives others struck out beside them, and one line that says why.

Measured by `scripts/itemTable.ts` (plain attacks and all abilities, against 80 armor and 50 magic resist, at levels 6, 11 and 15): a support in five attack items does
about a third of what a marksman does with the same, 43% at the most. Mages do 35% to 56%; Vaela and Mother Rend do more, up to 70%, by their own abilities.

## Parts

| #   | Item             | Gold | Gives                              |
| --- | ---------------- | ---- | ---------------------------------- |
| 1   | **Rust Blade**   | 400  | 12 attack                          |
| 2   | **Quickstring**  | 400  | 15% attack speed                   |
| 3   | **Barbed Point** | 600  | 12% chance to hit twice as hard    |
| 4   | **Leech Tooth**  | 700  | 8% of your attacks heals you       |
| 5   | **Cinder Rod**   | 500  | 25 magic power                     |
| 6   | **Grave Candle** | 400  | 200 mana, and it comes back faster |
| 7   | **Black Sand**   | 500  | Abilities ready 8% sooner          |
| 8   | **Ox Heart**     | 500  | 200 health                         |
| 9   | **Nail Coat**    | 400  | 18 armor                           |
| 10  | **Moth Cloak**   | 400  | 20 magic resist                    |

## Boots

One pair at a time. The three good ones are made from Worn Boots.

| #   | Item                | Gold | Gives                                                                   |
| --- | ------------------- | ---- | ----------------------------------------------------------------------- |
| 11  | **Worn Boots**      | 300  | A little faster                                                         |
| 12  | **Herder's Boots**  | 1000 | Fast, and much faster outside of fights                                 |
| 13  | **Shod Boots**      | 1000 | Fast, 20 armor, and holds on you last a fifth less                      |
| 14  | **Hangman's Boots** | 1000 | Fast, 20% attack speed or 10% sooner abilities: you choose when you buy |

## To use up

| #   | Item             | Gold | Does                                                                                           |
| --- | ---------------- | ---- | ---------------------------------------------------------------------------------------------- |
| 15  | **Blood Bread**  | 50   | Heals over 10 seconds, stops when you are hit by a hero                                        |
| 16  | **Watch Candle** | 50   | A ward: sees around it for 2 minutes. Two standing for each player                             |
| 17  | **Blind Dust**   | 75   | Shows what is hidden near you for 8 seconds, and puts out enemy candles                        |
| 18  | **Oathwine**     | 500  | From level 10: for 3 minutes a tenth stronger, larger, and mended when you kill. One at a time |

## Great items for those who attack

| #   | Item                | Made of                   | Gold | Gives, and what only it does                                                                                                                                                         |
| --- | ------------------- | ------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 19  | **Kingsplitter**    | Rust Blade, Barbed Point  | 3000 | 50 attack, 20% chance to hit twice as hard. Those hits hurt a third more and **go on through**: half of them lands on everybody in a line behind                                     |
| 20  | **Gallows Rope**    | Rust Blade, Leech Tooth   | 2800 | 40 attack, 12% healing. Under 30% health the rope pulls tight, once a minute: a shield, and **whoever is near trips** and is slow                                                    |
| 21  | **Ninefold String** | Quickstring, Barbed Point | 2700 | 35% attack speed, 20% chance to hit twice as hard. Every third attack strikes two more near                                                                                          |
| 22  | **Marrow Saw**      | Quickstring, Rust Blade   | 2700 | 25 attack, 30% attack speed. Every attack takes 5% of the health its target has right now (a support's or a mage's half of that)                                                     |
| 23  | **Throatcutter**    | Rust Blade, Black Sand    | 2600 | 45 attack, 15% sooner abilities. After an ability the next attack is harder, and that enemy heals 40% less for 3 seconds                                                             |
| 24  | **Nightglass**      | Barbed Point, Black Sand  | 2700 | 35 attack, 15% sooner abilities. **Use:** unseen and faster for 2 seconds; the first strike out of it is harder. 60 s, and **ready again when you bring a hero down**                |
| 25  | **Siege Nail**      | Quickstring, Nail Coat    | 2500 | 30% attack speed, 30 armor. Each attack drives in a nail that takes 3% of their armor, up to five; **the fifth pins them** for 0.8 s, once every 10 s. A quarter more against towers |

## Great items for magic

| #   | Item                  | Made of                  | Gold | Gives, and what only it does                                                                                                                            |
| --- | --------------------- | ------------------------ | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 26  | **Drowned Crown**     | Cinder Rod, Cinder Rod   | 3200 | 90 magic power, and a quarter more of all you have. **Whoever you bring down goes up in a wave** that hurts every enemy round them, once every 6 s      |
| 27  | **Pyre Lens**         | Cinder Rod, Ox Heart     | 2600 | 60 magic power, 250 health. Whom your abilities hit burns for 3 seconds. The burning lights nothing by itself                                           |
| 28  | **Echo Skull**        | Cinder Rod, Black Sand   | 2700 | 60 magic power, 15% sooner abilities. Every 10 seconds, the first ability that hits hits a second time, half as hard. Only abilities, not what items do |
| 29  | **Blackwater Phial**  | Cinder Rod, Grave Candle | 2600 | 65 magic power, 300 mana. Whom your abilities hit **drips with black water** for 4 seconds: a third of their magic resist is gone, for your whole side  |
| 30  | **Stopped Hourglass** | Cinder Rod, Nail Coat    | 2600 | 55 magic power, 35 armor. **Use:** for 2 seconds nothing can touch you, and you can do nothing. 90 s                                                    |

## Great items for those in front

| #   | Item            | Made of               | Gold | Gives, and what only it does                                                                                                                                                         |
| --- | --------------- | --------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 31  | **Gravebell**   | Ox Heart, Nail Coat   | 2600 | 350 health, 40 armor. When a hero hurts you **it tolls**, every 6 s at most: enemies near attack a third slower and walk slower for 2.5 s                                            |
| 32  | **Thornhide**   | Nail Coat, Nail Coat  | 2300 | 75 armor. Who attacks you is hurt, and heals 40% less for 3 seconds                                                                                                                  |
| 33  | **Moth Shroud** | Moth Cloak, Ox Heart  | 2600 | 350 health, 45 magic resist. Stops one ability, every 30 seconds                                                                                                                     |
| 34  | **Skipstone**   | Ox Heart, Black Sand  | 2600 | 300 health, 10% sooner abilities. **Use:** you are over there. Not within 3 seconds of being hurt by a hero. 16 s                                                                    |
| 35  | **Chainwinder** | Nail Coat, Black Sand | 2500 | 40 armor, 15% sooner abilities. **Use:** a chain to an enemy hero for 3 seconds: no dash, no jump, no going home. **Who is still within 7 cells as it ends is dragged to you.** 45 s |

## Great items for the team

| #   | Item                 | Made of                  | Gold | Gives, and what only it does                                                                                                                                                                    |
| --- | -------------------- | ------------------------ | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 36  | **Drowned Lantern**  | Grave Candle, Ox Heart   | 2000 | 250 health, mana. Your candles see farther. **Use:** lights up a far place for 5 seconds, hidden enemies too. 60 s                                                                              |
| 37  | **Mercy Needle**     | Grave Candle, Black Sand | 2200 | 40 magic power, 15% sooner abilities. Your heals and shields are a fifth stronger, and every 3 seconds one of them **pulls a thread on**: whoever else near is worst off heals for half as much |
| 38  | **Horn of the Herd** | Ox Heart, Quickstring    | 2200 | 250 health, 10% sooner abilities. **Use:** all allies near are much faster for 3 seconds, and **the next attack of each rams**: hard, and it slows. 60 s                                        |
| 39  | **Oathlink**         | Nail Coat, Grave Candle  | 2200 | 30 armor, 200 health. **Use:** you **swing to an ally's side**, and for 6 seconds a third of what hurts them goes to you. 40 s                                                                  |
| 40  | **Stitched Shroud**  | Moth Cloak, Grave Candle | 2200 | 40 magic resist, 200 health. **Use:** takes everything bad off an ally, and shields them. 90 s                                                                                                  |

## From the traders in the jungle

Seven things that only the traders sell, each used up in one go.

| Item             | Does                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------ |
| **Red Phial**    | Heals 300 over 6 seconds, in a fight as well                                               |
| **Deep Phial**   | 250 mana over 6 seconds                                                                    |
| **Harefoot Oil** | 30% faster for 8 seconds                                                                   |
| **Bark Draught** | A shield of 12% of your health for 8 seconds, and 20 armor and magic resist                |
| **Whet Oil**     | For 40 seconds you hurt heroes **under half their health** a fifth more                    |
| **Nightsalve**   | Unseen for 6 seconds, until you attack or use an ability                                   |
| **Caged Crow**   | Let out **at an enemy hero**: it circles over them for 15 seconds, and your side sees them |

## How they answer each other

| Against                               | Buy                                       |
| ------------------------------------- | ----------------------------------------- |
| Someone who heals a lot               | Throatcutter, Thornhide                   |
| Someone who dives onto your back line | Stopped Hourglass, Chainwinder, Gravebell |
| Someone with one deadly ability       | Moth Shroud, Stitched Shroud, Oathlink    |
| A tank nobody can kill                | Marrow Saw, Siege Nail, Blackwater Phial  |
| Many standing in one another's way    | Kingsplitter, Drowned Crown               |
| Someone who always gets away          | Chainwinder, Siege Nail, Caged Crow       |
| A team that hides                     | Blind Dust, Drowned Lantern               |
| A team that stands behind its towers  | Siege Nail, the Ember Bone                |

## What a hero is told to buy

Two ways for each, in the shop and for the computers (`src/centuries/brain/buying.ts`): by their trade, and for some their own. Fighters can go in among them instead of
only hitting harder (Gallows Rope, Siege Nail, Skipstone, Gravebell), assassins hunt one after another (Nightglass, Skipstone), supports who heal start with the Needle,
and those who start fights with the Horn.

**To check in play:** every item is bought in at least 1 of 20 matches by somebody it helps to win, and no item in more than half. Not counted again since these changes.
