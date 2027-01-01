/** A match of The Red Centuries over real connections: a server, and two players each in their seat */
import { connect, openSocket, type RemoteSession } from '@v12-engine/engine'
import { GameServer } from '@v12-engine/engine/server'
import { afterAll, describe, expect, it } from 'vitest'
import { laneMap } from '../src/centuries/maps/lane'
import { LINE, SIDES } from '../src/centuries/numbers'
import { matchOn } from '../src/centuries/picks'
import type { MatchTold } from '../src/centuries/report'
import { rules } from '../src/centuries/rules'

const closing: (() => unknown)[] = []
afterAll(async () => {
	for (const close of closing.reverse()) await close()
})

async function until(holds: () => boolean, milliseconds = 8000): Promise<void> {
	const end = performance.now() + milliseconds
	while (!holds()) {
		if (performance.now() > end) throw new Error('it did not come to that in time')
		await new Promise((done) => setTimeout(done, 15))
	}
}

describe('a match online', () => {
	it('seats two, each with a hero of their own, and tells neither the other’s health', async () => {
		const server = await GameServer.start({ mode: matchOn(laneMap()), port: 0, sendRate: LINE.sendRate })
		closing.push(() => server.close())
		const join = async (name: string): Promise<RemoteSession> => {
			const transport = await openSocket(`ws://localhost:${server.port}`)
			closing.push(() => transport.close())
			const joining = connect(transport, { rules: rules.toRules(), limits: LINE.player })
			transport.send(JSON.stringify({ type: 'join', name }))
			return joining
		}
		const sessions = await Promise.all([join('One'), join('Two')])
		expect(sessions.map(({ playerId }) => playerId).sort()).toEqual([SIDES.sworn.seats[0], SIDES.forsworn.seats[0]])
		for (const session of sessions) {
			const heroes = () =>
				[...session.snapshot().entities].filter(({ owner, type }) => owner === session.playerId && !!session.registry.unit(type).hero)
			await until(() => heroes().length === 1)
			const { match } = session.snapshot().report as unknown as { match: MatchTold }
			expect(match.heroes).toHaveLength(2)
			expect(match.heroes.map(({ health }) => health !== undefined).filter(Boolean)).toHaveLength(1)
			// and it goes where it is told
			const [hero] = heroes()
			const to = hero.x + (session.playerId === SIDES.sworn.seats[0] ? -3 : 3)
			session.send({ type: 'order', entities: [hero.id], order: { type: 'move', point: { x: to, z: hero.z } } })
			await until(() => Math.abs(heroes()[0].x - to) < 0.5)
		}
	})
})
