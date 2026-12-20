/**
 * The editor's part of detail by distance (lod-plan D9): the Look panel's Detail settings read the map's over the
 * game's and write the map's, none left none; Full detail is kept with the editor's settings; the words of a level
 */
import type { MapEnvironment } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { detailSettings, MADE_LEVELS } from '#editor/editor/lookSettings'
import { DEFAULT_PREFS, parsePrefs } from '#editor/editor/prefs'
import { levelDraws, levelWhen } from '#editor/ui/detailLevels'

const setting = (id: string, context = {}) => detailSettings(context).find((each) => each.def.id === id)!

describe('the Look panel’s Detail', () => {
	it('reads the map’s over the game’s, and writes the map’s', () => {
		const none: MapEnvironment = {}
		expect(setting('detailLevels').read(none)).toBe('game')
		const made = setting('detailLevels').write(none, 'made')
		expect(made).toEqual({ detail: { levels: MADE_LEVELS } })
		expect(setting('detailLevels').read(made as MapEnvironment)).toBe('made')
		expect(setting('detailLevels').read({ detail: { levels: [{}] } })).toBe('full')
		// as the game says again: nothing of the map's left
		expect(setting('detailLevels').write(made as MapEnvironment, 'game')).toEqual({ detail: undefined })
		// the game's scale shown where the map says none
		expect(setting('detailScale', { detail: { scale: 0.6 } }).read(none)).toBe(0.6)
		expect(setting('detailScale').write(none, 0.5)).toEqual({ detail: { scale: 0.5 } })
		// no limit is none
		expect(setting('detailCull').write({ detail: { cull: 200 } }, 0)).toEqual({ detail: undefined })
		expect(setting('detailShadowBias').write(none, 1)).toEqual({ detail: { shadowBias: 1 } })
		// drawn ahead past the view: the game's shown, the map's written, as the game says again none
		expect(setting('detailPreload', { detail: { preload: 12 } }).read(none)).toBe(12)
		expect(setting('detailPreload').write(none, 16)).toEqual({ detail: { preload: 16 } })
		expect(setting('detailPreload', { detail: { preload: 12 } }).write(none, 12)).toEqual({ detail: undefined })
		expect(setting('detailPreload', { detail: { preload: 12 } }).write(none, 0)).toEqual({ detail: { preload: 0 } })
	})
})

describe('the editor’s Full detail', () => {
	it('is kept with its settings, off when nothing was said', () => {
		expect(DEFAULT_PREFS.fullDetail).toBe(false)
		expect(parsePrefs(JSON.stringify({ fullDetail: true })).fullDetail).toBe(true)
		expect(parsePrefs(JSON.stringify({ fullDetail: 'yes' })).fullDetail).toBe(false)
	})
})

describe('the editor’s Frame budget', () => {
	it('is kept with its settings, 6 ms when nothing was said, 0 for no limit', () => {
		expect(DEFAULT_PREFS.frameBudget).toBe(6)
		expect(parsePrefs(JSON.stringify({ frameBudget: 4 })).frameBudget).toBe(4)
		expect(parsePrefs(JSON.stringify({ frameBudget: 0 })).frameBudget).toBe(0)
		expect(parsePrefs(JSON.stringify({ frameBudget: -3 })).frameBudget).toBe(0)
		expect(parsePrefs(JSON.stringify({ frameBudget: 'lots' })).frameBudget).toBe(6)
	})
})

describe('the Model view’s size', () => {
	it('is kept with the settings as far as it can be read, as the panel is when nothing was said', () => {
		expect(DEFAULT_PREFS.modelView).toBeUndefined()
		expect(parsePrefs(JSON.stringify({ modelView: { width: 420.4, height: 300 } })).modelView).toEqual({ width: 420, height: 300 })
		expect(parsePrefs(JSON.stringify({ modelView: { height: 5 } })).modelView).toEqual({ width: undefined, height: 80 })
		expect(parsePrefs(JSON.stringify({ modelView: { width: 'big' } })).modelView).toBeUndefined()
		expect(parsePrefs(JSON.stringify({ modelView: 3 })).modelView).toBeUndefined()
	})
})

describe('the words of a level', () => {
	it('say what it draws and when', () => {
		expect([levelDraws({}, 0), levelWhen({}, 0)]).toEqual(['Full', 'up close'])
		expect([levelDraws({ ratio: 0.4, from: 40 }, 1), levelWhen({ ratio: 0.4, from: 40 }, 1)]).toEqual(['40% of it', 'from 40 cells'])
		expect(levelDraws({ draw: 'none', from: 200 }, 2)).toBe('Nothing')
		expect(levelDraws({ draw: 'impostor' }, 2)).toBe('A picture')
		expect(levelDraws({ from: 25, draw: 'baked' }, 1)).toBe('A copy of the crowd')
		expect(levelDraws({ model: 'trees/bush.glb' }, 1)).toBe('trees/bush.glb')
		expect(levelWhen({ under: 30, region: '!north' }, 1)).toBe('under 30 px, or out of north')
	})
})
