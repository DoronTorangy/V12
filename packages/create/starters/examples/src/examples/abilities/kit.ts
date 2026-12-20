/**
 * What the abilities examples share on the rules' side (the MOBA ones too): the packs their abilities need, a caster
 * made of a list of abilities, sparring partners to cast on, and the command a card button sends to cast one. The
 * engine alone
 */
import {
	abilityChangesPack,
	type AbilityDef,
	aimKind,
	defineCommand,
	type Entity,
	type Game,
	type GamePack,
	groundObjectsPack,
	holdsPack,
	manaBurnPack,
	movesPack,
	optional,
	point,
	releaseHold,
	resourcesPack,
	string,
	type UnitTypeDef,
	type Vec2,
	visionPack,
	type World,
	exactMath
} from '@v12-engine/engine'
import { ENEMY, PLAYER } from '../common/units'

/**
 * Adds a pack to the game unless it has one of that id already: the game is one for every example, and two of a pack
 * would run its rules twice
 */
export function packOnce(game: Game<any>, pack: GamePack): void {
	if ((game.toRules().packs ?? []).some((each) => each.id === pack.id)) return
	game.pack(pack)
}

/**
 * The packs the engine's abilities need beyond its core: moves (dash to a unit, swap, attach), ground objects (traps,
 * walls, barrels), holds (hold to charge, aimed channels), pools (energy, fury, heat, ammo), vision (marks, camouflage,
 * true sight), changing abilities (grant, swap, steal) and mana burn. Each does nothing to a unit that uses none of it
 */
export function abilityPacks(game: Game<any>): void {
	for (const pack of [movesPack(), groundObjectsPack(), holdsPack(), resourcesPack(), visionPack(), abilityChangesPack(), manaBurnPack()])
		packOnce(game, pack)
}

/**
 * A caster for an example: a mage of plenty of mana, quick to get it back, who knows `abilities` (each at level 1). It
 * strikes nothing of its own (no reach to find a fight), so what it does is what it is told
 */
export const caster = (id: string, name: string, abilities: readonly string[], own: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name,
	kind: 'unit',
	radius: 0.45,
	stats: { health: 1200, healthRegen: 4, mana: 1000, manaRegen: 60, attackDamage: 30, attackSpeed: 1, attackRange: 6, moveSpeed: 4.2 },
	sight: 12,
	attacks: [{ damagePoint: 0.5, acquisitionRange: 0, projectileSpeed: 20 }],
	abilities: [...abilities],
	...own
})

/**
 * Something to cast on: a footman of a side who never strikes back (no attack), holds its ground until moved, and heals
 * fast, so a cast can be tried again and again
 */
export const sparring = (id: string, name: string, own: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name,
	kind: 'unit',
	radius: 0.45,
	stats: { health: 900, healthRegen: 30, mana: 300, manaRegen: 5, moveSpeed: 3.2, armor: 5 },
	sight: 8,
	...own
})

/** The point `distance` from `from` toward `to` */
export function toward(from: Vec2, to: Vec2, distance: number): Vec2 {
	const dx = to.x - from.x
	const dz = to.z - from.z
	const length = exactMath.hypot(dx, dz) || 1
	return { x: from.x + (dx / length) * distance, z: from.z + (dz / length) * distance }
}

/** The living enemy of `of` nearest to it, of the other side */
export function nearestEnemy(world: World, of: Entity): Entity | undefined {
	let best: Entity | undefined
	let far = Infinity
	for (const unit of world.units.values()) {
		if (!unit.alive || unit.hidden || !world.areEnemies(of.owner, unit.owner)) continue
		const d = exactMath.hypot(unit.pos.x - of.pos.x, unit.pos.z - of.pos.z)
		if (d < far) {
			far = d
			best = unit
		}
	}
	return best
}

/**
 * Casts an ability as a player would, aimed for them: the unit named `by` (`caster` when not said) casts `ability` on
 * the unit named `at`, or at `point`. With neither, it aims as the ability asks: an enemy's ability at the nearest
 * enemy, an ally's at the unit named `ally` (itself where there is none), a point or a direction at the nearest enemy,
 * nothing at nothing. Cast again while its window is open, it is the recast
 */
export function castFor(world: World, player: number, ability: string, options: { by?: string; at?: string; point?: Vec2 } = {}): void {
	const unit = world.named(options.by ?? 'caster')
	if (!unit || unit.owner !== player || !world.registry.abilities.has(ability)) return
	const def: AbilityDef = world.registry.ability(ability)
	const kind = aimKind(world.registry, def)
	const named = options.at ? world.named(options.at) : undefined
	const friendly = def.targets && !def.targets.enemies && (def.targets.allies || def.targets.self)
	const target = named ?? (friendly ? (world.named('ally') ?? unit) : nearestEnemy(world, unit))
	const at = options.point ?? target?.pos
	switch (kind) {
		case 'none':
			return unit.order('cast', { ability })
		case 'unit':
			return target ? unit.order('cast', { ability, target: target.id }) : undefined
		case 'point':
		case 'direction':
			return at ? unit.order('cast', { ability, point: { x: at.x, z: at.z } }) : undefined
		case 'vector': {
			// from beside the target, across it
			if (!at) return
			const side = { x: at.x - (at.z - unit.pos.z) * 0.6, z: at.z + (at.x - unit.pos.x) * 0.6 }
			return unit.order('cast', { ability, point: side, to: { x: at.x, z: at.z } })
		}
	}
}

/** The command a card button sends: casts an ability for its player (`castFor`) */
export const cast = defineCommand(
	'abilities.cast',
	{ ability: string, by: optional(string), at: optional(string), point: optional(point) },
	(world, player, { ability, by, at, point }) => castFor(world, player, ability, { by, at, point })
)

/** Lets go of a held ability (hold to charge, release to fire) of the unit named `by`, toward the nearest enemy */
export const release = defineCommand('abilities.release', { by: optional(string) }, (world, player, { by }) => {
	const unit = world.named(by ?? 'caster')
	if (!unit || unit.owner !== player) return
	const enemy = nearestEnemy(world, unit)
	releaseHold(world, unit, enemy ? { x: enemy.pos.x, z: enemy.pos.z } : undefined)
})

/** Each example's start by its id, for the reset command to lay one out again */
export const starts: Record<string, (world: World) => void> = {}

/** Takes every unit away and lays the example out again as it started (`starts`) */
export const reset = defineCommand('abilities.reset', { example: string }, (world, _player, { example }) => {
	const start = starts[example]
	if (!start) return
	for (const unit of [...world.units.values()]) if (unit.alive) world.kill(unit, undefined, false, 'removed')
	start(world)
})

/** Puts a unit down for a side, named when it is to be found again, facing `facing` (radians; toward +z is 0) */
export function put(world: World, type: string, owner: number, at: Vec2, name?: string, facing = 0): Entity {
	return world.spawn(type, { at, owner, facing, ...(name && { name }) })
}

/** The usual lay-out of a family: the caster at the south, an ally by it, enemies in a row to the north */
export function lineUp(world: World, casterType: string, enemyType: string, count = 3, ally?: string): void {
	put(world, casterType, PLAYER, { x: 24, z: 18 }, 'caster')
	if (ally) put(world, ally, PLAYER, { x: 21.5, z: 17 }, 'ally')
	for (let i = 0; i < count; i++)
		put(world, enemyType, ENEMY, { x: 24 + (i - (count - 1) / 2) * 2.5, z: 26 + (i % 2) * 1.2 }, `enemy${i + 1}`, Math.PI)
}

/** Registers the shared commands once on the game */
export function kitRules(game: Game<any>): void {
	game.command(cast)
	game.command(release)
	game.command(reset)
}
