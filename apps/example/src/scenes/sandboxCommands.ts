/**
 * What the dev sandbox's buttons do, as debug commands of a mod of its own (`sandboxTools`): sent like any other
 * command, so that the sandbox works the same wherever its world runs, and only for who may use the debug tools
 */
import {
	bool,
	burningPack,
	createItem,
	fighting,
	foliagePack,
	giveItem,
	gust,
	heroesOf,
	id,
	type ModDef,
	number,
	point,
	setAlight,
	slotsOf
} from '@v12-engine/engine'
import { defineDebugCommand } from '@v12-engine/engine/debug'
import { attackMove, spawnGroup, standing } from './sandboxWorld'
import { SANDBOX_GRASS, sandboxGrassLayer } from './sandboxGrass'

/** Switches a computer player on or off */
export const aiCommand = defineDebugCommand('sandbox.ai', { owner: id, on: bool }, (world, _sender, command) => {
	if (command.on) world.computers.resume(command.owner)
	else world.computers.pause(command.owner)
})

/** Practice targets for the sender: footmen and gryphons of `owner` at a spot, standing still and not hitting back (the sender's own army is left as it is) */
export const targetsCommand = defineDebugCommand('sandbox.targets', { owner: id, at: point }, (world, _sender, { owner, at }) => {
	const targets = [...spawnGroup(world, 'footman', owner, at, 4), ...spawnGroup(world, 'gryphon', owner, { x: at.x + 3, z: at.z + 4 }, 3)]
	world.issue({ type: 'stop', player: owner, entities: targets.map((target) => target.id) })
	// they stand and take it: the targets are passive, not the army of the one who tries its abilities on them
	for (const target of targets) if (target.get(fighting)) target.get(fighting)!.passive = true
})

/** Seer's Dust (the engine's items) for the sender's first hero that has none: to find what is hidden with */
export const seersDustCommand = defineDebugCommand('sandbox.seersDust', {}, (world, sender) => {
	const hero = heroesOf(world, sender).find((entity) => entity.alive)
	if (hero && !slotsOf(hero)?.some((item) => item?.item === 'seersDust')) giveItem(world, hero, createItem(world, 'seersDust'))
})

/** A wave of `owner`'s, from a spot of theirs, sent at another */
export const waveCommand = defineDebugCommand('sandbox.wave', { owner: id, from: point, to: point }, (world, _sender, { owner, from, to }) => {
	const start = standing(world, from)
	attackMove(
		world,
		[...spawnGroup(world, 'footman', owner, start, 6), ...spawnGroup(world, 'rifleman', owner, { x: start.x + 3, z: start.z + 3 }, 3)],
		to
	)
})

/** Every building of `owner` destroyed: to win, or to lose */
export const destroyBaseCommand = defineDebugCommand('sandbox.destroyBase', { owner: id }, (world, _sender, { owner }) => {
	for (const entity of [...world.entities.values()]) if (entity.owner === owner && entity.isBuilding) world.kill(entity)
})

/** The trees within `radius` of a spot set alight by the sender (the burning pack, which the sandbox's game has): a forest fire to try */
export const burnCommand = defineDebugCommand('sandbox.burn', { at: point, radius: number }, (world, sender, { at, radius }) => {
	const lighter = heroesOf(world, sender).find((entity) => entity.alive)
	for (const entity of world.spatial.queryStatic(at.x, at.z, radius, []).sort((a, b) => a.id - b.id)) {
		const dx = entity.pos.x - at.x
		const dz = entity.pos.z - at.z
		if (entity.alive && dx * dx + dz * dz <= radius * radius) setAlight(world, entity, lighter ? { by: lighter } : {})
	}
})

/** A gust of wind at a spot, `radius` across and `strength` strong (`gust`): the sandbox's grass and trees bend away from it */
export const gustCommand = defineDebugCommand('sandbox.gust', { at: point, radius: number, strength: number }, (world, _sender, { at, radius, strength }) =>
	gust(world, at, { radius: Math.min(Math.max(radius, 1), 32), strength: Math.min(Math.max(strength, 0), 3) })
)

/** The sandbox's commands, for any game it is played with, and the packs they need */
export const sandboxTools: ModDef = {
	id: 'sandboxTools',
	name: 'Sandbox tools',
	version: '1.0.0',
	apply(game) {
		for (const command of [aiCommand, targetsCommand, seersDustCommand, waveCommand, destroyBaseCommand, burnCommand, gustCommand])
			game.commands.add(command as never)
		// trees that burn, one lighting the next downwind, for `sandbox.burn` and the browser specs: nothing burns until
		// something is set alight. A burning tree tries the grass about it once a second (`lightsFoliage`)
		game.packs.add(burningPack({ seconds: 12, spread: { chance: 0.12, reach: 1.2 }, damage: 6, lightsFoliage: true }))
		// the sandbox's grass (`sandboxGrass.ts`): a layer of its own beside melee's bushes, which keep their concealment
		// pack. It hides, burns and grows back as each style says, wheat crushed underfoot; burning grass tries the trees
		// beside it at each of its tries (`lights`). It burns in the full sandbox's rain too (`weather: false`), to be tried there
		game.cellLayers.add(sandboxGrassLayer)
		game.packs.add(foliagePack({ layer: SANDBOX_GRASS, fire: { lights: true, weather: false, damage: 4 } }))
	}
}
