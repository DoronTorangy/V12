/**
 * What a look names that its model does not have (`checkLooks`, RV83): a wrong clip name played nothing and said
 * nothing. Checked against what the manifest tells of the files (`modelFactsOf`)
 */
import { describe, expect, it, vi } from 'vitest'
import { fixtureGame } from '@v12-engine/engine/testing'
import { checkLooks, loadedGame, modelFactsOf } from '#client/client/game'
import { fallbackLook, type ModelDef, type UnitLook } from '#client/client/looks'
import type { GameView } from '#client/client/view'

const manifest = {
	groups: {
		heroes: {
			files: {
				'models/heroes/knight.glb': {
					kind: 'model',
					animations: ['Idle', 'Walking', 'Death'],
					parts: ['Body', 'Sword', 'Shield'],
					nodes: ['hand.r', 'head']
				},
				'models/heroes/rock.glb': { kind: 'model' },
				'sounds/hit.mp3': { kind: 'sound' }
			}
		}
	}
}
const models = modelFactsOf(manifest)
const model = (more: Partial<ModelDef>): ModelDef => ({ src: 'heroes/knight.glb', scale: 1, ...more })
const view = (visual: Partial<UnitLook>): Pick<GameView, 'units'> => ({
	units: { looks: { soldier: { ...fallbackLook, ...visual } } }
})

describe('modelFactsOf', () => {
	it('reads the models by their path under models/, the clips of a model without any as none', () => {
		expect(Object.keys(models)).toEqual(['heroes/knight.glb', 'heroes/rock.glb'])
		expect(models['heroes/rock.glb']).toEqual({ animations: [] })
		expect(models['heroes/knight.glb'].parts).toEqual(['Body', 'Sword', 'Shield'])
	})
})

describe('checkLooks', () => {
	it('says nothing of a look whose clips, parts and nodes are the model’s', () => {
		const ok = model({
			animations: { walk: 'Walking' },
			casts: { smite: 'Idle', sprint: '' },
			hide: ['Shield'],
			points: { hand: { at: 'hand.r' }, launch: {} },
			hold: [
				{ src: 'heroes/knight.glb', at: 'hand.r' },
				{ src: 'heroes/knight.glb', at: 'launch' }
			]
		})
		expect(checkLooks(view({ model: ok, death: { clip: 'Death' } }), models)).toEqual([])
	})

	it('says a wrong clip, part or node, with where and what was most likely meant', () => {
		const wrong = model({
			animations: { walk: 'Walkin' },
			casts: { smite: 'Cast' },
			node: 'Bodyy',
			hide: ['Sword', 'Shild'],
			points: { hand: { at: 'hand.l' } },
			hold: [{ src: 'heroes/knight.glb', at: 'hand.rr' }]
		})
		const problems = checkLooks(view({ model: wrong, looks: { old: model({ animations: { idle: 'Idl' } }) }, death: { clip: 'Dead' } }), models)
		expect(problems.map((problem) => [problem.where, problem.id])).toEqual([
			['view.units.looks.soldier.model.animations.walk', 'Walkin'],
			['view.units.looks.soldier.model.casts.smite', 'Cast'],
			['view.units.looks.soldier.model.node', 'Bodyy'],
			['view.units.looks.soldier.model.hide[1]', 'Shild'],
			['view.units.looks.soldier.model.points.hand.at', 'hand.l'],
			['view.units.looks.soldier.model.hold[0].at', 'hand.rr'],
			['view.units.looks.soldier.looks.old.animations.idle', 'Idl'],
			['view.units.looks.soldier.death.clip', 'Dead']
		])
		expect(problems[0].message).toBe(
			'view.units.looks.soldier.model.animations.walk is "Walkin", which is no clip of its model. Did you mean "Walking"?'
		)
		expect(problems[3].message).toContain('Did you mean "Shield"?')
	})

	it('leaves alone a model it knows nothing of, and a field the facts do not tell', () => {
		expect(checkLooks(view({ model: { src: 'mine/own.glb', scale: 1, animations: { walk: 'Whatever' } } }), models)).toEqual([])
		const bare = modelFactsOf({ groups: { g: { files: { 'models/a.glb': { kind: 'model', animations: ['Run'] } } } } })
		const found = checkLooks(
			view({ model: { src: 'a.glb', scale: 1, node: 'X', hide: ['Y'], points: { p: { at: 'Z' } }, animations: { walk: 'Run' } } }),
			bare
		)
		expect(found).toEqual([])
	})
})

describe('a game whose looks name what its models do not have', () => {
	it('is checked with the models’ facts (checkLooks), not as its view is fetched, which knows no model files', () => {
		const rules = { ...fixtureGame(), id: 'looks-test' }
		const bad: GameView = {
			units: { looks: { soldier: { ...fallbackLook, model: model({ animations: { walk: 'Walkin' } }) } } }
		}
		const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
		expect(checkLooks(bad, models).map((problem) => problem.message)).toEqual([
			expect.stringContaining('"Walkin", which is no clip of its model')
		])
		loadedGame(rules, bad)
		expect(warned).not.toHaveBeenCalled()
		warned.mockRestore()
	})
})

describe('a cast with no gesture', () => {
	it('is read from looks.json as an empty name, and is no problem; any other empty name is refused', async () => {
		const { readLooksEntry } = await import('#client/client/looksFile')
		const entry = readLooksEntry({ height: 1, model: { src: 'k.glb', scale: 1, casts: { sprint: '' } } }, 'k')
		expect(entry.model?.casts).toEqual({ sprint: '' })
		expect(() => readLooksEntry({ height: 1, model: { src: 'k.glb', scale: 1, animations: { walk: '' } } }, 'k')).toThrow('is a name')
		expect(checkLooks(view({ model: model({ casts: { sprint: '' } }) }), models)).toEqual([])
	})
})
