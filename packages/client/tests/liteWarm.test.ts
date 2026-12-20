/**
 * The lite twin of `warm.test.ts`, in part: the warm-up on the renderer of our own (`lite/client/warm.ts`). Its say
 * and its run are the client's, with no renderer in them (`client/warmLook.ts`: `resolveWarm`, `picks`,
 * `runWarmJobs`), run here on the lite means (the frames, the shaders the test renderer was asked for); its pieces are
 * the renderer's: an effect played where the camera looks on the lite `FxView` (its streams made, held for the frames
 * behind the loading screen or stopped at once), a unit type's model read ahead (`UnitsView.prepare`), the
 * transitions' pass (`LiteTransitionPass.warm`); what this renderer has no piece of (shared models by file, a scene's
 * materials) skipped as `unknown`.
 *
 * Not here (the old file's, Babylon's alone): meshes compiled in their passes (`meshesReady`), a material on a plane of
 * its own, a shared model's mesh built, the units' copies built and kept for the units that come up close (a copy is a
 * place in a batch on this renderer), the first-seen report's causes, the shaders each piece made (the renderer makes
 * an effect's pipelines as the frames after it draw it, between the asks a piece's count is taken over).
 */
import { describe, expect, it } from 'vitest'
import { picks, resolveWarm, runWarmJobs, WARM_DEFAULTS, type WarmJob, type WarmMeans, type WarmProgress } from '#client/client/warmLook'
import { type LiteWarmHost, liteFxJobs, liteTransitionJobs, liteUnitJobs, liteWarmFx, runLiteWarm } from '#client/lite/client/warm'
import { stream, system } from './liteFxFixture'

/** The frames as a moment each, no shader counted */
const means: WarmMeans = { nextFrame: (ms) => new Promise((done) => setTimeout(done, Math.min(ms, 5))), shaders: () => 0 }

/** A piece that is ready after `asks` asks, and says what was done with it */
function piece(name: string, asks = 0, log: string[] = []): WarmJob {
	return {
		kind: 'unit',
		name,
		build: () => {
			log.push(`build ${name}`)
			let left = asks
			return { ready: () => left-- <= 0, done: (ready) => log.push(`done ${name} ${ready}`) }
		}
	}
}

describe('the warm-up’s run (warm.test.ts: runWarm, on runWarmJobs)', () => {
	it('builds every piece, compiles them side by side behind the loading screen, and tells each', async () => {
		const log: string[] = []
		const told: WarmProgress[] = []
		const result = await runWarmJobs([piece('a', 2, log), piece('b', 0, log), { kind: 'fx', name: 'c', build: () => 'unknown' }], { onProgress: (progress) => told.push(progress) }, means)
		expect(log.slice(0, 2)).toEqual(['build a', 'build b'])
		expect(log).toContain('done a true')
		expect(result.warmed.map((item) => [item.name, item.ready])).toEqual([
			['b', true],
			['a', true]
		])
		expect(result.skipped).toEqual([{ kind: 'fx', name: 'c', why: 'unknown' }])
		expect(told.map((each) => [each.done, each.total, each.item?.name ?? each.skipped?.name])).toEqual([
			[1, 3, 'c'],
			[2, 3, 'b'],
			[3, 3, 'a']
		])
		expect(result.timedOut).toBe(false)
	})

	it('in the background, one piece at a time, the next once the last is compiled', async () => {
		const log: string[] = []
		await runWarmJobs([piece('a', 1, log), piece('b', 0, log)], { priority: 'background' }, means)
		expect(log).toEqual(['build a', 'done a true', 'build b', 'done b true'])
	})

	it('skips what is not begun in its time, lets go what is not compiled by then, stops on its signal, says a piece that throws failed', async () => {
		const log: string[] = []
		const late = await runWarmJobs([piece('slow', Infinity, log), piece('late', 0, log)], { priority: 'background', budgetMs: 30 }, means)
		expect(log).toEqual(['build slow', 'done slow false'])
		expect(late.skipped).toEqual([{ kind: 'unit', name: 'late', why: 'budget' }])
		expect(late.timedOut).toBe(true)
		const stop = new AbortController()
		stop.abort()
		expect((await runWarmJobs([piece('a'), piece('b')], { signal: stop.signal }, means)).skipped.map((skip) => skip.why)).toEqual(['aborted', 'aborted'])
		const broken: WarmJob = {
			kind: 'model',
			name: 'broken',
			build: () => {
				throw new Error('no')
			}
		}
		const result = await runWarmJobs([broken, piece('a')], {}, means)
		expect(result.skipped).toEqual([{ kind: 'model', name: 'broken', why: 'failed' }])
		expect(result.warmed.map((item) => item.name)).toEqual(['a'])
	})
})

describe('what decides the warm-up behind the loading screen (warm.test.ts)', () => {
	it('is the defaults where nothing says; none where the game, the map or the scene says false; the map over the game, the scene over both', () => {
		expect(resolveWarm(undefined, {})).toEqual({})
		expect(WARM_DEFAULTS).toMatchObject({ units: 'map', colors: 'owners', levels: 'near', copies: 'map', transitions: true, priority: 'block' })
		expect(resolveWarm(false, {})).toBe(false)
		expect(resolveWarm({ units: 'all' }, { map: { warm: false } })).toBe(false)
		expect(resolveWarm(() => false, { scene: 'menu' })).toBe(false)
		expect(resolveWarm({ units: 'all', budgetMs: 2000 }, { map: { warm: { budgetMs: 500, fx: ['spark'] } } }, { priority: 'background' })).toEqual({
			units: 'all',
			budgetMs: 500,
			fx: ['spark'],
			priority: 'background'
		})
		expect(picks(['a'], 'b')).toBe(false)
		expect(picks((item: string) => item.startsWith('a'), 'apple')).toBe(true)
	})
})

/** The lite warm-up's host over the lite effects on the test renderer: what it was asked to read ahead, kept */
function host(more: Partial<LiteWarmHost> = {}) {
	const { fx, renderer } = system()
	fx.defs = { spark: { parts: [{ particles: stream }] }, glowing: { parts: [{ trail: { color: [1, 0.5, 0, 1], width: 0.4, time: 0.5 } }] } }
	const read: string[] = []
	const made: LiteWarmHost = {
		ready: () => renderer.ready(),
		nextFrame: async () => {
			// (a frame of the effects: what they draw made)
			fx.update(1 / 60)
		},
		// (the pipelines the renderer would make: a batch's, a stream's)
		shaders: () => renderer.recorded.shaders.size + renderer.recorded.streams.length,
		fx,
		target: () => ({ x: 0, y: 0, z: 10 }),
		entities: () => [{ isUnit: true, def: { id: 'footman' } }, { isUnit: true, def: { id: 'footman' } }, { isUnit: false, def: { id: 'farm' } }] as never,
		types: () => ['footman', 'knight', 'wisp'],
		modelOf: (type) => (type === 'wisp' ? null : type === 'ghost' ? undefined : ({ src: `${type}.glb` } as never)),
		prepare: async (models) => void read.push(...models.map((model) => model.src)),
		transitions: { warm: () => ({ ready: () => true }) },
		...more
	}
	return { host: made, fx, renderer, read }
}

describe('the pieces on the renderer (warm.test.ts: the pieces, the units’ types)', () => {
	it('plays an effect once where the camera looks and stops it at once, and skips one there is none of', async () => {
		const { host: made, fx, renderer } = host()
		const played: string[] = []
		const play = fx.play.bind(fx)
		fx.play = (effect, options) => (played.push(String(effect)), play(effect, options))
		expect(liteFxJobs(made, 'all', undefined).map((job) => job.name)).toEqual(['glowing', 'spark'])
		expect(liteFxJobs(made, (id) => id === 'glowing', undefined).map((job) => job.name)).toEqual(['glowing'])
		expect(liteFxJobs(made, undefined)).toEqual([])
		const [missing] = liteFxJobs(made, ['missing'])
		expect(missing.build()).toBe('unknown')
		const result = await runWarmJobs(liteFxJobs(made, ['spark']), {}, { nextFrame: made.nextFrame, shaders: () => 0 })
		expect(played).toEqual(['spark'])
		expect(result.warmed).toEqual([expect.objectContaining({ kind: 'fx', name: 'spark', ready: true })])
		// stopped at once: nothing of it plays
		expect(fx.stats().effects).toBe(0)
		expect(renderer.recorded.streams).toBeDefined()
	})

	it('keeps the effects playing for the frames behind the loading screen to draw, their streams made, and stops them as it ends', async () => {
		const { host: made, fx, renderer } = host()
		const held = liteWarmFx()
		const streams = renderer.recorded.streams.length
		const run = runLiteWarm(made, { units: false, transitions: false, fx: 'all' }, {}, held)
		// playing while the frames draw them
		expect(held.playing).toHaveLength(2)
		expect(fx.stats().effects).toBe(2)
		const result = await run
		expect(result.warmed.map((item) => [item.name, item.ready])).toEqual([
			['glowing', true],
			['spark', true]
		])
		// what they draw with was made, with the effects' view and not as they first played (their pipelines off the
		// frame): the particles' streams, the trails'
		expect(renderer.recorded.streams.length).toBe(streams)
		expect(renderer.recorded.streams.map((stream) => stream.options.name)).toEqual(expect.arrayContaining(['particles 0', 'fx trails']))
		expect(held.playing).toEqual([])
		expect(fx.stats().effects).toBe(0)
	})

	it('reads ahead the model of each unit type on the map, or of those asked; none of parts, unknown of no look', async () => {
		const { host: made, read } = host()
		expect(liteUnitJobs(made, undefined).map((job) => job.name)).toEqual(['footman'])
		expect(liteUnitJobs(made, 'all').map((job) => job.name)).toEqual(['footman', 'knight', 'wisp'])
		expect(liteUnitJobs(made, false)).toEqual([])
		const result = await runWarmJobs(liteUnitJobs(made, ['knight', 'wisp', 'ghost']), {}, { nextFrame: made.nextFrame, shaders: () => 0 })
		expect(read).toEqual(['knight.glb'])
		expect(result.warmed).toEqual([expect.objectContaining({ kind: 'unit', name: 'knight', model: 'knight.glb', ready: true })])
		expect(result.skipped).toEqual([
			{ kind: 'unit', name: 'wisp', why: 'none' },
			{ kind: 'unit', name: 'ghost', why: 'unknown' }
		])
	})

	it('makes the transitions’ pass ready, the cut’s by default, none where told not to; skips what it has no piece of', async () => {
		const { host: made } = host()
		expect(liteTransitionJobs(made.transitions, undefined).map((job) => job.name)).toEqual(['cut'])
		expect(liteTransitionJobs(made.transitions, false)).toEqual([])
		expect(liteTransitionJobs(undefined, true)).toEqual([])
		expect(liteTransitionJobs({ warm: () => undefined }, true)[0].build()).toBe('none')
		const result = await runLiteWarm(made, { units: false, models: ['tree.glb'], materials: ['wood'] })
		expect(result.warmed.map((item) => item.kind)).toEqual(['transition'])
		expect(result.skipped).toEqual([
			{ kind: 'model', name: 'tree.glb', why: 'unknown' },
			{ kind: 'material', name: 'wood', why: 'unknown' }
		])
	})
})
