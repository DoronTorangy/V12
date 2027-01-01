/**
 * The four Oathbones (`design/red-centuries/plan.md`, 5.2): one wakes at each dawn in one of the two pits. Its guardian takes a quarter of every blow until
 * its trick is found; when it falls the bone lies there, and somebody has to carry it home on foot, seen by all. What a side brought home it keeps
 */
import {
	applyBuff,
	type BuffDef,
	defineComponent,
	defineHook,
	type Entity,
	type EntityId,
	hasBuff,
	heroState,
	MAP_CREEPS,
	MAP_NEUTRAL,
	removeBuff,
	spawnCamp,
	type SystemDef,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { BONES, type Side, SIDE_IDS, sideOf, SIDES } from './numbers'

export const BONE_KINDS = ['salt', 'ember', 'storm', 'dusk'] as const
export type BoneKind = (typeof BONE_KINDS)[number]
const GUARDIAN: Record<BoneKind, string> = { salt: 'harborshell', ember: 'kilnback', storm: 'stormroc', dusk: 'gloomstag' }

const [LANTERN, LAMP, MAST, WRECK, BONE, ALTAR] = ['rc.lantern', 'rc.lamp', 'rc.mast', 'rc.wreck', 'rc.bone', 'rc.altar']
export const BONE_PROPS = { LANTERN, LAMP, MAST, WRECK, BONE, ALTAR }
const BEARING = 'rc.bearing'
const LAMPED = 'rc.lamped'
const MARKED = 'rc.marked'

const guardian = (id: string, name: string, stats: Partial<UnitTypeDef['stats']>): UnitTypeDef => ({
	id,
	name,
	kind: 'unit',
	tags: ['beast', 'guardian'],
	corpse: false,
	supply: 0,
	sight: 12,
	level: 8,
	radius: 1.4,
	bounty: [150, 150],
	xp: 350,
	stats: { health: BONES.health, attackDamage: 62, attackSpeed: 0.6, attackRange: 1.8, armor: 25, magicResist: 25, moveSpeed: 3, ...stats },
	attacks: [{ damagePoint: 0.5, acquisitionRange: 8 }]
})
const prop = (id: string, name: string, def: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name,
	kind: 'unit',
	tags: ['prop'],
	radius: 0.4,
	corpse: false,
	supply: 0,
	sight: 0,
	invulnerable: true,
	ignored: true,
	stats: { health: 100, moveSpeed: 0 },
	...def
})
export const boneUnits: UnitTypeDef[] = [
	guardian('harborshell', 'Harborshell', { armor: 40 }),
	guardian('kilnback', 'Kilnback', {}),
	guardian('stormroc', 'Stormroc', { attackRange: 5 }),
	guardian('gloomstag', 'Gloomstag', { moveSpeed: 3.6 }),
	{ ...prop(LANTERN, 'Harbour lantern'), invulnerable: false, ignored: false, stats: { health: 260, moveSpeed: 0 } },
	prop(LAMP, 'Lamp'),
	prop(MAST, 'Iron mast'),
	prop(WRECK, 'Wreck'),
	prop(BONE, 'Oathbone', { sight: 3 }),
	prop(ALTAR, 'Altar', { radius: 0.9 })
]

export const boneBuffs: BuffDef[] = [
	{
		id: BEARING,
		name: 'Carrying the bone',
		description: 'Seen by everybody, slower, and bound to the ground',
		percent: { moveSpeed: -1 / 6 },
		grounded: true,
		dispellable: false
	},
	{ id: LAMPED, name: 'Carrying the lamp', description: 'Shows which of them throws a shadow. You cannot attack', disarm: true, dispellable: false },
	{
		id: MARKED,
		name: 'Marked by the storm',
		description: 'Lightning strikes you. Stand by a mast',
		harmful: true,
		duration: BONES.strike,
		dispellable: false
	},
	{
		id: 'rc.bone.salt',
		name: 'Salt Bone',
		description: 'A shield out of fights',
		shield: 0.01,
		shieldScaling: { health: 0.1 },
		recharge: 8,
		dispellable: false
	},
	{ id: 'rc.bone.storm', name: 'Storm Bone', description: 'Faster out of fights', duration: 1.5, stacking: 'refresh', percent: { moveSpeed: 0.12 } },
	{ id: 'rc.bone.dusk', name: 'Dusk Bone', description: 'The night hides less', duration: 1.5, stacking: 'refresh', stats: { sight: 4 } }
]

interface Bone {
	/** The kinds in the order they wake, drawn as the match starts, and the pit of each */
	order: BoneKind[]
	pits: number[]
	/** How many dawns have woken one */
	woken: number
	phase: 'asleep' | 'guarded' | 'loose' | 'carried'
	/** The guardian, its two false ones, and what was set about it */
	guardian: EntityId
	props: EntityId[]
	/** Until when it is open to blows, and when its trick turns next */
	open: number
	next: number
	heat: number
	marked: EntityId
	carrier: EntityId
	/** When an untouched bone crumbles */
	until: number
	/** What each side brought home */
	home: Record<Side, BoneKind[]>
}
const state = defineComponent<Bone>({
	id: 'rc.bones',
	default: () => ({
		order: [],
		pits: [],
		woken: 0,
		phase: 'asleep',
		guardian: 0,
		props: [],
		open: 0,
		next: 0,
		heat: 0,
		marked: 0,
		carrier: 0,
		until: 0,
		home: { sworn: [], forsworn: [] }
	})
})
export const boneComponents = [state]

const near = (a: Vec2, b: Vec2, cells: number) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 <= cells * cells
const heroesBy = (world: World, at: Vec2, cells: number): Entity[] =>
	[...world.index.with(heroState)].filter((hero) => hero.alive && !hero.hidden && near(hero.pos, at, cells)).sort((a, b) => a.id - b.id)
const pitOf = (world: World, i: number) => world.map.points.find(({ name }) => name === `pit.${i}`)
export const altarOf = (world: World, side: Side) => world.map.points.find(({ name }) => name === `altar.${SIDES[side].team}`)

/** The bones a side has at home */
export const bonesOf = (world: World, side: Side): readonly BoneKind[] => world.state(state).home[side]

function draw(world: World, bone: Bone): void {
	const left = [...BONE_KINDS]
	while (left.length) bone.order.push(...left.splice(world.rng.int(0, left.length - 1), 1))
	bone.pits = bone.order.map(() => world.rng.int(0, 1))
}

/** What is told of it: where it is or will be, and how it stands */
export function boneTold(
	world: World
): { kind: BoneKind; phase: Bone['phase'] | 'soon'; x: number; z: number; in?: number; side?: Side } | undefined {
	const bone = world.state(state)
	if (!pitOf(world, 0) || !bone.order.length) return undefined
	if (bone.phase === 'asleep') {
		const at = BONES.dawns[bone.woken]
		if (at === undefined || world.time < at - BONES.told) return undefined
		const pit = pitOf(world, bone.pits[bone.woken])!
		return { kind: bone.order[bone.woken], phase: 'soon', x: pit.x, z: pit.z, in: Math.ceil(at - world.time) }
	}
	const kind = bone.order[bone.woken - 1]
	const thing = world.get(bone.phase === 'guarded' ? bone.guardian : bone.phase === 'carried' ? bone.carrier : bone.props[0])
	if (!thing) return undefined
	const at = { x: Math.round(thing.pos.x), z: Math.round(thing.pos.z) }
	return {
		kind,
		phase: bone.phase,
		...at,
		...(bone.phase === 'loose' && { in: Math.ceil(bone.until - world.time) }),
		...(bone.phase === 'carried' && { side: sideOf(world.player(thing.owner).team) })
	}
}

function clear(world: World, bone: Bone): void {
	for (const id of bone.props) {
		const thing = world.get(id)
		if (thing?.alive) world.kill(thing, undefined, false, 'removed')
	}
	bone.props = []
	for (const hero of world.index.with(heroState)) for (const buff of [LAMPED, MARKED, BEARING]) if (hasBuff(hero, buff)) removeBuff(world, hero, buff)
}

function put(world: World, bone: Bone, type: string, at: Vec2, owner = MAP_NEUTRAL): Entity {
	const thing = world.spawn(type, owner, at)
	bone.props.push(thing.id)
	return thing
}

function wake(world: World, bone: Bone): void {
	const kind = bone.order[bone.woken]
	const pit = pitOf(world, bone.pits[bone.woken])!
	bone.woken++
	const types = kind === 'dusk' ? Array<string>(3).fill(GUARDIAN.dusk) : [GUARDIAN[kind]]
	const camp = spawnCamp(world, MAP_CREEPS, pit, types, BONES.leash)
	camp.name = `bone.${bone.woken}`
	// one that is cleared stays so
	camp.respawn = undefined
	const real = camp.members[kind === 'dusk' ? world.rng.int(0, 2) : 0]
	for (const id of camp.members) {
		const one = world.get(id)!
		applyBuff(world, one, 'rc.grown', Infinity, one, Math.max(Math.floor(world.time / 60), 1))
		one.health = one.maxHealth
	}
	Object.assign(bone, { phase: 'guarded', guardian: real, props: [], open: 0, next: world.time + BONES.turn, heat: 0, marked: 0, carrier: 0 })
	// (the false ones go when the true one does)
	if (kind === 'dusk') bone.props.push(...camp.members.filter((id) => id !== real))
	const about = (angle: number, cells: number) => ({ x: pit.x + Math.round(cells * COS[angle]), z: pit.z + Math.round(cells * COS[(angle + 2) % 8]) })
	if (kind === 'salt') {
		put(world, bone, LANTERN, about(0, 5), MAP_CREEPS)
		for (const angle of [2, 6]) put(world, bone, WRECK, about(angle, 5))
	}
	if (kind === 'storm') for (const angle of [1, 4, 6]) put(world, bone, MAST, about(angle, 5))
	if (kind === 'dusk') put(world, bone, LAMP, about(0, 6))
}
/** The eighths of a turn, as plain numbers: the same on every machine */
const COS = [1, 0.7071, 0, -0.7071, -1, -0.7071, 0, 0.7071]

/** The bone lies on the ground, for whoever comes */
function drop(world: World, bone: Bone, at: Vec2): void {
	clear(world, bone)
	put(world, bone, BONE, at)
	Object.assign(bone, { phase: 'loose', carrier: 0, until: world.time + BONES.crumbles })
}

function turn(world: World, bone: Bone, one: Entity): void {
	const kind = bone.order[bone.woken - 1]
	const pit = pitOf(world, bone.pits[bone.woken - 1])!
	const things = (type: string) => bone.props.map((id) => world.get(id)).filter((thing): thing is Entity => !!thing?.alive && thing.def.id === type)
	const hurt = (hero: Entity, part: number) => world.damage(hero, hero.maxHealth * part, one, { damageType: 'magic' })
	if (kind === 'salt') {
		// open for a while once its lantern is out; then it burns again
		const [lantern] = things(LANTERN)
		if (!lantern && bone.open === 0) bone.open = world.time + BONES.opened
		if (bone.open && world.time >= bone.open) {
			bone.open = 0
			put(world, bone, LANTERN, { x: pit.x + 5, z: pit.z }, MAP_CREEPS)
		}
		if (world.time < bone.next) return
		bone.next = world.time + BONES.tide
		// the tide: who is not up on a wreck is hurt and held back
		for (const hero of heroesBy(world, pit, 9)) {
			if (things(WRECK).some((wreck) => near(wreck.pos, hero.pos, 1.8))) continue
			hurt(hero, 0.08)
			applyBuff(world, hero, 'rc.slowed', 2, one)
		}
	}
	if (kind === 'ember') {
		const river = !near(one.pos, pit, 7)
		if (river && bone.heat >= BONES.hot * 0.5) {
			bone.heat = 0
			bone.open = world.time + BONES.cracked
		} else if (bone.heat >= BONES.hot) {
			bone.heat = 0
			for (const hero of heroesBy(world, one.pos, 5)) hurt(hero, 0.15)
			world.heal(one, one.maxHealth * 0.08)
		}
	}
	if (kind === 'storm') {
		const hero = world.get(bone.marked)
		if (bone.marked && world.time >= bone.next) {
			bone.marked = 0
			bone.next = world.time + BONES.turn
			if (!hero?.alive) return
			const mast = things(MAST).find((mast) => near(mast.pos, hero.pos, 2.2))
			if (!mast) return hurt(hero, 0.18)
			// a mast works once, and stands again when all three are gone
			world.kill(mast, undefined, false, 'removed')
			bone.open = world.time + BONES.pulled
			bone.next = bone.open + 2
			if (!things(MAST).length)
				for (const angle of [1, 4, 6])
					put(world, bone, MAST, { x: pit.x + Math.round(5 * COS[angle]), z: pit.z + Math.round(5 * COS[(angle + 2) % 8]) })
		} else if (!bone.marked && world.time >= bone.next) {
			const about = heroesBy(world, one.pos, 9)
			if (!about.length) return
			const chosen = about[world.rng.int(0, about.length - 1)]
			bone.marked = chosen.id
			bone.next = world.time + BONES.strike
			applyBuff(world, chosen, MARKED, BONES.strike, one)
		}
	}
	if (kind === 'dusk') {
		const bearer = [...world.index.with(heroState)].find((hero) => hero.alive && hasBuff(hero, LAMPED))
		if (bearer && !near(bearer.pos, pit, 14)) {
			removeBuff(world, bearer, LAMPED)
			put(world, bone, LAMP, { x: pit.x + 6, z: pit.z })
		} else if (bearer) {
			if (near(bearer.pos, one.pos, 5)) bone.open = world.time + 0.5
		} else {
			const [lamp] = things(LAMP)
			const [hero] = lamp ? heroesBy(world, lamp.pos, 1.4) : []
			if (hero) {
				world.kill(lamp, undefined, false, 'removed')
				applyBuff(world, hero, LAMPED, Infinity, hero)
			} else if (!lamp) put(world, bone, LAMP, { x: pit.x + 6, z: pit.z })
		}
	}
}

export const boneSystems: SystemDef[] = [
	{
		name: 'rc.bones',
		every: 3,
		update(world) {
			if (!pitOf(world, 0)) return
			const bone = world.state(state)
			if (!bone.order.length) draw(world, bone)
			if (bone.phase === 'asleep') {
				const at = BONES.dawns[bone.woken]
				if (at !== undefined && world.time >= at) wake(world, bone)
				return
			}
			// the next dawn takes what is left of the last one
			const dawn = BONES.dawns[bone.woken]
			if (bone.phase === 'guarded') {
				const one = world.get(bone.guardian)
				if (!one?.alive) return
				if (dawn !== undefined && world.time >= dawn - BONES.told) {
					world.kill(one, undefined, false, 'removed')
					clear(world, bone)
					bone.phase = 'asleep'
				} else turn(world, bone, one)
			} else if (bone.phase === 'loose') {
				const lying = world.get(bone.props[0])
				if (!lying || world.time >= bone.until) {
					clear(world, bone)
					bone.phase = 'asleep'
					return
				}
				const [hero] = heroesBy(world, lying.pos, 1.3)
				if (!hero) return
				clear(world, bone)
				applyBuff(world, hero, BEARING, Infinity, hero)
				Object.assign(bone, { phase: 'carried', carrier: hero.id })
			} else {
				const hero = world.get(bone.carrier)
				if (!hero?.alive) return
				const side = sideOf(world.player(hero.owner).team)
				const altar = altarOf(world, side)
				if (!altar || !near(hero.pos, altar, 2)) return
				clear(world, bone)
				bone.phase = 'asleep'
				bone.carrier = 0
				bone.home[side].push(bone.order[bone.woken - 1])
			}
		}
	},
	{
		name: 'rc.boons',
		every: 30,
		update(world) {
			for (const side of SIDE_IDS) {
				const home = bonesOf(world, side)
				if (!home.length) continue
				for (const hero of world.index.with(heroState)) {
					if (!hero.alive || world.player(hero.owner).team !== SIDES[side].team) continue
					if (home.includes('salt') && !hasBuff(hero, 'rc.bone.salt')) applyBuff(world, hero, 'rc.bone.salt', Infinity, hero)
					if (home.includes('storm') && world.time - hero.hurtAt > 5) applyBuff(world, hero, 'rc.bone.storm', 1.5, hero)
					if (home.includes('dusk') && world.clock.night) applyBuff(world, hero, 'rc.bone.dusk', 1.5, hero)
				}
			}
		}
	}
]

export const boneHooks = [
	defineHook({
		hook: 'beforeDamage',
		id: 'rc.tricks',
		run(world, event) {
			const { target, source } = event
			if (event.cancelled) return
			if (target.isStructure) {
				if (source?.has(heroState) && bonesOf(world, sideOf(world.player(source.owner).team)).includes('ember')) event.amount *= 1.25
				return
			}
			if (!target.def.tags?.includes('guardian')) return
			const bone = world.state(state)
			// a false one is a shadow of nothing
			if (target.id !== bone.guardian) return event.cancel()
			if (bone.order[bone.woken - 1] === 'ember') bone.heat++
			event.amount *= world.time < bone.open ? (bone.order[bone.woken - 1] === 'ember' ? 3 : 1) : BONES.shut
		}
	}),
	defineHook({
		hook: 'death',
		id: 'rc.falls',
		run(world, { entity, reason }) {
			const bone = world.state(state)
			if (reason === 'removed') return
			if (bone.phase === 'guarded' && entity.id === bone.guardian) drop(world, bone, { ...entity.pos })
			else if (bone.phase === 'carried' && entity.id === bone.carrier) drop(world, bone, { ...entity.pos })
		}
	}),
	// who carries it is seen by everybody
	defineHook({
		hook: 'visible',
		id: 'rc.bearer',
		run(_world, event) {
			if (!event.visible && event.entity.buffs.length && hasBuff(event.entity, BEARING)) event.visible = true
		}
	})
]
