/**
 * The floating words as data (`floats.json`, written by the editor's Words panel, indicators-plan F5): checked when read,
 * made data from code (what is code said and left out), laid over the code's kind by kind (null for nothing), laid again
 * as the editor writes it; words that fill in what is floated by braces and a size by the amount as data (so the
 * ready-made set is data, whole); the panel's model of a def by path and its motions; and words fired over a stand-in
 * on a stage (`FloatPreview`) as the game floats each event
 */
import { describe, expect, it } from 'vitest'
import { FLOATS_FILE, floatsText, laidFile, layFiles, plainFloat, readFloatsFile, relayFile, layFloats } from '@v12-engine/client'
import { PRESET_FLOATS, presetFloats } from '@v12-engine/client'
import { type FloatDef, fillWords, floatPoseAt, readFloat, restPose } from '@v12-engine/client'
import { FloatPreview } from '#editor/editor/floatPreview'
import { addMotion, getAt, moveMotion, removeMotion, setAt, setMotionField } from '#editor/editor/floatDefs'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'

const straight = () => (t: number) => t

describe('a floats file', () => {
	it('is read with only what a float may be as data, and refused where it is code or wrong', () => {
		const file = readFloatsFile({
			damage: {
				text: '-{amount}',
				style: { color: '#ff0', size: 20, weight: 'bold', stroke: { color: '#000', width: 2 }, background: { color: 'rgba(0,0,0,0.5)', padding: 3 } },
				motion: [
					{ rise: 1, ease: 'outQuad' },
					{ pop: { from: 1.5, seconds: 0.2, ease: 'outBack' } },
					{ scaleBy: { small: 10, big: 400, most: 1.6 } }
				],
				merge: { key: 'entity+kind', window: 0.5, mode: 'count', countUp: false, pulse: { pop: { from: 1.3, seconds: 0.1 } }, restart: false },
				seconds: 1.2,
				fade: 'shrink',
				at: 'chest',
				offset: { y: -10 },
				render: 'dom',
				within: 40,
				most: 20
			},
			miss: null,
			'td.invaderThrough': { text: 'Through!' }
		})
		expect(file.miss).toBeNull()
		expect(file.damage?.merge?.pulse).toEqual({ pop: { from: 1.3, seconds: 0.1 } })
		expect(readFloatsFile(JSON.parse(floatsText(file)))).toEqual(file)
		expect(Object.keys(JSON.parse(floatsText(file)))).toEqual(['damage', 'miss', 'td.invaderThrough'])

		const refused = (data: unknown) => () => readFloatsFile(data)
		expect(refused({ damage: { colour: 'red' } })).toThrow('damage.colour: a float has no such field')
		expect(refused({ damage: { motion: [{ custom: 1 }] } })).toThrow('damage.motion[0].custom is code')
		expect(refused({ damage: { motion: [{ rise: 1, drift: { x: 1 } }] } })).toThrow('is one of')
		expect(refused({ damage: { style: { size: 'big' } } })).toThrow('damage.style.size is a number')
		expect(refused({ damage: { render: 'sky' } })).toThrow('damage.render is one of canvas, dom, gui')
		expect(refused({ damage: { merge: { key: 'player' } } })).toThrow('damage.merge.key is one of')
		expect(refused({ damage: { motion: { pop: { seconds: 1 } } } })).toThrow('damage.motion.pop.from is a number it needs')
		expect(refused({ 'no way': {} })).toThrow('is not a kind of float')
		expect(refused([])).toThrow('floats.json is floats by kind')
	})

	it('fills in what is floated by braces, so the ready-made set is data, whole', () => {
		expect(fillWords('-{amount}', 42, {})).toBe('-42')
		expect(fillWords('{+amount}', 12, {})).toBe('+12')
		expect(fillWords('{+amount}', -35, {})).toBe('-35')
		expect(fillWords('{+amount} {resource}', 5, { params: { resource: 'rage' } })).toBe('+5 rage')
		expect(fillWords('{+amount} {resource}', 5, {})).toBe('+5')
		expect(readFloat({ text: 'Level {amount}' }, { kind: 'levelUp', amount: 4.6 }).text).toBe('Level 5')
		expect(readFloat({ text: '{name}' }, { kind: 'buff', params: { name: 'Haste' } }).text).toBe('Haste')
		// a size by the amount, as data, as `byAmount` gives it
		const big = floatPoseAt(
			{ motion: { scaleBy: { small: 10, big: 400, most: 1.6 } } },
			{ t: 0, age: 0, sinceUpdate: 0, seconds: 1 },
			{ kind: 'damage', amount: 400 },
			straight,
			restPose()
		)
		expect(big.scale).toBeCloseTo(1.6)
		// every ready-made kind made data loses nothing
		for (const [kind, def] of Object.entries(PRESET_FLOATS)) expect(plainFloat(def).dropped, kind).toEqual([])
		expect(readFloatsFile(JSON.parse(floatsText(presetFloats())))).toEqual(JSON.parse(JSON.stringify(presetFloats())))
	})

	it('makes a def of code data: what is code said by where it was and left out', () => {
		const def: FloatDef = {
			text: ({ amount }) => `${amount}`,
			style: { color: () => 'red', size: 18 },
			motion: [{ rise: 1 }, { custom: () => ({}) }, { scaleBy: () => 2 }],
			merge: { key: () => 'k', window: 1 },
			render: () => undefined
		}
		const { def: plain, dropped } = plainFloat(def)
		expect(dropped).toEqual(['text', 'style.color', 'motion.1 (custom)', 'motion.2 (scaleBy in code)', 'merge.key', 'render'])
		expect(plain).toEqual({ style: { size: 18 }, motion: [{ rise: 1 }], merge: { window: 1 } })
	})

	it('is laid over the code kind by kind, whole; null floats nothing; laid again as the editor writes it', () => {
		const code = presetFloats(['damage', 'heal'])
		const laid = layFloats(code, { damage: { style: { color: '#f00' } }, heal: null, 'my.event': { text: 'Yes' } })
		// the file's def is the kind's whole: what it leaves out is the client's, not the code's
		expect(laid.damage).toEqual({ style: { color: '#f00' } })
		expect(laid.heal).toBeNull()
		expect(laid['my.event']).toEqual({ text: 'Yes' })
		expect(code.damage).toBe(PRESET_FLOATS.damage)

		// laid by the view, then again as the editor writes it: over the code's, the kinds of the file before back to the code's
		const view = layFiles(
			{
				units: { looks: {} },
				hud: { floats: code }
			},
			[[FLOATS_FILE, { damage: { style: { color: '#f00' } }, heal: null, 'my.event': { text: 'Yes' } }]]
		)
		expect(laidFile(view, FLOATS_FILE)).toMatchObject({ code: { hud: { floats: code } }, read: true })
		relayFile(view, FLOATS_FILE, { heal: { text: '+{amount}!' } })
		expect(view.hud!.floats!.damage).toBe(PRESET_FLOATS.damage)
		expect(view.hud!.floats!.heal).toEqual({ text: '+{amount}!' })
		expect('my.event' in view.hud!.floats!).toBe(false)
		expect(laidFile(view, FLOATS_FILE)?.read).toBe(true)
		// a view that reads no file: laid by the editor alone
		const plainView: { units: { looks: {} }; hud?: { floats?: Record<string, FloatDef | null> } } = { units: { looks: {} } }
		relayFile(plainView, FLOATS_FILE, { miss: { text: 'miss' } })
		expect(plainView.hud?.floats?.miss).toEqual({ text: 'miss' })
		expect(laidFile(plainView, FLOATS_FILE)?.read).toBe(false)
	})
})

describe('the Words panel', () => {
	it('changes a def by path, empty objects going with their last field', () => {
		const def: FloatDef = { style: { color: '#fff' } }
		setAt(def, 'style.background.color', '#000')
		expect(getAt(def, 'style.background.color')).toBe('#000')
		setAt(def, 'style.background.color', undefined)
		setAt(def, 'style.color', undefined)
		expect(def).toEqual({})
		setAt(def, 'merge.window', 0.5)
		expect(def).toEqual({ merge: { window: 0.5 } })
	})

	it('adds, moves, sets and takes away motions; a def that rose as the client does keeps rising beside a pop', () => {
		const def: FloatDef = {}
		addMotion(def, 'motion', 'pop')
		expect(def.motion).toEqual([{ rise: 1.5 }, { pop: { from: 1.6, seconds: 0.15, ease: 'outBack' } }])
		expect(moveMotion(def, 'motion', 1, -1)).toBe(0)
		setMotionField(def, 'motion', 0, 'pop.from', 2)
		setMotionField(def, 'motion', 0, 'pop.ease', undefined)
		expect((def.motion as unknown[])[0]).toEqual({ pop: { from: 2, seconds: 0.15 } })
		removeMotion(def, 'motion', 0)
		removeMotion(def, 'motion', 0)
		// none of its own said as none: it does not rise either
		expect(def.motion).toEqual([])
		addMotion(def, 'merge.pulse', 'pop')
		expect(def.merge?.pulse).toEqual([{ pop: { from: 1.6, seconds: 0.15, ease: 'outBack' } }])
		removeMotion(def, 'merge.pulse', 0)
		expect(def.merge).toBeUndefined()
	})

	it('fires each kind over a stand-in as the game floats its event: hits merged into one number counting up', async () => {
		const world = await testWorld(fixtureGame())
		const preview = new FloatPreview(world.registry, { random: () => 0.5 })
		preview.show('soldier', undefined)
		preview.take({ ...presetFloats(), miss: null })
		const project = (x: number, y: number, _z: number, out: { x: number; y: number }) => {
			out.x = x
			out.y = -y
			return true
		}
		expect(preview.fire('damageTaken')).toBe('-35')
		expect(preview.fire('levelUp')).toBe('Level 5')
		expect(preview.fire('mana')).toBe('-30')
		expect(preview.fire('xp', { amount: 7 })).toBe('+7 xp')
		expect(preview.fire('resource.rage')).toBe('+10 rage')
		expect(preview.fire('miss')).toBeUndefined()
		// ten hits a tenth of a second apart: one number, counted up to 420
		for (let i = 0; i < 10; i++) {
			preview.fire('damage', { amount: 42 })
			preview.draw(project, 800, 600, 0.1)
		}
		const damage = preview.floats.shown.filter((float) => float.kind === 'damage')
		expect(damage).toHaveLength(1)
		for (let i = 0; i < 5; i++) preview.draw(project, 800, 600, 0.1)
		expect(preview.floats.shown.find((float) => float.kind === 'damage')?.text).toBe('420')
		expect(preview.busy).toBe(true)
		// the plate under them: the stand-in's, drawn with them
		const drawn = preview.draw(project, 800, 600, 0.016)
		expect(drawn.texts.count).toBeGreaterThan(0)
		expect(drawn.ops.count).toBeGreaterThan(0)
		expect(preview.draw(project, 800, 600, 0.016, false).ops.count).toBe(0)
		// a game event's kind, and a change of a kind's def taken at once
		preview.take({ 'my.event': { text: 'Got {amount}' }, damage: { style: { color: '#00ff00' } } })
		expect(preview.fire('my.event', { amount: 3 })).toBe('Got 3')
		expect(preview.fire('heal')).toBeUndefined()
		preview.floats.clear()
		preview.fire('damage')
		expect(preview.floats.shown[0].color).toBe('#00ff00')
		for (let i = 0; i < 40; i++) preview.draw(project, 800, 600, 0.1)
		expect(preview.busy).toBe(false)
		preview.dispose()
	})
})
