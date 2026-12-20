/**
 * What unit types look like as data (`looks.json`, written by the editor's model setup): checked when read, laid
 * over what a game's view says in code, and written by the dev server into the game's folder and nowhere else
 */
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as engine from '@v12-engine/engine'
import { answer } from '../plugin/editorFiles'
import * as looksModule from '@v12-engine/client/looks-file'
import { laidFile, layFiles, looksOfCopies, ownLooks } from '@v12-engine/client'
import { readLooksFile, LOOKS_FILE, looksText, layLooks } from '@v12-engine/client/looks-file'
import type { UnitLooks } from '@v12-engine/client'

const lich = {
	height: 2.2,
	model: {
		src: 'units/lich.glb',
		scale: 0.9,
		turn: Math.PI,
		animations: { walk: 'Walking_A' },
		stride: 2.5,
		clips: {
			Attack: {
				marks: [
					{ name: 'hit', at: 0.4 },
					{ name: 'fx:flash', at: 0.5 }
				],
				loop: { from: 0.2, to: 0.9 }
			}
		},
		blends: [{ from: 'idle', to: 'Attack', seconds: 0.05 }, { seconds: 0.2 }]
	}
}

describe('a looks file', () => {
	it('is read with only what a look has, and refused when it is wrong', () => {
		expect(readLooksFile({ lich })).toEqual({ lich })
		// what is not of a look is left out
		expect(readLooksFile({ lich: { ...lich, onDeath: 'boom', model: { ...lich.model, extra: 1 } } })).toEqual({ lich })
		for (const wrong of [
			{ lich: { model: { src: '../../secret.glb', scale: 1 } } },
			{ lich: { model: { src: 'units/lich.fbx', scale: 1 } } },
			{ lich: { height: 'tall' } },
			{ lich: { model: { src: 'units/lich.glb', scale: 1, animations: { dance: 'Dance' } } } },
			{ '../evil': lich },
			[]
		]) {
			expect(() => readLooksFile(wrong), JSON.stringify(wrong)).toThrow()
		}
	})

	it('keeps what a model says of its clips and its blends, and refuses hitAt, which the hit mark replaced (AN2)', () => {
		expect(readLooksFile({ lich }).lich.model).toEqual(lich.model)
		expect(() => readLooksFile({ lich: { ...lich, model: { ...lich.model, hitAt: 0.4 } } })).toThrow(/hit mark/)
		for (const wrong of [
			{ clips: [] },
			{ clips: { Attack: { marks: [{ name: 'hit' }] } } },
			{ clips: { Attack: { marks: [{ at: 0.4 }] } } },
			{ clips: { Attack: { loop: { from: 0.5, to: 0.2 } } } },
			{ clips: { Attack: { loop: [0, 1] } } },
			{ blends: { seconds: 1 } },
			{ blends: [{ from: 'idle' }] },
			{ blends: [{ seconds: 'slow' }] }
		]) {
			expect(() => readLooksFile({ lich: { ...lich, model: { ...lich.model, ...wrong } } }), JSON.stringify(wrong)).toThrow()
		}
		// a share is held within the clip
		expect(
			readLooksFile({ lich: { model: { src: 'a.glb', scale: 1, clips: { A: { marks: [{ name: 'hit', at: 2 }] } } } } }).lich.model?.clips
		).toEqual({
			A: { marks: [{ name: 'hit', at: 1 }] }
		})
	})

	it('keeps the points of a model, and refuses ones that are wrong', () => {
		const points = { launch: { at: 'hand.r', offset: [0, 0.4, 0.1] }, overhead: { offset: [0, 2, 0] } }
		const model = { ...lich.model, points }
		expect(readLooksFile({ lich: { ...lich, model: { ...model, points: { ...points, top: { offset: [0, 1, 0], extra: 1 } } } } })).toEqual({
			lich: { ...lich, model: { ...model, points: { ...points, top: { offset: [0, 1, 0] } } } }
		})
		for (const wrong of [{ launch: { offset: [0, 1] } }, { launch: { at: '' } }, { 'no good': {} }, { launch: 'hand' }, []]) {
			expect(() => readLooksFile({ lich: { ...lich, model: { ...lich.model, points: wrong } } }), JSON.stringify(wrong)).toThrow()
		}
	})

	it('keeps a building’s rally flag as data, or none, and refuses one that is wrong (RV64)', () => {
		const flag = { model: { src: 'props/banner.glb', scale: 1 }, color: [1, 0.8, 0.2], scale: 1.5 }
		expect(readLooksFile({ barracks: { rallyFlag: flag } })).toEqual({ barracks: { rallyFlag: flag } })
		expect(readLooksFile({ barracks: { rallyFlag: false } })).toEqual({ barracks: { rallyFlag: false } })
		for (const wrong of [true, { scale: 0 }, { color: [1, 1] }, { model: { src: '../x.glb', scale: 1 } }]) {
			expect(() => readLooksFile({ barracks: { rallyFlag: wrong } }), JSON.stringify(wrong)).toThrow()
		}
	})

	it('is written in order, a type a line block', () => {
		const text = looksText({ zombie: { height: 1 }, lich })
		expect(text.indexOf('lich')).toBeLessThan(text.indexOf('zombie'))
		expect(JSON.parse(text)).toEqual({ lich, zombie: { height: 1 } })
	})

	it('lays its looks over the code, which keeps what the file does not say', () => {
		const onDeath = () => ({})
		const code: UnitLooks = {
			lich: { height: 1.4, shapes: [], model: { src: 'units/lich.glb', scale: 1, hide: ['Staff'], glow: 0.5 }, onDeath },
			knight: { height: 1.6, shapes: [], model: { src: 'units/knight.glb', scale: 1, hide: ['Shield'] } }
		}
		const merged = layLooks(code, {
			lich,
			knight: { model: { src: 'units/barbarian.glb', scale: 1.1 } },
			golem: { height: 3, model: { src: 'units/golem.glb', scale: 2 } }
		})
		// the same file: over the code's model, which keeps what the file does not say
		expect(merged.lich.model).toEqual({ ...lich.model, hide: ['Staff'], glow: 0.5 })
		expect(merged.lich.height).toBe(2.2)
		expect(merged.lich.onDeath).toBe(onDeath)
		// another file: its own, without the meshes the code hid of the other
		expect(merged.knight.model).toEqual({ src: 'units/barbarian.glb', scale: 1.1 })
		expect(merged.knight.height).toBe(1.6)
		// a type only the file has
		expect(merged.golem).toMatchObject({ height: 3, shapes: [], model: { src: 'units/golem.glb' } })
		// the code's set is as it was
		expect(code.lich.height).toBe(1.4)
	})
})

describe('far off, copies of one mesh or a skeleton of its own (FH4)', () => {
	it('is read as yes, no or a distance, refused otherwise, and laid over the code’s', () => {
		expect(readLooksFile({ a: { baked: false }, b: { baked: { near: 30 } }, c: { baked: true } })).toEqual({
			a: { baked: false },
			b: { baked: { near: 30 } },
			c: { baked: true }
		})
		expect(() => readLooksFile({ a: { baked: 'far' } })).toThrow(/true, false, or \{ near \}/)
		expect(() => readLooksFile({ a: { baked: { near: -1 } } })).toThrow(/0 or more/)
		const code = { a: { height: 1, shapes: [], baked: true }, b: { height: 1, shapes: [] } } as unknown as UnitLooks
		const laid = layLooks(code, { a: { baked: false }, b: { baked: { near: 30 } } })
		expect(laid.a.baked).toBe(false)
		expect(laid.b.baked).toEqual({ near: 30 })
		// the file silent: the code's
		expect(layLooks(code, { a: { height: 2 } }).a.baked).toBe(true)
	})
})

describe('how a type is drawn by its distance, as data', () => {
	it('is read as levels of numbers, a picture or nothing, refused otherwise, and laid over the code’s', () => {
		const levels = [{}, { ratio: 0.4, from: 40 }, { draw: 'none' as const, from: 200 }]
		expect(readLooksFile({ a: { detail: levels }, b: { detail: [{}] } })).toEqual({ a: { detail: levels }, b: { detail: [{}] } })
		expect(() => readLooksFile({ a: { detail: 'far' } })).toThrow(/list of levels/)
		expect(() => readLooksFile({ a: { detail: [3] } })).toThrow(/is a level/)
		expect(() => readLooksFile({ a: { detail: [{ from: 'far' }] } })).toThrow(/detail\[0\]\.from/)
		expect(() => readLooksFile({ a: { detail: [{ draw: 'baked' }] } })).toThrow(/none or impostor/)
		const code = { a: { height: 1, shapes: [], detail: [{}, { ratio: 0.1, from: 10 }] } } as unknown as UnitLooks
		expect(layLooks(code, { a: { detail: [{}] } }).a.detail).toEqual([{}])
		// the file silent: the code's
		expect(layLooks(code, { a: { height: 2 } }).a.detail).toEqual([{}, { ratio: 0.1, from: 10 }])
	})
})

describe('how a type dies, goes up and looks hurt, as data (effects F2)', () => {
	const death = {
		fx: [{ fx: 'explosion', point: 'roof', delay: 0.2 }],
		collapse: { look: 'topple', time: 2, dust: true },
		remains: { model: 'ruins.glb', time: 30 },
		how: { burnt: { fx: 'fire' } }
	}
	const construction = {
		motion: 'reveal',
		stages: [
			{ at: 0, model: 'site.glb', fx: 'dust' },
			{ at: 0.8, show: ['roof'] }
		],
		done: { fx: 'dust' },
		upgrade: { motion: 'rise' }
	}
	const damaged = [
		{ below: 0.5, fx: 'smoke', at: 'roof' },
		{ below: 0.25, model: { src: 'burnt.glb', scale: 1 } }
	]

	it('is read with only what each has, and refused when it is wrong', () => {
		expect(readLooksFile({ farm: { death, construction, damaged } })).toEqual({ farm: { death, construction, damaged } })
		expect(() => readLooksFile({ farm: { death: { fall: true } } })).toThrow(/no such field/)
		expect(() => readLooksFile({ farm: { death: { how: { burnt: { colour: 1 } } } } })).toThrow(/no such field/)
		expect(() => readLooksFile({ farm: { construction: { motion: 'spin' } } })).toThrow(/motion/)
		expect(() => readLooksFile({ farm: { construction: { stages: [{ show: ['roof'] }] } } })).toThrow(/number/)
		expect(() => readLooksFile({ farm: { construction: { upgrade: { cancelled: {} } } } })).toThrow(/no such field/)
		expect(() => readLooksFile({ farm: { damaged: [{ below: 0.5, model: { src: '../x.glb' } }] } })).toThrow(/GLB/)
		expect(() => readLooksFile({ farm: { damaged: { below: 1 } } })).toThrow(/list/)
	})

	it("is laid over the code's, in place of how the code decides each death", () => {
		const onDeath = () => ({})
		const code: UnitLooks = { farm: { height: 2, shapes: [], onDeath, death: 'shatter', damaged: [{ below: 0.9, fx: 'fire' }] } }
		const merged = layLooks(code, { farm: { death: death as never, damaged } })
		expect(merged.farm.death).toEqual(death)
		expect(merged.farm.onDeath).toBeUndefined()
		expect(merged.farm.damaged).toEqual(damaged)
		expect(merged.farm.height).toBe(2)
		// what the code said, for the editor: kept by the view the file is laid over
		expect(
			laidFile(
				layFiles(
					{
						units: { looks: code }
					},
					[[LOOKS_FILE, { farm: { death } }]]
				),
				LOOKS_FILE
			)?.code.units?.looks
		).toBe(code)
		expect(layLooks(code, {}).farm.onDeath).toBe(onDeath)
	})
})

describe('a type’s icon, portrait and sounds, as data (campaign plan RC4)', () => {
	const entry = {
		icon: 'units/lich.png',
		portrait: { picture: 'portraits/lich.png', distance: 1.5, talk: 'Talk' },
		sounds: { select: 'lichWhat', attack: 'frost', voice: { move: 'lichMove', abilities: { nova: 'lichNova' } } }
	}

	it('is read with only what each has, and refused when it is wrong', () => {
		expect(readLooksFile({ lich: entry })).toEqual({ lich: entry })
		expect(readLooksFile({ lich: { sounds: { select: 'a', nonsense: 'b', voice: { respond: 'c' } } } })).toEqual({
			lich: { sounds: { select: 'a', voice: {} } }
		})
		for (const wrong of [
			{ lich: { icon: '../secret.png' } },
			{ lich: { icon: 3 } },
			{ lich: { sounds: 'loud' } },
			{ lich: { sounds: { select: '../x' } } },
			{ lich: { sounds: { voice: { move: 4 } } } }
		])
			expect(() => readLooksFile(wrong)).toThrow()
	})

	it('is laid over the view’s icons and sounds, the code’s sounds kept where the file says nothing, the code’s voice too', () => {
		const respond = () => null
		const view = layFiles(
			{
				units: { looks: { lich: { height: 2, shapes: [] } } },
				hud: { icons: { units: { lich: 'old.png', ghoul: 'ghoul.png' } } },
				sounds: { types: { lich: { death: 'scream', select: 'oldWhat', voice: { attack: 'die', respond } } } }
			} as never,
			[[LOOKS_FILE, { lich: entry }]]
		) as unknown as {
			hud: { icons: { units: Record<string, string>; portraits: Record<string, string> } }
			sounds: { types: Record<string, Record<string, unknown>> }
		}
		expect(view.hud.icons.units).toEqual({ lich: 'units/lich.png', ghoul: 'ghoul.png' })
		expect(view.hud.icons.portraits).toEqual({ lich: 'portraits/lich.png' })
		// its live portrait's framing and clips on its look (DL1), its picture the HUD's
		expect((view as unknown as { units: { looks: Record<string, { portrait?: unknown }> } }).units.looks.lich!.portrait).toEqual({
			distance: 1.5,
			talk: 'Talk'
		})
		expect(view.sounds.types.lich).toEqual({
			death: 'scream',
			select: 'lichWhat',
			attack: 'frost',
			voice: { attack: 'die', respond, move: 'lichMove', abilities: { nova: 'lichNova' } }
		})
		// a file that says no picture and no sound changes neither
		const plain = layFiles({ units: { looks: {} }, hud: { icons: { units: { a: 'a.png' } } } } as never, [
			[LOOKS_FILE, { lich: { height: 1 } }]
		]) as unknown as {
			hud: { icons: { units: Record<string, string> } }
			sounds?: unknown
		}
		expect(plain.hud.icons.units).toEqual({ a: 'a.png' })
		expect(plain.sounds).toBeUndefined()
	})

	it('is a copy’s where it has none of its own', () => {
		const view = layFiles({ units: { looks: {} }, hud: { icons: {} }, sounds: { types: {} } } as never, [[LOOKS_FILE, { lich: entry }]])
		const own = ownLooks(view as never)
		const registry = engine.createRegistry({
			id: 'copies',
			name: 'Copies',
			units: [
				{ id: 'lich', name: 'Lich', kind: 'unit', radius: 0.5, stats: { health: 100 }, sight: 8 },
				{ id: 'archlich', name: 'Archlich', kind: 'unit', radius: 0.5, stats: { health: 100 }, sight: 8, basedOn: 'lich' }
			]
		})
		looksOfCopies(own, registry)
		expect(own.hud!.icons!.units!.archlich).toBe('units/lich.png')
		expect(own.hud!.icons!.portraits!.archlich).toBe('portraits/lich.png')
		expect(own.sounds!.types!.archlich).toMatchObject({ select: 'lichWhat' })
	})
})

describe('the dev server', () => {
	let root: string
	const files = { ...engine, ...looksModule }
	beforeEach(async () => {
		root = await mkdtemp(join(tmpdir(), 'vg-looks-'))
		await mkdir(join(root, 'src/games/test'), { recursive: true })
	})
	afterEach(() => rm(root, { recursive: true, force: true }))

	it('reads and writes a game looks.json a type at a time', async () => {
		expect((await answer(files, root, 'GET', 'looks?game=test')).body).toEqual({})
		const put = await answer(files, root, 'PUT', 'looks?game=test&type=lich', JSON.stringify(lich))
		expect(put.status).toBe(200)
		await answer(files, root, 'PUT', 'looks?game=test&type=zombie', JSON.stringify({ height: 1 }))
		const written = JSON.parse(await readFile(join(root, 'src/games/test/looks.json'), 'utf8'))
		expect(written).toEqual({ lich, zombie: { height: 1 } })
		// nothing takes it out
		await answer(files, root, 'PUT', 'looks?game=test&type=zombie', '')
		expect((await answer(files, root, 'GET', 'looks?game=test')).body).toEqual({ lich })
		// a picture and sounds of its own (campaign plan RC4)
		const own = { ...lich, icon: 'units/lich.png', sounds: { select: 'lichWhat' } }
		expect((await answer(files, root, 'PUT', 'looks?game=test&type=lich', JSON.stringify(own))).status).toBe(200)
		expect((await answer(files, root, 'GET', 'looks?game=test')).body).toEqual({ lich: own })
	})

	it("writes the game's data of every kind the engine keeps (races too)", async () => {
		for (const kind of engine.DATA_KINDS) {
			const put = await answer(files, root, 'PUT', `data?game=test&kind=${kind}&id=one`, JSON.stringify({ name: 'One' }))
			expect(put.status, kind).toBe(200)
		}
		const written = JSON.parse(await readFile(join(root, 'src/games/test/data.json'), 'utf8'))
		expect(Object.keys(written).sort()).toEqual([...engine.DATA_KINDS].sort())
		expect((await answer(files, root, 'PUT', 'data?game=test&kind=spells&id=one', '{}')).status).toBe(400)
	})

	it('answers each thing by its route: nothing called so is 404, a method it has not 405, and ping needs no game', async () => {
		expect(await answer(files, root, 'GET', 'ping')).toEqual({ status: 200, body: { editor: true } })
		expect((await answer(files, root, 'GET', 'nothing?game=test')).status).toBe(404)
		expect((await answer(files, root, 'GET', 'constructor?game=test')).status).toBe(404)
		expect(await answer(files, root, 'DELETE', 'data?game=test')).toEqual({
			status: 405,
			body: { error: "The editor cannot DELETE the game's data" }
		})
		expect((await answer(files, root, 'POST', 'map?game=test&name=road', '{}')).status).toBe(405)
		expect((await answer(files, root, 'GET', 'map?game=test&name=../road')).status).toBe(400)
		expect((await answer(files, root, 'GET', 'map-version?game=test&name=road')).body).toEqual({ version: null })
		expect((await answer(files, root, 'GET', 'folder?game=test')).body).toEqual({ folder: 'src/games/test' })
	})

	it('writes nothing that is not a look, or for no type', async () => {
		expect((await answer(files, root, 'PUT', 'looks?game=test&type=lich', JSON.stringify({ model: { src: '../x.glb', scale: 1 } }))).status).toBe(400)
		expect((await answer(files, root, 'PUT', 'looks?game=test&type=../x', JSON.stringify(lich))).status).toBe(400)
		expect((await answer(files, root, 'PUT', 'looks?game=nope&type=lich', JSON.stringify(lich))).status).toBe(404)
	})
})

describe("a looks file's model lights", () => {
	it('are read as a model gives them, and refused where they are not lights', () => {
		const torch = {
			name: 'torch',
			at: 'hand.right',
			offset: [0, 0.4, 0],
			color: [1, 0.6, 0.3],
			range: 6,
			flicker: { amount: 0.3, speed: 1.4 },
			when: 'night'
		}
		const file = readLooksFile({ footman: { model: { src: 'units/knight.glb', scale: 1, lights: [torch, { kind: 'spot', angle: 0.5 }] } } })
		expect(file.footman.model?.lights).toEqual([torch, { kind: 'spot', angle: 0.5 }])
		expect(() => readLooksFile({ footman: { model: { src: 'units/knight.glb', lights: [{ when: 'sometimes' }] } } })).toThrow(/night or always/)
		expect(() => readLooksFile({ footman: { model: { src: 'units/knight.glb', lights: [{ color: [1, 1] }] } } })).toThrow(/three numbers/)
	})
})
