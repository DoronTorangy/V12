/**
 * A computer opponent: the engine's melee brain seated at the red player (`world.computers.seat`). It sees only what
 * its side sees, and plays as a player does: it puts its peasants to work, builds farms and a barracks, trains an army
 * and, once it has a wave, comes for your base. Yours has a barracks, a tower and a few footmen to meet it
 */
import { defineCommand, type World } from '@v12-engine/engine'
import { meleeBrain } from '@v12-engine/engine/ai'
import { ENEMY, PLAYER } from '../common/units'
import { type ExampleDef, exampleField } from '../define'
import { base, clear, purse, startWork } from './base'
import { RTS } from './data'

/** The two bases, at opposite corners of the field */
export const HOME = { x: 18, z: 16 }
export const THEIRS = { x: 50, z: 48 }

/** Both bases, their peasants at work; yours with a barracks, a farm, a tower and four footmen; the computer seated at theirs */
function layOut(world: World): void {
	clear(world)
	purse(world, PLAYER, 600, 300)
	purse(world, ENEMY, 800, 400)
	base(world, PLAYER, HOME)
	startWork(world, PLAYER, 3)
	world.spawn(RTS.barracks, { at: { x: 24.5, z: 22.5 }, owner: PLAYER })
	world.spawn(RTS.farm, { at: { x: 15, z: 10 }, owner: PLAYER })
	world.spawn(RTS.tower, { at: { x: 26, z: 27 }, owner: PLAYER })
	for (let i = 0; i < 4; i++) world.spawn(RTS.footman, { at: { x: 22 + i * 1.4, z: 26 }, owner: PLAYER, facing: 0.8 })
	base(world, ENEMY, THEIRS)
	startWork(world, ENEMY, 3)
	// the engine's melee brain, handed over itself: its first wave of four after a minute and a half, then every minute
	world.computers.seat(ENEMY, { brain: meleeBrain, enemyBases: [HOME], settings: { army: { firstAttack: 90, waveSize: 4, attackEvery: 60 } } })
}

/** Tells the computer to attack now, with what it has (a mission's script talks to its brain the same way) */
export const attackNow = defineCommand('rts.attackNow', {}, (world) => void world.computers.tell(ENEMY, 'attack', { at: HOME }))

export const resetAi = defineCommand('rts.resetAi', {}, (world) => layOut(world))

export const ai: ExampleDef = {
	id: 'rts-ai',
	category: 'rts',
	title: 'A computer opponent',
	summary:
		'The red player is the computer: the engine’s melee brain gathers, builds, trains and sends waves at your base, seeing only what its side sees. Defend with what you have, train more, or look in on its base.',
	tags: ['ai', 'computer', 'opponent', 'brain', 'bot', 'enemy', 'waves', 'skirmish', 'melee'],
	map: () => exampleField({ name: 'Skirmish', size: 64, players: 2 }),
	start: (world) => layOut(world),
	source: ['examples/rts/ai.ts', 'examples/rts/base.ts', 'examples/rts/data.ts', 'examples/rts/looks.ts']
}
