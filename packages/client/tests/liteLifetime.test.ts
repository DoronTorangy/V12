/**
 * The lite twin of `lifetime.test.ts`: the owner of what a part makes (`client/lifetime.ts`), which the lite world and
 * client own their parts by (`LiteWorldView.life`, `LiteGameClient.life`). Taken apart in the reverse order of making,
 * once, every step whatever the one before it did; what is kept after the end taken apart at once. (What it hears of
 * Babylon, `observe`, is Babylon's: nothing of lite hears an `Observable`.)
 */
import { Logger } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { Lifetime } from '#client/client/lifetime'

describe('a lifetime (lifetime.test.ts)', () => {
	it('takes apart what it owns, the last made first, once', () => {
		const done: string[] = []
		const life = new Lifetime()
		const scene = life.own({ dispose: () => done.push('renderer') })
		life.onDispose(() => done.push('listener'))
		life.onDispose(undefined)
		life.own({ dispose: () => done.push('hud') })
		expect(scene).toBeDefined()
		life.dispose()
		life.dispose()
		expect(done).toEqual(['hud', 'listener', 'renderer'])
		expect(life.disposed).toBe(true)
	})

	it('goes on past a step that throws, and says so', () => {
		const said: string[] = []
		const log = new Logger()
		log.to((entry) => said.push(entry.message))
		const done: string[] = []
		const life = new Lifetime('the test', log)
		life.onDispose(() => done.push('first made'))
		life.onDispose(() => {
			throw new Error('no')
		})
		life.dispose()
		expect(done).toEqual(['first made'])
		expect(said).toEqual(['a part of the test could not be disposed'])
	})

	it('takes apart at once what comes after the end', () => {
		const life = new Lifetime()
		life.dispose()
		let late = false
		life.onDispose(() => (late = true))
		expect(late).toBe(true)
		let owned = false
		life.own({ dispose: () => (owned = true) })
		expect(owned).toBe(true)
	})
})
