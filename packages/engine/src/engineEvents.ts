/**
 * The engine's events (design review E7): a key each, as a game's own are (`defineEvent`), emitted on `world.events`
 * and listened to with `defineListener` the same way. What each says is its payload, typed by the key; its id is its
 * name, as the debug tools' event log shows it
 */
import { engineEvent } from './events'
import type { WorldEvents } from './world'

/**
 * Something was made in the world: a unit trained or spawned, a building put down, a tree of the map
 *
 * @beta
 */
export const entitySpawned = engineEvent<WorldEvents['entitySpawned']>('entitySpawned')

/**
 * Something left the world for good: a corpse gone, a building taken down, a unit removed by the rules
 *
 * @beta
 */
export const entityRemoved = engineEvent<WorldEvents['entityRemoved']>('entityRemoved')

/**
 * Something died: what killed it, and how. `cause`: the blow, for what died of damage. `how`: what the rules made
 * of the death in the `death` hook, for the screen to show (`'exploded'`, `'burned'`)
 *
 * @public
 */
export const entityDied = engineEvent<WorldEvents['entityDied']>('entityDied')

/**
 * A buff was put on, or put on again (`renewed`, with the level it had before: `previousLevel`)
 *
 * @beta
 */
export const buffApplied = engineEvent<WorldEvents['buffApplied']>('buffApplied')

/**
 * A buff came off: it ran out (`expired`), or was taken off. Not for the buffs of something that dies
 *
 * @beta
 */
export const buffRemoved = engineEvent<WorldEvents['buffRemoved']>('buffRemoved')

/**
 * Something took damage: who dealt it, how much, of which type, whether a critical strike, and by an attack or an ability
 *
 * @beta
 */
export const damaged = engineEvent<WorldEvents['damaged']>('damaged')

/**
 * An attack went wide. Where it would have landed, and whom it was for
 *
 * @beta
 */
export const missed = engineEvent<WorldEvents['missed']>('missed')

/**
 * Something was given health back, and by whom
 *
 * @beta
 */
export const healed = engineEvent<WorldEvents['healed']>('healed')

/**
 * A unit began an attack: its swing, at its target where it has one
 *
 * @beta
 */
export const attackStarted = engineEvent<WorldEvents['attackStarted']>('attackStarted')

/**
 * A unit's swing was called off before its blow landed (moved away, told something else, its target gone, stunned):
 * told to the players as `attackCancelled`, for the screen to cut the attack to the walk
 *
 * @beta
 */
export const swingCancelled = engineEvent<WorldEvents['swingCancelled']>('swingCancelled')

/**
 * An attack's projectile set off
 *
 * @beta
 */
export const projectileSpawned = engineEvent<WorldEvents['projectileSpawned']>('projectileSpawned')

/**
 * An attack's projectile landed or was taken away
 *
 * @beta
 */
export const projectileRemoved = engineEvent<WorldEvents['projectileRemoved']>('projectileRemoved')

/**
 * An attack that hits an area came down
 *
 * @beta
 */
export const impact = engineEvent<WorldEvents['impact']>('impact')

/**
 * A building's site was put down: what it will be, while it goes up
 *
 * @beta
 */
export const constructionStarted = engineEvent<WorldEvents['constructionStarted']>('constructionStarted')

/**
 * A building went up whole and works
 *
 * @beta
 */
export const constructionFinished = engineEvent<WorldEvents['constructionFinished']>('constructionFinished')

/**
 * A construction was called off by its owner: it dies next, with the reason `cancelled`
 *
 * @beta
 */
export const constructionCancelled = engineEvent<WorldEvents['constructionCancelled']>('constructionCancelled')

/**
 * A building started to turn into another type (`UnitTypeDef.upgradesTo`), over `time` seconds
 *
 * @beta
 */
export const morphStarted = engineEvent<WorldEvents['morphStarted']>('morphStarted')

/**
 * That was called off, or the building died before it was done
 *
 * @beta
 */
export const morphCancelled = engineEvent<WorldEvents['morphCancelled']>('morphCancelled')

/**
 * A building trained a unit: the building, and the unit made
 *
 * @beta
 */
export const unitTrained = engineEvent<WorldEvents['unitTrained']>('unitTrained')

/**
 * An entity became another type: `from`, what it was
 *
 * @beta
 */
export const entityMorphed = engineEvent<WorldEvents['entityMorphed']>('entityMorphed')

/**
 * A hero in a form turned back into what it was (`leaveForm`): the form it was in, and what turned it back (its
 * ability cast again, its time, its death; none when it took another form or code did it)
 *
 * @beta
 */
export const morphedBack = engineEvent<WorldEvents['morphedBack']>('morphedBack')

/**
 * A player lost: their units and buildings are gone, or the rules said so
 *
 * @beta
 */
export const playerDefeated = engineEvent<WorldEvents['playerDefeated']>('playerDefeated')

/**
 * A player gave up (see `surrender`): `playerDefeated` follows
 *
 * @beta
 */
export const playerSurrendered = engineEvent<WorldEvents['playerSurrendered']>('playerSurrendered')

/**
 * A player asked for a pause, and the rules let them (see `askPause`): whoever runs the world pauses it, for `seconds` at most
 *
 * @beta
 */
export const pauseAsked = engineEvent<WorldEvents['pauseAsked']>('pauseAsked')

/**
 * The game ended, with the winning team (`0` for none)
 *
 * @beta
 */
export const gameOver = engineEvent<WorldEvents['gameOver']>('gameOver')

/**
 * The game ended on an error in its rules (`world.failure`): it is not stepped again
 *
 * @beta
 */
export const worldFailed = engineEvent<WorldEvents['worldFailed']>('worldFailed')

/**
 * A unit got into a transport (`UnitTypeDef.transport`), or out of one
 *
 * @beta
 */
export const boarded = engineEvent<WorldEvents['boarded']>('boarded')

/**
 * A unit was hired at a place that hires (`UnitTypeDef.hires`)
 *
 * @beta
 */
export const unitHired = engineEvent<WorldEvents['unitHired']>('unitHired')

/**
 * A passenger left its transport
 *
 * @beta
 */
export const unloaded = engineEvent<WorldEvents['unloaded']>('unloaded')

/**
 * A hero went up a level
 *
 * @beta
 */
export const heroLevelUp = engineEvent<WorldEvents['heroLevelUp']>('heroLevelUp')

/**
 * A hero earned experience (`grantXp`): how much, after `beforeXp`, and the level it is at after it
 *
 * @beta
 */
export const xpGained = engineEvent<WorldEvents['xpGained']>('xpGained')

/**
 * A unit's mana changed by something it did or was given: spent on a cast (`amount` below 0, `ability` the one cast)
 * or given by an effect (above 0). Not its regeneration, which would be every tick
 *
 * @beta
 */
export const manaChanged = engineEvent<WorldEvents['manaChanged']>('manaChanged')

/**
 * A pool of a game's own on a unit (rage, energy, charges) changed: emitted by the game's rules
 * (`world.events.emit('resourceChanged', …)`), heard by the screens of the unit's owner and allies (`resource`)
 *
 * @beta
 */
export const resourceChanged = engineEvent<WorldEvents['resourceChanged']>('resourceChanged')

/**
 * A hero came back to life (at an altar, or by the rules)
 *
 * @beta
 */
export const heroRevived = engineEvent<WorldEvents['heroRevived']>('heroRevived')

/**
 * A unit began casting an ability, at a point where it has one. `duration`: seconds of the wind-up
 *
 * @beta
 */
export const castStarted = engineEvent<WorldEvents['castStarted']>('castStarted')

/**
 * A wind-up called off before it went off (`castStarted` with no cast after it): stunned, killed, ordered elsewhere
 *
 * @beta
 */
export const castCancelled = engineEvent<WorldEvents['castCancelled']>('castCancelled')

/**
 * A channelled ability started to be kept up, or ended: done, or `interrupted`
 *
 * @beta
 */
export const channelStarted = engineEvent<WorldEvents['channelStarted']>('channelStarted')

/**
 * A channelled ability stopped: run to its end, or broken off (`interrupted`)
 *
 * @beta
 */
export const channelEnded = engineEvent<WorldEvents['channelEnded']>('channelEnded')

/**
 * An ability's missile set off
 *
 * @beta
 */
export const missileSpawned = engineEvent<WorldEvents['missileSpawned']>('missileSpawned')

/**
 * An ability's missile reached what it was sent at
 *
 * @beta
 */
export const missileHit = engineEvent<WorldEvents['missileHit']>('missileHit')

/**
 * An ability's missile is gone: it hit, or ran out
 *
 * @beta
 */
export const missileRemoved = engineEvent<WorldEvents['missileRemoved']>('missileRemoved')

/**
 * An ability went off: who cast it, at what level, at whom or where
 *
 * @beta
 */
export const abilityCast = engineEvent<WorldEvents['abilityCast']>('abilityCast')

/**
 * What an ability set off arrived: a missile hit, a rush ended, the time was up
 *
 * @beta
 */
export const abilityImpact = engineEvent<WorldEvents['abilityImpact']>('abilityImpact')

/**
 * A building finished researching an upgrade: which, and its level now
 *
 * @beta
 */
export const researchFinished = engineEvent<WorldEvents['researchFinished']>('researchFinished')

/**
 * An item was put on the ground
 *
 * @beta
 */
export const itemDropped = engineEvent<WorldEvents['itemDropped']>('itemDropped')

/**
 * An item was picked up from the ground
 *
 * @beta
 */
export const itemPicked = engineEvent<WorldEvents['itemPicked']>('itemPicked')

/**
 * A hero took a purchase back at a shop (`undoBuy`)
 *
 * @beta
 */
export const itemUndone = engineEvent<WorldEvents['itemUndone']>('itemUndone')

/**
 * Every creep of a camp is gone. It comes back after a while, when it says so (see `Camp.respawn`)
 *
 * @beta
 */
export const campCleared = engineEvent<WorldEvents['campCleared']>('campCleared')

/**
 * A camp cleared came back, its creeps where they stood (see `respawnCamp`)
 *
 * @beta
 */
export const campReturned = engineEvent<WorldEvents['campReturned']>('campReturned')

/**
 * A player marked a spot for their allies, or for everyone (see `ping`)
 *
 * @beta
 */
export const pinged = engineEvent<WorldEvents['pinged']>('pinged')

/**
 * A player gave an ally resources (see `give`): how much went, and how much came after the tax
 *
 * @beta
 */
export const traded = engineEvent<WorldEvents['traded']>('traded')

/**
 * A player traded one resource for another at a rate (see `exchange`): how much of what went, and how much of what came
 *
 * @beta
 */
export const exchanged = engineEvent<WorldEvents['exchanged']>('exchanged')

/**
 * A player said a line (see `chat`): to their side, or to everyone
 *
 * @beta
 */
export const chatted = engineEvent<WorldEvents['chatted']>('chatted')

/**
 * What a unit carries changed: an item given, taken, bought, sold, used up, or a hero carried in with theirs
 *
 * @beta
 */
export const inventoryChanged = engineEvent<WorldEvents['inventoryChanged']>('inventoryChanged')

/**
 * A player was paid for a kill: the unit killed, who was paid, how much
 *
 * @beta
 */
export const bounty = engineEvent<WorldEvents['bounty']>('bounty')

/**
 * A worker struck what it is mending
 *
 * @beta
 */
export const worked = engineEvent<WorldEvents['worked']>('worked')

/**
 * A worker struck the tree it is working on
 *
 * @beta
 */
export const chopped = engineEvent<WorldEvents['chopped']>('chopped')

/**
 * A worker handed in what it carried: `amount` as it went into the purse, `upkeep` what upkeep took of it at the door
 *
 * @beta
 */
export const resourcesDeposited = engineEvent<WorldEvents['resourcesDeposited']>('resourcesDeposited')

/**
 * A player paid for something (`spend`), or was given back what they paid (`refund`, `giveBack`): `on` what (`unit`,
 * `upgrade`, `structure`, `item`, `hire`, `repair`... or a game's own word), and its id
 *
 * @beta
 */
export const resourcesSpent = engineEvent<WorldEvents['resourcesSpent']>('resourcesSpent')

/**
 * A command, or a part of one, that a player's own client never sends: not what it says it is (an unknown type, a
 * field missing or of the wrong kind), or naming another player's unit, or a unit there never was. What a race makes
 * (an order to a unit that has just died) is not one. A server counts these against whoever sent them (`onCheat`);
 * a game's own commands may emit it too
 */
/**
 * A command turned away (`RejectedKind`: why, for what counts them, as a server's cheat counter does), with the
 * reason in words for the log
 *
 * @beta
 */
export const commandRejected = engineEvent<WorldEvents['commandRejected']>('commandRejected')

/**
 * A command that came with a number of its sender's (`seq`) was carried out: refused with the first error the player was told, or not
 *
 * @beta
 */
export const commandHandled = engineEvent<WorldEvents['commandHandled']>('commandHandled')

/**
 * Feedback for a player, like "Not enough gold": what the client finds the words for
 *
 * @beta
 */
export const messageSent = engineEvent<WorldEvents['messageSent']>('messageSent')

/**
 * A unit walked into an area of the game (`Rules.areas`)
 *
 * @public
 */
export const enteredArea = engineEvent<WorldEvents['enteredArea']>('enteredArea')

/**
 * A unit walked out of one. What dies in an area is not said to leave it
 *
 * @beta
 */
export const leftArea = engineEvent<WorldEvents['leftArea']>('leftArea')

/**
 * An objective of a player was given (`was` undefined), got further along, was done or failed
 *
 * @beta
 */
export const objectiveChanged = engineEvent<WorldEvents['objectiveChanged']>('objectiveChanged')

/**
 * Someone said a line, to some players or everyone (see `world.dialog`)
 *
 * @beta
 */
export const lineSaid = engineEvent<WorldEvents['lineSaid']>('lineSaid')

/**
 * A line was skipped by whom it was said to: it ends early for them
 *
 * @beta
 */
export const lineEnded = engineEvent<WorldEvents['lineEnded']>('lineEnded')

/**
 * A player went over to another team (`setTeam`)
 *
 * @beta
 */
export const teamChanged = engineEvent<WorldEvents['teamChanged']>('teamChanged')

/**
 * The rules marked a moment to start again from, like the start of a wave: a session keeps a save of it
 *
 * @beta
 */
export const checkpoint = engineEvent<WorldEvents['checkpoint']>('checkpoint')

/**
 * The rules play one of the view's cinematics on the screens of some players, or everyone's (see `playCinematic`). A
 * test with no screen hears it to say the cinematic is over (`world.issue({ type: 'cinematic', … })`)
 *
 * @beta
 */
export const cinematicPlayed = engineEvent<WorldEvents['cinematicCue']>('cinematicCue')

/**
 * The rules cue the cinematic playing on some screens, or everyone's (see `cueCinematic`)
 *
 * @beta
 */
export const cinematicCued = engineEvent<WorldEvents['cinematicCued']>('cinematicCued')

/**
 * The rules pan or shake one player's camera (see `cameraFor`)
 *
 * @beta
 */
export const cameraOrdered = engineEvent<WorldEvents['cameraOrdered']>('cameraOrdered')

/**
 * A cinematic the rules played is over on a player's screen, as their screen said (see `cinematic`'s `wait`)
 *
 * @beta
 */
export const cinematicEnded = engineEvent<WorldEvents['cinematicEnded']>('cinematicEnded')

/**
 * A player picked an answer of a cinematic's choice, as their screen said (see `cinematicChose`)
 *
 * @beta
 */
export const cinematicChoice = engineEvent<WorldEvents['cinematicChoice']>('cinematicChoice')

/**
 * The rules play one of the view's effects at a place or on an entity, for everyone who sees it (see `world.fx`)
 *
 * @beta
 */
export const fxStarted = engineEvent<WorldEvents['fxStarted']>('fxStarted')

/**
 * The rules stop an effect they played (see `world.stopFx`)
 *
 * @beta
 */
export const fxStopped = engineEvent<WorldEvents['fxStopped']>('fxStopped')

/**
 * One hidden in a layer of cells moved in it, or stepped into it (`ConcealmentOptions.rustle`): told to the teams
 * it names that do not see it (all of them, where none are named), where they see the ground, as a shake of what the
 * layer draws there
 *
 * @beta
 */
export const rustled = engineEvent<WorldEvents['rustled']>('rustled')

/**
 * A gust of wind blew at a place (`gust`, `WindGust`): where, and the gust. Told to the players who see the place, as
 * a `gust` message, for their screens to bend the grass and bushes there. Nothing of the world changes by it
 *
 * @beta
 */
export const gusted = engineEvent<WorldEvents['gusted']>('gusted')

/**
 * Cells of a layer (`Terrain.cells`) were set to a value (`setCells`): told to the players who see them, the others as
 * they come into sight (`cellsSeen`)
 *
 * @beta
 */
export const cellsChanged = engineEvent<WorldEvents['cellsChanged']>('cellsChanged')

/**
 * A part of the ground was reshaped (`World.reshapeGround`): told to every player
 *
 * @beta
 */
export const groundReshaped = engineEvent<WorldEvents['groundReshaped']>('groundReshaped')

/**
 * Cells of a layer that changed out of a team's sight came into it (`TeamMemory.cells`): told to that team's players
 *
 * @beta
 */
export const cellsSeen = engineEvent<WorldEvents['cellsSeen']>('cellsSeen')

/** What the map looks like beyond its ground changed (`setEnvironment`): as it is now, told to every player */
/** `over`: the seconds the screens ease into it over, where the rules said
 *
 * @beta
 */
export const environmentChanged = engineEvent<WorldEvents['environmentChanged']>('environmentChanged')
