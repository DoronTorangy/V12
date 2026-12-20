/**
 * The Data panel's sweep of the ability primitives (E2E-PLAN AB20): every field AB1–AB18 added to an ability, a buff, a
 * unit type or an effect is offered by the Data panel (`editableFields`, `effectFields`) where it applies, in a game
 * with the pack it belongs to and not in one without; the pack schema has every one of them; a pool's thresholds are
 * edited by place. What is not offered says why: code (`EffectValue`, `BuffControl`, `defineTargeting`), a game's own
 * names (`scaling` by stat, `spawn.data`)
 */
import {
	abilityChangesPack,
	type AbilityDef,
	type BuffDef,
	editableFields,
	effectFields,
	effectTypesOf,
	fitValue,
	groundObjectsPack,
	holdsPack,
	layValues,
	movesPack,
	resourcesPack,
	type Rules,
	type UnitTypeDef,
	visionPack
} from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import schema from '../src/pack.schema.json'

interface Shape {
	properties?: Record<string, Shape>
	anyOf?: Shape[]
	$ref?: string
}
const definitions = (schema as unknown as { definitions: Record<string, Shape> }).definitions

const unit = (id: string, more: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 500, mana: 100, attackDamage: 10, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
	sight: 10,
	attacks: [{ damagePoint: 0.1, acquisitionRange: 5 }],
	...more
})

const units = [
	unit('tinkerer', { pools: { heat: { max: 100, thresholds: [{ at: 50, buff: 'dangerZone', kept: true }] } } }),
	unit('shadowblade', { pools: { energy: { max: 200, regen: 10 } } })
]
const packs = [movesPack(), groundObjectsPack(), resourcesPack(), holdsPack(), abilityChangesPack(), visionPack()]
const game: Pick<Rules, 'editable' | 'effects' | 'units' | 'packs'> = { editable: 'all', effects: [], units, packs }
const bare: Pick<Rules, 'editable' | 'effects' | 'units'> = { editable: 'all', effects: [], units }

const point: AbilityDef = { id: 'shot', name: 'Shot', target: 'point', range: 8, effects: [] }
const channelled: AbilityDef = { id: 'ray', name: 'Ray', target: 'point', channel: { duration: 3, every: 0.5, effects: [] }, effects: [] }
const recast: AbilityDef = { id: 'rush', name: 'Rush', target: 'point', recast: { window: 10 }, effects: [] }
const held: AbilityDef = { id: 'arrow', name: 'Arrow', target: 'point', hold: { max: 1.5, tap: { under: 0.4, effects: [] } }, effects: [] }
const buff: BuffDef = { id: 'mark', name: 'Mark', duration: 4 }
const ward = unit('ward', { attacks: [] })
const trap = unit('trap', { trigger: { ability: 'boom' }, use: { ability: 'ride' }, burst: { ability: 'boom' } })

const paths = (fields: { path: string }[]) => fields.map((field) => field.path)

/** The fields AB1–AB18 added, by row, as the panel offers them on a definition where they apply */
const ADDED = {
	abilities: {
		AB8: [
			recast,
			['recast.window', 'recast.count', 'recast.cooldown', 'recast.mark', 'recast.range', 'recast.manaCost', 'recast.target', 'recast.effects']
		],
		AB14: [point, ['cost.heat', 'cost.energy', 'gain.heat', 'gain.energy', 'costGrowth.buff', 'costGrowth.per']],
		AB15: [point, ['hold.max', 'hold.upTo', 'hold.range.from', 'hold.range.to', 'hold.scale']],
		'AB15 held': [held, ['hold.buff', 'hold.tap.under', 'hold.tap.effects']],
		'AB15 channel': [channelled, ['channel.leash', 'channel.aimed', 'channel.walks']],
		AB16: [point, ['upgrades']]
	},
	buffs: {
		AB5: [buff, ['control', 'suppress', 'grounded', 'unstoppable']],
		AB7: [buff, ['breaksOn', 'passive', 'onCarrierDeath']],
		AB9: [buff, ['invulnerable', 'untargetable', 'minHealth']],
		AB14: [buff, ['drain.mana', 'drain.heat', 'drain.energy']],
		AB18: [buff, ['revealed', 'camouflage', 'trueSight']]
	},
	units: {
		AB6: [ward, ['tags']],
		AB13: [
			trap,
			[
				'trigger.ability',
				'trigger.radius',
				'trigger.by',
				'trigger.arm',
				'trigger.times',
				'use.ability',
				'use.by',
				'use.range',
				'use.times',
				'blocksMissiles',
				'burst.ability',
				'burst.chain'
			]
		],
		AB14: [ward, ['pools.heat.max', 'pools.energy.max']],
		'AB14 attacks': [
			units[0],
			[
				'pools.heat.start',
				'pools.heat.regen',
				'pools.heat.decay',
				'pools.heat.idle',
				'pools.heat.moving',
				'pools.heat.reload',
				'attackCost.heat',
				'attackCost.energy'
			]
		],
		AB18: [ward, ['trueSight']]
	}
} as const

/** Those of them that are a pack's: not offered in a game without it */
const OF_A_PACK =
	/^(cost|gain|costGrowth|hold|upgrades|drain|pools|attackCost|trigger|use|blocksMissiles|burst|trueSight|revealed|camouflage|channel\.(aimed|walks))\b/

describe('the Data panel offers every field of the ability primitives (AB20)', () => {
	for (const [kind, rows] of Object.entries(ADDED) as [keyof typeof ADDED, Record<string, readonly [unknown, readonly string[]]>][])
		for (const [row, [def, wanted]] of Object.entries(rows))
			it(`${kind}: ${row}'s, in a game with its pack, and its pack's in no game without it`, () => {
				const offered = paths(editableFields(game, kind, def as never))
				expect(offered).toEqual(expect.arrayContaining([...wanted]))
				const without = paths(editableFields(bare, kind, def as never))
				for (const path of wanted) {
					// what the definition has is offered whatever the game (it is in the data); what it has not is the pack's to offer
					const has = (def as Record<string, unknown>)[path.split('.')[0]] !== undefined
					if (OF_A_PACK.test(path) && !has) expect(without, path).not.toContain(path)
				}
			})

	it('as fields of what they hold: a pool cost a number, a hold buff and a trap ability ids, who sets a trap off a choice', () => {
		const ability = editableFields(game, 'abilities', point)
		expect(ability.find((field) => field.path === 'cost.heat')).toMatchObject({ kind: 'number', min: 0, group: 'cost' })
		expect(ability.find((field) => field.path === 'upgrades')).toMatchObject({ kind: 'list', of: 'abilities' })
		expect(editableFields(game, 'abilities', held).find((field) => field.path === 'hold.buff')).toMatchObject({ kind: 'id', of: 'buffs' })
		const object = editableFields(game, 'units', trap)
		expect(object.find((field) => field.path === 'trigger.ability')).toMatchObject({ kind: 'id', of: 'abilities' })
		expect(object.find((field) => field.path === 'trigger.by')).toMatchObject({ kind: 'choice', options: ['enemies', 'allies', 'all', 'maker'] })
		expect(object.find((field) => field.path === 'blocksMissiles')).toMatchObject({ kind: 'choice', options: ['enemies', 'all'] })
	})

	it('a pool’s thresholds by place, under a heading each, its buff an id, and laid back into the list', () => {
		const fields = editableFields(game, 'units', units[0])
		expect(fields.find((field) => field.path === 'pools.heat.thresholds.0.at')).toMatchObject({
			kind: 'number',
			group: 'pools heat thresholds 1',
			name: 'at'
		})
		expect(fields.find((field) => field.path === 'pools.heat.thresholds.0.buff')).toMatchObject({ kind: 'id', of: 'buffs' })
		const laid = layValues(units[0], { pools: { heat: { thresholds: { 0: { at: 60 } } } } })
		expect(laid.pools?.heat.thresholds?.[0]).toEqual({ at: 60, buff: 'dangerZone', kept: true })
		expect(units[0].pools?.heat.thresholds?.[0].at).toBe(50)
	})

	it('a value fitted to one of them: a cost clamped at nothing, a choice of who sets a trap off', () => {
		const cost = editableFields(game, 'abilities', point).find((field) => field.path === 'cost.energy')!
		expect(fitValue(cost, -5)).toEqual({ value: 0 })
		const by = editableFields(game, 'units', trap).find((field) => field.path === 'trigger.by')!
		expect(fitValue(by, 'maker')).toEqual({ value: 'maker' })
		expect('error' in fitValue(by, 'friends')).toBe(true)
	})

	it('a field that is yes or a word, or yes or a number, is an either, offered as one on a row that has nothing there yet (B45)', () => {
		const shot: AbilityDef = { ...point, effects: [{ type: 'missile', speed: 20, effects: [] }] }
		const fields = editableFields(game, 'abilities', shot)
		const caster = fields.find((field) => field.path === 'effects.0.origin.caster')!
		const pierce = fields.find((field) => field.path === 'effects.0.pierce')!
		expect(caster).toMatchObject({ kind: 'either', options: ['otherwise'] })
		expect(caster.orNumber).toBeUndefined()
		expect(pierce).toMatchObject({ kind: 'either', orNumber: 'integer', min: 0 })
		// and as one where the row has it, whichever kind it is now
		for (const pierced of [true, 2]) {
			const has: AbilityDef = { ...point, effects: [{ type: 'missile', speed: 20, pierce: pierced, origin: { proxy: 'ball', caster: 'otherwise' }, effects: [] }] }
			const now = editableFields(game, 'abilities', has)
			expect(
				now.find((field) => field.path === 'effects.0.pierce'),
				String(pierced)
			).toMatchObject({ kind: 'either' })
			expect(now.find((field) => field.path === 'effects.0.origin.caster')).toMatchObject({ kind: 'either' })
		}
		// what it takes: yes, no, its words, a number where it may be one (whole, at least its least)
		expect(fitValue(caster, true)).toEqual({ value: true })
		expect(fitValue(caster, false)).toEqual({ value: false })
		expect(fitValue(caster, 'otherwise')).toEqual({ value: 'otherwise' })
		expect('error' in fitValue(caster, 'always')).toBe(true)
		expect('error' in fitValue(caster, 1)).toBe(true)
		expect(fitValue(pierce, true)).toEqual({ value: true })
		expect(fitValue(pierce, 2.4)).toEqual({ value: 2 })
		expect(fitValue(pierce, -3)).toEqual({ value: 0 })
		expect('error' in fitValue(pierce, 'otherwise')).toBe(true)
		expect('error' in fitValue(pierce, Number.NaN)).toBe(true)
	})

	it('every either of an effect is what the pack schema says it holds, and every field the schema gives a union of yes and a word or a number is an either', () => {
		type Typed = Shape & { type?: string | string[]; const?: unknown; enum?: unknown[] }
		const resolve = (shape: Typed | undefined): Typed | undefined => {
			while (shape?.$ref) shape = definitions[shape.$ref.replace('#/definitions/', '')] as Typed
			return shape
		}
		// the kinds a value of the schema may be: boolean, number, and its words (any words: `string`)
		const kindsOf = (shape: Typed | undefined): string[] => {
			const at = resolve(shape)
			if (!at) return []
			if (at.anyOf) return at.anyOf.flatMap((each) => kindsOf(each as Typed))
			if (at.const !== undefined) return [typeof at.const === 'string' ? `'${at.const}'` : typeof at.const]
			if (at.enum) return at.enum.map((each) => (typeof each === 'string' ? `'${each}'` : typeof each))
			return ([] as string[]).concat(at.type ?? []).map((each) => (each === 'integer' ? 'number' : each))
		}
		const kindsOfField = (field: { kind: string; options?: readonly string[]; orNumber?: string }) =>
			field.kind === 'either' ? ['boolean', ...(field.options ?? []).map((each) => `'${each}'`), ...(field.orNumber ? ['number'] : [])] : []
		const at = (shape: Typed | undefined, path: string) => {
			for (const part of path.split('.')) shape = resolve(shape)?.properties?.[part] as Typed | undefined
			return shape
		}
		const variants = (definitions.EffectDef.anyOf ?? []) as Typed[]
		const disagree: string[] = []
		for (const type of effectTypesOf(game)) {
			const variant = variants.find((each) => (each.properties?.type as { const?: string } | undefined)?.const === type)
			const offered = effectFields(game, type)
			for (const field of offered.filter((each) => each.kind === 'either')) {
				const schemaKinds = kindsOf(at(variant, field.path)).sort()
				const fieldKinds = kindsOfField(field as never).sort()
				if (schemaKinds.join() !== fieldKinds.join()) disagree.push(`${type}.${field.path}: ${fieldKinds} against ${schemaKinds}`)
			}
			// a field the schema makes yes and a word or a number, offered as anything but an either
			for (const field of offered) {
				const kinds = new Set(kindsOf(at(variant, field.path)))
				const mixed = kinds.has('boolean') && [...kinds].some((each) => each === 'number' || each.startsWith("'"))
				if (mixed && field.kind !== 'either') disagree.push(`${type}.${field.path} is ${field.kind ?? 'unsaid'}`)
			}
		}
		expect(disagree).toEqual([])
		// both of them seen
		expect(
			effectFields(game, 'missile')
				.filter((field) => field.kind === 'either')
				.map((field) => field.path)
		).toEqual(expect.arrayContaining(['pierce', 'origin.caster']))
	})

	it('every effect type of the engine and its packs offers every field the pack schema gives it, but those a game names', () => {
		// what the stats add, by a stat of the game's (a field each where an effect has them); a spawn's data, the game's own shape
		const named: Record<string, readonly string[]> = { scaling: ['*'], data: ['spawn'] }
		const variants = definitions.EffectDef.anyOf ?? []
		const missing: string[] = []
		for (const type of effectTypesOf(game)) {
			const variant = variants.find((each) => (each.properties?.type as { const?: string } | undefined)?.const === type)
			expect(variant, type).toBeDefined()
			const offered = new Set(effectFields(game, type).map((field) => field.path.split('.')[0]))
			for (const field of Object.keys(variant!.properties ?? {}))
				if (field !== 'type' && !offered.has(field) && !named[field]?.some((each) => each === '*' || each === type)) missing.push(`${type}.${field}`)
		}
		expect(missing).toEqual([])
	})

	it('the pack schema has every one of them', () => {
		const has = (name: string, path: string) => {
			let shape: Shape | undefined = definitions[name]
			for (const part of path.split('.')) {
				while (shape?.$ref) shape = definitions[shape.$ref.replace('#/definitions/', '')]
				if (!shape) return false
				// a pool by its name, a threshold by its place: what the schema says of any
				shape = shape.properties?.[part] ?? (shape as { additionalProperties?: Shape }).additionalProperties ?? (shape as { items?: Shape }).items
			}
			return !!shape
		}
		const schemaOf = { abilities: 'AbilityDef', buffs: 'BuffDef', units: 'UnitTypeDef' } as const
		const missing = Object.entries(ADDED).flatMap(([kind, rows]) =>
			Object.values(rows)
				.flatMap(([, wanted]) => wanted)
				.filter((path) => !has(schemaOf[kind as keyof typeof schemaOf], path.replace(/\.effects$/, '')))
		)
		expect(missing).toEqual([])
	})
})
