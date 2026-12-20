/**
 * The Set up dialog's model (design review D18), with no page and a stand-in for its stage: started from what a type
 * looks like, each animation's clip guessed from the file's names and played, a walk at the type's speed, the blow held
 * where it lands, points and lights on what is marked, the glow, the meshes and the owner's colour, and what is written
 * into looks.json
 */
import { createRoot } from 'solid-js'
import { describe, expect, it } from 'vitest'
import type { UnitLook } from '@v12-engine/client'
import { MADE_LEVELS } from '#editor/editor/lookSettings'
import { createModelSetupModel, guessClip, type ModelSetupHost } from '#editor/editor/modelSetupModel'
import type { ModelStage } from '#editor/editor/ModelStage'

const SRC = 'models/knight.glb'

/** A stage that says what it was asked, with a file of these clips, meshes and bones */
function stageOf() {
	const did: string[] = []
	const stage = {
		setModel: async () => ({ animations: ['Idle', 'Walk_Loop', 'Sword_Attack', 'Death_A'], meshes: ['body', 'sword', 'shield'] }),
		bones: () => [{ name: 'hand.r', depth: 2 }],
		setShowBones: (on: boolean) => did.push(`bones ${on}`),
		pickBone: (name?: string) => did.push(`bone ${name}`),
		pickPoint: (name?: string) => did.push(`point ${name}`),
		pickLight: (index?: number) => did.push(`light ${index}`),
		texture: () => undefined,
		setBar: (height: number) => did.push(`bar ${height}`),
		play: (name?: string, speed?: number) => did.push(`play ${name}${speed === undefined ? '' : ` ${speed}`}`),
		scrub: (name: string, at: number) => did.push(`scrub ${name} ${at}`),
		// every clip a second and a quarter long
		length: (name: string) => (name ? 1.25 : 0),
		setReference: async () => {},
		setLights: (lights: unknown[]) => did.push(`lights ${lights.length}`),
		setNight: (on: boolean) => did.push(`night ${on}`),
		setGlow: (glow: unknown) => did.push(`glow ${JSON.stringify(glow)}`),
		// (the Animation panel's, AN4: the dialog no longer poses; kept harmless)
		poseBone: () => {},
		onPosed: () => () => {},
		gone: false
	}
	return { stage: stage as unknown as ModelStage, did }
}

/** A model over a game of a footman and a tower, whose looks are these */
function setupOf(looks: Record<string, Partial<UnitLook>> = {}) {
	const units = [
		{
			id: 'footman',
			name: 'Footman',
			kind: 'unit',
			stats: { moveSpeed: 3, attackSpeed: 1.25 },
			attacks: [{ damagePoint: 0.35, acquisitionRange: 6, recovery: 0.1 }]
		},
		{ id: 'tower', name: 'Tower', kind: 'building', stats: {} }
	]
	const written: { type: string; visual: unknown }[] = []
	/** What the Data panel's path was given: a field set, and kept into data.json */
	const data: string[] = []
	const editor = {
		registry: {
			units: { all: () => units, has: (id: string) => units.some((unit) => unit.id === id) },
			unit: (id: string) => units.find((unit) => unit.id === id)!
		},
		view: {
			units: { looks }
		},
		saveLook: async (type: string, visual: unknown) => void written.push({ type, visual }),
		data: {
			set: (kind: string, id: string, path: string, value: unknown) => (data.push(`set ${kind} ${id} ${path} ${value}`), { ok: true }),
			keep: async () => (data.push('keep'), 'Kept 1 change in src/games/melee/data.json')
		}
	} as unknown as ModelSetupHost
	const model = createRoot(() => createModelSetupModel(editor, SRC))
	return { model, written, data }
}

describe('the Set up dialog’s model', () => {
	it('guesses each animation’s clip from the file’s names, and stands it up', async () => {
		expect(guessClip('walk', ['Run', 'Walk_Loop'])).toBe('Walk_Loop')
		expect(guessClip('sleep', ['Idle'])).toBeUndefined()
		const { model } = setupOf()
		const { stage, did } = stageOf()
		await model.attach(stage)
		expect(model.staged()).toBe(stage)
		expect(model.model().animations).toEqual({ idle: 'Idle', walk: 'Walk_Loop', attack: 'Sword_Attack', death: 'Death_A' })
		expect(model.meshes()).toEqual(['body', 'sword', 'shield'])
		expect(did.at(-1)).toBe('play Idle')
	})

	it('walks as fast as the type moves for its stride, and holds the blow where it lands', async () => {
		const { model } = setupOf()
		const { stage, did } = stageOf()
		await model.attach(stage)
		model.setStride(1.5)
		expect(did.at(-1)).toBe('play Walk_Loop 2')
		model.setHitAt(0.4)
		expect(did.at(-1)).toBe('scrub Sword_Attack 0.4')
		expect(model.playing()).toBeUndefined()
		model.setClip('attack', '')
		expect(model.model().animations?.attack).toBeUndefined()
	})

	it('puts a point on the bone marked, and a light on the point marked', async () => {
		const { model } = setupOf()
		const { stage, did } = stageOf()
		await model.attach(stage)
		model.pickBone('hand.r')
		model.addPoint('launch')
		expect(model.model().points).toEqual({ launch: { at: 'hand.r' } })
		expect(model.point()).toBe('launch')
		model.editPoint('launch', { at: 'hand.r', offset: [0, 0.5, 0] })
		model.addLight()
		expect(model.lights()).toEqual([{ name: 'light 1', at: 'launch', offset: [0, 0, 0], range: 6 }])
		expect(model.light()).toBe(0)
		model.editLight(0, { range: 9 })
		expect(model.lights()[0].range).toBe(9)
		expect(did).toContain('lights 1')
		model.removePoint('launch')
		expect(model.points()).toEqual([])
		expect(model.point()).toBeUndefined()
	})

	it('says its glow as little as it needs: none by default, a number, by day and at night, off', () => {
		const { model } = setupOf()
		expect(model.glow()).toEqual({ on: true, day: 1, night: 1, color: undefined })
		model.setGlow({ day: 2 })
		expect(model.model().glow).toEqual({ day: 2, night: 1 })
		model.setGlow({ night: 2 })
		expect(model.model().glow).toBe(2)
		model.setGlow({ on: false })
		expect(model.model().glow).toBe(false)
	})

	it('writes what it is set to into looks.json, empty lists left out', async () => {
		const { model, written } = setupOf()
		model.showMesh('shield', false)
		model.toggleTeam([1, 0])
		model.toggleTeam([1, 0])
		model.setCopies('copies')
		model.setNear(40)
		model.setLevels('lighter')
		model.setBar(2)
		await model.save()
		expect(written).toEqual([
			{
				type: 'footman',
				visual: { height: 2, model: { src: SRC, scale: 1, hide: ['shield'] }, baked: { near: 40 }, detail: MADE_LEVELS }
			}
		])
		expect(model.message()).toBe('Written: footman looks like this now')
	})

	it('stops, saying nothing, when it is closed while the unit beside it loads', async () => {
		const { model } = setupOf({ tower: { height: 3, model: { src: 'models/tower.glb', scale: 1 } } })
		const { stage, did } = stageOf()
		const loading = stage as unknown as { gone: boolean; setReference: () => Promise<void> }
		loading.setReference = async () => {
			loading.gone = true
			throw new Error('The stage is gone')
		}
		await model.attach(stage)
		expect(did.some((each) => each.startsWith('play'))).toBe(false)
	})

	it('starts from what a type looks like when that is this model', () => {
		const { model } = setupOf({ tower: { height: 3, model: { src: SRC, scale: 2 }, baked: false, detail: [{}] } })
		expect(model.type()).toBe('tower')
		expect(model.model()).toEqual({ src: SRC, scale: 2 })
		expect([model.height(), model.copies(), model.levels()]).toEqual([3, 'own', 'full'])
		model.pickType('footman')
		expect(model.model()).toEqual({ src: SRC, scale: 2 })
		expect(model.type()).toBe('footman')
	})

	it('shows the attack’s timing only for a type it knows, and sets the damage point from the clip or the clip to the attack (GF6)', async () => {
		// opened from the file alone: no type, no timing
		const loose = setupOf()
		await loose.model.attach(stageOf().stage)
		expect(loose.model.attackTiming()).toBeUndefined()
		// opened from the footman's look: its first attack at the speed it starts with
		const { model, data } = setupOf({ footman: { height: 1.4, model: { src: SRC, scale: 1 } } })
		const { stage, did } = stageOf()
		await model.attach(stage)
		expect(model.attackTiming()).toEqual({ swing: 0.35, period: 0.8, recovery: 0.1 })
		expect(model.attackLength()).toBe(1.25)
		expect(model.hitAt()).toBe(0.4)
		// the blow 40% into a 1.25 s clip: 0.5 s, into data.json as the Data panel keeps it
		await model.damagePointFromClip()
		expect(data).toEqual(['set units footman attacks.0.damagePoint 0.5', 'keep'])
		expect(model.message()).toContain('data.json')
		// the clip's blow where the windup ends: 0.35 of 1.25 s, 28%, held there
		model.fitClipToAttack()
		expect(model.hitAt()).toBe(0.28)
		expect(model.model().clips).toEqual({ Sword_Attack: { marks: [{ name: 'hit', at: 0.28 }] } })
		expect(did.at(-1)).toBe('scrub Sword_Attack 0.28')
		// a type picked here is known too
		loose.model.pickType('footman')
		expect(loose.model.attackTiming()?.period).toBe(0.8)
		loose.model.pickType('tower')
		expect(loose.model.attackTiming()).toBeUndefined()
	})
})
