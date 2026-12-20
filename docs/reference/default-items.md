<!-- Made by scripts/docsReference.mjs from the engine’s data: do not edit, run `node scripts/docsReference.mjs` -->

# The default items

The engine’s item tree (`defaultItemSet`, 50 items), as a game takes it with `useDefaults` ([The default set](/items/default-set)). Prices are in gold; a recipe’s price is for all of it, and the parts the buyer carries are taken off ([Items](/items/)). Tags are what a shop filters by and a search finds by ([Tags](/items/tags)); “suits” are the callings the shop suggests it for, never a lock ([Callings](/heroes/callings)).

## The tags

| Tag | Shown as | What it means | A shop filter |
| --- | --- | --- | --- |
| `'attack'` | Attack | Attack damage | yes |
| `'attack-speed'` | Attack speed | Attacks more often | yes |
| `'crit'` | Critical strike | Critical strikes, and how hard they land | yes |
| `'defence'` | Defence | Armor, against attacks | yes |
| `'magic'` | Magic | Ability power and magic penetration | yes |
| `'magic-resist'` | Magic resist | Against spells | yes |
| `'health'` | Health |  | yes |
| `'mana'` | Mana | Mana, and mana coming back | yes |
| `'sustain'` | Sustain | Health coming back: life steal, omnivamp, regeneration | yes |
| `'anti-heal'` | Anti-heal | Less healing for the enemies it hurts | yes |
| `'movement'` | Movement | Moving faster, or through units | yes |
| `'vision'` | Vision | Wards, and finding what hides | yes |
| `'support'` | Support | Heals, shields and help for allies | yes |
| `'jungle'` | Jungle | Clearing creeps’ camps | yes |
| `'consumable'` | Consumable | Used up |  |
| `'early'` | Early | For the first minutes |  |
| `'late'` | Late | For a long game |  |

## Consumables

Used up. Several of one kind go in a slot (`stack`); the Draughts, the Dust and the Scrolls.

| Item | Cost | Built from | Builds into | Gives | What it does | Tags | Suits |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Healing Draught** `'healingDraught'` | 50 gold | — | — | — | Regains 240 health over 12 seconds. Five go in a slot. Active: Drink. (1 use; 5 a slot) | Consumable, Health, Sustain, Early |  |
| **Mana Draught** `'manaDraught'` | 75 gold | — | — | — | Regains 150 mana. Five go in a slot. Active: Drink. (1 use; 5 a slot) | Consumable, Mana, Early |  |
| **Elixir of Might** `'elixirOfMight'` | 500 gold | — | — | — | +20 attack damage, +30 ability power and +200 health for 3 minutes. Active: Drink. (1 use) | Consumable, Attack, Magic, Health, Late |  |
| **Sight Ward** `'sightWard'` | 75 gold | — | — | — | Puts down a ward that sees around it for 60 seconds. Its enemies see it put down, then only what finds it does. Three go in a slot. Active: Plant. (1 use; 3 a slot) | Consumable, Vision, Support |  |
| **Seer’s Dust** `'seersDust'` | 100 gold | — | — | — | Finds what is invisible around the hero for 8 seconds. Two uses. Active: Scatter. (2 uses) | Consumable, Vision |  |
| **Return Scroll** `'returnScroll'` | 100 gold | — | — | — | After 4 seconds standing still, the hero is home. Being hurt breaks it. Three go in a slot. Active: Read. (1 use; 3 a slot) | Consumable, Movement |  |

## Starters

What a hero buys first: a little of several things, for the first minutes.

| Item | Cost | Built from | Builds into | Gives | What it does | Tags | Suits |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Squire’s Blade** `'squiresBlade'` | 400 gold | — | — | +10 attack damage, +80 health, +2.5% omnivamp | +10 attack damage, +80 health; 2.5% of all damage dealt comes back as health. | Attack, Health, Sustain, Early | Reaver, Stalker, Ranger, Roamer |
| **Squire’s Shield** `'squiresShield'` | 400 gold | — | — | +110 health, +6 armor, +1 health regen | +110 health, +6 armor, 1 health back a second. | Health, Defence, Sustain, Early | Vanguard, Keeper |
| **Squire’s Ring** `'squiresRing'` | 400 gold | — | — | +18 ability power, +90 health, +1 mana regen | +18 ability power, +90 health, 1 mana back a second. | Magic, Health, Mana, Early | Arcanist, Binder, Keeper |

## Basic items

The parts: one thing each, and the only boots a hero may wear (`group: boots`).

| Item | Cost | Built from | Builds into | Gives | What it does | Tags | Suits |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Iron Sword** `'ironSword'` | 350 gold | — | Hunter’s Knife, Serrated Edge, Brutal Axe, Bramble Charm, Shadow Cowl, Nightfang, Kingsedge | +10 attack damage | +10 attack damage. | Attack |  |
| **Quick Dagger** `'quickDagger'` | 300 gold | — | Recurve Bow, Greaves of Haste, Galeshot | +12% attack speed | Attacks 12% faster. | Attack speed |  |
| **Padded Coat** `'paddedCoat'` | 300 gold | — | Chain Vest, Iron Treads, Stoneheart | +15 armor | +15 armor. | Defence |  |
| **Warding Cloak** `'wardingCloak'` | 450 gold | — | Spellward Mantle | +25 magic resist | +25 magic resist. | Magic resist |  |
| **Ruby Shard** `'rubyShard'` | 400 gold | — | Spellward Mantle, Giant’s Belt, Brutal Axe, Rimecaller | +150 health | +150 health. | Health |  |
| **Spell Tome** `'spellTome'` | 435 gold | — | Arcane Lens, Rune Codex, Voidglass | +20 ability power | +20 ability power. | Magic |  |
| **Sapphire** `'sapphire'` | 350 gold | — | Embercrown | +250 mana | +250 mana. | Mana |  |
| **Keen Glass** `'keenGlass'` | 600 gold | — | Kingsedge | +15% crit chance | 15% chance to strike critically. | Critical strike |  |
| **Faith Charm** `'faithCharm'` | 250 gold | — | Mender’s Idol | +5% heal and shield power, +50% mana regen | Mana comes back 50% faster; heals and shields 5% stronger. | Mana, Support |  |
| **Boots** `'boots'` | 300 gold | — | Greaves of Haste, Iron Treads, Sorcerer’s Sandals, Wanderer’s Boots | +0.3125 move speed | +25 move speed. One pair at a time. (group `'boots'`) | Movement, Early |  |

## Intermediate items

Built from the basics, with the first passives; the four kinds of boots are here.

| Item | Cost | Built from | Builds into | Gives | What it does | Tags | Suits |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Hunter’s Knife** `'huntersKnife'` | 1000 gold | Iron Sword, Iron Sword (700) | Bloodreaver | +15 attack damage, +8% life steal | +15 attack damage, 8% life steal; on creeps, life steal twice over. | Attack, Sustain, Jungle | Reaver, Roamer |
| **Serrated Edge** `'serratedEdge'` | 1100 gold | Iron Sword, Iron Sword (700) | Nightfang, Shadowveil | +20 attack damage, +10 lethality | +20 attack damage, ignores 10 armor. | Attack | Stalker |
| **Recurve Bow** `'recurveBow'` | 1000 gold | Quick Dagger, Quick Dagger (600) | Kingsedge, Galeshot | +10 attack damage, +25% attack speed | Attacks 25% faster, +10 attack damage. | Attack speed, Attack | Ranger |
| **Chain Vest** `'chainVest'` | 900 gold | Padded Coat (300) | Stoneheart | +40 armor | +40 armor. | Defence | Vanguard |
| **Spellward Mantle** `'spellwardMantle'` | 1250 gold | Warding Cloak, Ruby Shard (850) | Oathhorn | +40 magic resist, +200 health | +40 magic resist, +200 health. | Magic resist, Health | Vanguard, Keeper |
| **Giant’s Belt** `'giantsBelt'` | 900 gold | Ruby Shard (400) | Stoneheart, Oathhorn | +350 health | +350 health. | Health | Vanguard, Reaver |
| **Brutal Axe** `'brutalAxe'` | 1100 gold | Iron Sword, Ruby Shard (750) | Bloodreaver, Wildheart | +20 attack damage, +200 health | +20 attack damage, +200 health. | Attack, Health | Reaver, Roamer |
| **Arcane Lens** `'arcaneLens'` | 1100 gold | Spell Tome (435) | Rimecaller, Voidglass | +25 ability power, +13% magic penetration | +25 ability power, ignores 13% of magic resist. | Magic | Arcanist, Binder |
| **Rune Codex** `'runeCodex'` | 1000 gold | Spell Tome (435) | Dawnmender, Embercrown | +30 ability power, +10 ability haste | +30 ability power, 10 ability haste. | Magic | Arcanist, Keeper |
| **Mender’s Idol** `'mendersIdol'` | 900 gold | Faith Charm (250) | Dawnmender | +10% heal and shield power, +10 ability haste, +100% mana regen | Heals and shields 10% stronger, mana back twice as fast, 10 ability haste. | Support, Mana | Keeper |
| **Bramble Charm** `'brambleCharm'` | 950 gold | Iron Sword (350) | Wildheart | +10 attack damage | +10 attack damage; attacks on creeps burn them for 24 over 3 seconds and heal for 8. | Jungle, Sustain, Attack | Roamer |
| **Shadow Cowl** `'shadowCowl'` | 1000 gold | Iron Sword (350) | Shadowveil | +18 attack damage, +6 lethality | +18 attack damage, ignores 6 armor; out of fights for 5 seconds, runs 15% faster. | Attack, Movement | Stalker, Roamer |
| **Greaves of Haste** `'greavesOfHaste'` | 1100 gold | Boots, Quick Dagger (600) | — | +0.5625 move speed, +30% attack speed | +45 move speed, attacks 30% faster. (group `'boots'`) | Movement, Attack speed | Ranger, Stalker |
| **Iron Treads** `'ironTreads'` | 1100 gold | Boots, Padded Coat (600) | — | +0.5625 move speed, +20 armor, +30% tenacity | +45 move speed, +20 armor, stuns and slows 30% shorter. (group `'boots'`) | Movement, Defence | Vanguard, Reaver, Binder |
| **Sorcerer’s Sandals** `'sorcerersSandals'` | 1100 gold | Boots (300) | — | +0.5625 move speed, +18 magic penetration | +45 move speed, ignores 18 magic resist. (group `'boots'`) | Movement, Magic | Arcanist, Binder |
| **Wanderer’s Boots** `'wanderersBoots'` | 900 gold | Boots (300) | — | +0.5625 move speed | +45 move speed; out of fights for 5 seconds, runs 25% faster. (group `'boots'`) | Movement | Roamer, Keeper |

## Legendaries

What the tree leads to: each with a unique effect that asks for its own way to play, and at least one for every calling.

| Item | Cost | Built from | Gives | Unique | What it does | Tags | Suits |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Stoneheart** `'stoneheart'` | 2700 gold | Chain Vest, Giant’s Belt, Padded Coat (2100) | +400 health, +60 armor | `'thornhide'` | +400 health, +60 armor. Thornhide: who strikes it takes magic damage and heals 40% less for 3 seconds. | Defence, Health, Anti-heal | Vanguard |
| **Oathhorn** `'oathhorn'` | 2600 gold | Spellward Mantle, Giant’s Belt (2150) | +450 health, +50 magic resist | — | +450 health, +50 magic resist. Used: allies near run 30% faster and take 15% less damage for 3 seconds. Every 60 seconds. Active: Rallying Horn. | Health, Magic resist, Support | Vanguard, Keeper |
| **Dawnmender** `'dawnmender'` | 2700 gold | Mender’s Idol, Rune Codex (1900) | +40 ability power, +20 ability haste, +12% heal and shield power | `'secondDawn'` | +40 ability power, 20 ability haste, heals and shields 12% stronger. Second Dawn: an ally near about to die is held in stasis for 2 seconds instead, once every 120 seconds. | Magic, Support | Keeper |
| **Rimecaller** `'rimecaller'` | 2600 gold | Arcane Lens, Ruby Shard (1500) | +60 ability power, +300 health | `'rime'` | +60 ability power, +300 health. Rime: harmful spells slow by 20%. | Magic, Health | Binder, Arcanist |
| **Bloodreaver** `'bloodreaver'` | 3100 gold | Brutal Axe, Hunter’s Knife (2100) | +45 attack damage, +300 health, +10% omnivamp | `'frenzy'` | +45 attack damage, +300 health, 10% of all damage back as health. Frenzy: the lower its health, the faster it attacks. | Attack, Health, Sustain | Reaver |
| **Nightfang** `'nightfang'` | 2900 gold | Serrated Edge, Iron Sword (1450) | +55 attack damage, +18 lethality | `'nightfang'` | +55 attack damage, ignores 18 armor. A hero killed makes its abilities ready again, but its ultimate. | Attack | Stalker |
| **Shadowveil** `'shadowveil'` | 3000 gold | Shadow Cowl, Serrated Edge (2100) | +50 attack damage, +15 lethality | `'shroud'` | +50 attack damage, ignores 15 armor; out of fights, runs 15% faster. Used: unseen for 2 seconds, walking through units. Every 45 seconds. Active: Shadowveil. | Attack, Movement | Stalker, Roamer |
| **Kingsedge** `'kingsedge'` | 3400 gold | Recurve Bow, Iron Sword, Keen Glass (1950) | +55 attack damage, +25% crit chance, +30% crit damage | `'execution'` | +55 attack damage, 25% critical chance, critical strikes deal 30% more. Execution: attacks finish a unit left under 10% of its health. | Attack, Critical strike, Late | Ranger |
| **Galeshot** `'galeshot'` | 2800 gold | Recurve Bow, Quick Dagger (1300) | +20% crit chance, +40% attack speed, +7% move speed | `'galeshot'` | Attacks 40% faster, 20% critical chance, runs 7% faster. Every third attack strikes again. | Attack speed, Critical strike, Movement | Ranger |
| **Embercrown** `'embercrown'` | 2900 gold | Rune Codex, Sapphire (1350) | +70 ability power, +400 mana | `'embers'` | +70 ability power, +400 mana. Embers: spells burn, and who they burn heals 40% less for 3 seconds. | Magic, Mana, Anti-heal | Arcanist |
| **Voidglass** `'voidglass'` | 2800 gold | Arcane Lens, Spell Tome (1535) | +65 ability power, +20% magic penetration | `'sunder'` | +65 ability power, ignores 20% of magic resist. Sunder: who spells hit takes 10% more magic damage for 4 seconds. | Magic, Late | Arcanist, Stalker |
| **Wildheart** `'wildheart'` | 2700 gold | Bramble Charm, Brutal Axe (2050) | +35 attack damage, +350 health | `'bramble'` | +35 attack damage, +350 health. Attacks deal 40% more to creeps; Reap cools down half again as fast. | Attack, Health, Jungle | Roamer |

## Relics

Loot of camps, bosses and quests: never sold, with quirks no shop item has.

| Item | Cost | Built from | Gives | Unique | What it does | Tags | Suits |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Ember Idol** `'emberIdol'` | 800 gold | — | +30 ability power | `'emberIdol'` | +30 ability power. On death, a burst of fire hurts the enemies around for 250. | Magic |  |
| **Ring of the Old King** `'ringOfTheOldKing'` | 1000 gold | — | +5 armor | `'oldKingsTithe'` | +5 armor. Each enemy unit that dies near pays 25 gold. | Defence |  |
| **Wolfhide Charm** `'wolfhideCharm'` | 900 gold | — | +150 health | `'wolfhide'` | +150 health. At night a spirit wolf walks at its side. | Health, Jungle |  |

## The unique effects

Two items carried that share a unique name work once ([Legendaries and uniques](/items/legendaries)).

| Unique | On | What it does |
| --- | --- | --- |
| `'hunter'` | Hunter’s Knife | Attacks on creeps heal for 8% of their damage more |
| `'bramble'` | Bramble Charm | Attacks on creeps burn them for 24 over 3 seconds and heal for 8 |
| `'shroud'` | Shadow Cowl | Out of fights for 5 seconds: runs 15% faster |
| `'thornhide'` | Stoneheart | Who strikes it takes 30 magic damage (more with its armor) and heals 40% less for 3 seconds |
| `'secondDawn'` | Dawnmender | An ally near about to die is held in stasis for 2 seconds instead. Once every 120 seconds |
| `'rime'` | Rimecaller | Harmful spells slow by 20% for 1.5 seconds |
| `'frenzy'` | Bloodreaver | The lower its health, the faster it attacks: up to 60% faster near death |
| `'nightfang'` | Nightfang | Killing a hero makes its abilities ready again, but its ultimate |
| `'shroud'` | Shadowveil | Out of fights for 5 seconds: runs 15% faster |
| `'execution'` | Kingsedge | Attacks finish a unit left under 10% of its health |
| `'galeshot'` | Galeshot | Every third attack strikes again |
| `'embers'` | Embercrown | Spells burn for 20 more magic damage, and who they burn heals 40% less for 3 seconds |
| `'sunder'` | Voidglass | Spells sunder: who they hit takes 10% more magic damage for 4 seconds |
| `'bramble'` | Wildheart | Attacks deal 40% more to creeps; Reap cools down half again as fast |
| `'emberIdol'` | Ember Idol | On death, a burst of fire hurts the enemies around for 250 |
| `'oldKingsTithe'` | Ring of the Old King | Each enemy unit that dies near pays 25 gold |
| `'wolfhide'` | Wolfhide Charm | At night a spirit wolf walks at its side |

