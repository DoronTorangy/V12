/**
 * Every mission comes out the same: played twice from the same start, and saved halfway, loaded and played on beside
 * the one that was not (`checkDeterminism`), for thirty seconds of play from its start
 */
import { checkDeterminism } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { MISSIONS } from '../src/game/missions'
import { maps } from '../src/maps'
import { rules } from '../src/rules'
import { mission } from './mission'

describe('every mission', () => {
	// all seventeen, Books I and II: each mission whose map is made (a mission without one has nothing to play)
	it.each(Object.keys(MISSIONS).filter((map) => maps[map]))('%s comes out the same twice, and from a save made halfway', async (map) => {
		const report = await checkDeterminism(() => mission(map), { ticks: 30 * 30, from: 15 * 30, rules })
		expect(report.twice, JSON.stringify(report.twice)).toBeNull()
		expect(report.fromSave, JSON.stringify(report.fromSave)).toBeNull()
	})
})
