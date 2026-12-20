/**
 * The game's looks checked against their models in the editor's Problems (RV83): a clip a model has not is a problem
 * of the rule `look-model`, which a map or a game can silence
 */
import { describe, expect, it } from 'vitest'
import { fallbackLook } from '@v12-engine/client'
import { LOOK_MODEL_RULE, lookModelProblems, modelFactsOfAssets } from '#editor/editor/parts/checks'

describe('lookModelProblems', () => {
	const facts = modelFactsOfAssets([
		{ path: 'models/heroes/knight.glb', animations: ['Idle', 'Walking'], parts: ['Body', 'Sword'] },
		{ path: 'models/heroes/rock.glb' }
	])
	const view = (animations: Record<string, string>) => ({
		units: { looks: { knight: { ...fallbackLook, model: { src: 'heroes/knight.glb', scale: 1, animations } } } }
	})

	it('knows the models that are told of, by their path under models/', () => {
		expect(facts).toEqual({ 'heroes/knight.glb': { animations: ['Idle', 'Walking'], parts: ['Body', 'Sword'] } })
	})

	it('says a clip the model has not, as a problem of its rule', () => {
		const problems = lookModelProblems(view({ walk: 'Walkin' }), facts)
		expect(problems).toHaveLength(1)
		expect(problems[0].rule).toBe(LOOK_MODEL_RULE)
		expect(problems[0].message).toContain('Did you mean "Walking"?')
		expect(lookModelProblems(view({ walk: 'Walking' }), facts)).toEqual([])
	})

	it('says nothing before the project has told what its models hold', () => {
		expect(lookModelProblems(view({ walk: 'Walkin' }), {})).toEqual([])
	})
})
