/**
 * What the dev sandbox's world costs to tell the page it is played in, as its worker does (`serveWorld`): the full
 * sandbox (`devWorld`, ~5,800 entities), one seat sent every tick, idle and then with enemy waves sent at the base and
 * the player's army at them. For each: the tick, the host's round of sending (capture / quantize / fog / diff /
 * stringify), and the page's milliseconds to take a snapshot in (what the transport hands the session: parse, rebuild,
 * ack), each per snapshot. Run with `npm run bench -- transport`
 */
import { it } from 'vitest'
import { composeGame, connect, loopback, type RemoteSession, SessionHost } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { melee } from 'example/src/games/melee'
import { devWorld } from 'example/src/scenes/devWorld'
import { sandboxTools } from 'example/src/scenes/sandboxCommands'
import { Session } from 'node:inspector/promises'
import { record } from './record'

/** Self milliseconds by function of what ran inside `during` (`TRANSPORT_PROFILE=1`), the top ones printed */
async function profiled(during: () => Promise<void>): Promise<void> {
	if (!process.env.TRANSPORT_PROFILE) return during()
	const inspector = new Session()
	inspector.connect()
	await inspector.post('Profiler.enable')
	await inspector.post('Profiler.setSamplingInterval', { interval: 100 })
	await inspector.post('Profiler.start')
	await during()
	const { profile } = await inspector.post('Profiler.stop')
	inspector.disconnect()
	const byId = new Map(profile.nodes.map((node) => [node.id, node]))
	const self = new Map<string, number>()
	for (let i = 0; i < profile.samples!.length; i++) {
		const frame = byId.get(profile.samples![i])!.callFrame
		const key = `${frame.functionName || '(anon)'} ${frame.url.replace(/^.*\/src\//, '')}:${frame.lineNumber + 1}`
		self.set(key, (self.get(key) ?? 0) + (profile.timeDeltas![i] ?? 0) / 1000)
	}
	for (const [key, ms] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 25)) process.stdout.write(`   ${ms.toFixed(0).padStart(6)} ms  ${key}\n`)
}

const IDLE = 6
const FIGHT = 12
const WAVES = 6

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

it('the dev sandbox told to its page, as its worker does', async () => {
	setDebugChecks(false)
	const game = composeGame(melee, [sandboxTools])
	const ground = await devWorld(game, { old: 'full' })
	const { world } = ground
	const host = new SessionHost(world, { ownsWorld: true, sendRate: world.tickRate, dropSilentAfter: Infinity })
	const [client, server] = loopback()
	// the page's side timed: what the transport hands the session, each message
	let took = 0
	let taken = 0
	let parsed = 0
	const onMessage = client.onMessage.bind(client)
	client.onMessage = (handler) =>
		onMessage((text) => {
			const p0 = performance.now()
			JSON.parse(text)
			parsed += performance.now() - p0
			const began = performance.now()
			handler(text)
			took += performance.now() - began
			taken++
		})
	host.connect(ground.human, server, { inOrder: process.env.IN_ORDER !== '0' })
	const session: RemoteSession = await connect(client, { rules: game })
	// the page's copy of the map brought up to date with each snapshot, timed on its own
	let synced = 0
	let whole = 0
	const map = (session as unknown as { map: Record<'sync' | 'change', (...args: unknown[]) => void> }).map
	for (const name of ['sync', 'change'] as const) {
		const was = map[name].bind(map)
		map[name] = (...args) => {
			const began = performance.now()
			was(...args)
			synced += performance.now() - began
			if (name === 'sync') whole++
		}
	}
	const dt = world.dt
	const run = async (seconds: number) => {
		for (let t = 0; t < seconds; t += dt) {
			host.update(dt)
			await settle()
			session.update(dt)
		}
	}
	const phase = async (name: string, seconds: number) => {
		host.takeTiming()
		took = 0
		taken = 0
		parsed = 0
		synced = 0
		whole = 0
		await profiled(() => run(seconds))
		const timing = host.takeTiming()
		const rounds = Math.max(timing.sends, 1)
		const parts = Object.entries(timing.parts).map(([part, ms]) => `${part} ${(ms / rounds).toFixed(2)}`)
		const line =
			`${name.padEnd(5)} ${world.entities.size} entities | tick ${(timing.tickTime / Math.max(timing.ticks, 1)).toFixed(2)} ms` +
			` | send ${(timing.sendTime / rounds).toFixed(2)} ms (${parts.join(', ')}) | ${(timing.bytes / rounds / 1024).toFixed(1)} KB` +
			` | page take ${(took / Math.max(taken, 1)).toFixed(2)} ms (JSON.parse alone ${(parsed / Math.max(taken, 1)).toFixed(3)}, map sync ${(synced / Math.max(taken, 1)).toFixed(2)}, whole ${whole}/${taken})`
		process.stdout.write(`${line}\n`)
		record(`transport ${name}, send`, timing.sendTime / rounds, 'ms')
		record(`transport ${name}, take`, took / Math.max(taken, 1), 'ms')
	}
	await run(3)
	await phase('idle', IDLE)
	const enemy = ground.enemy!
	const base = ground.base
	const theirs = ground.enemyBase ?? { x: base.x + 60, z: base.z + 60 }
	const gap = Math.hypot(theirs.x - base.x, theirs.z - base.z) || 1
	// the waves are a debug command: the enemy's seat may use them
	world.debugPlayers.add(enemy)
	for (let i = 0; i < WAVES; i++) {
		const along = 28 + i * 5
		const from = { x: base.x + ((theirs.x - base.x) / gap) * along, z: base.z + ((theirs.z - base.z) / gap) * along }
		world.issue({ type: 'sandbox.wave', player: enemy, owner: enemy, from, to: base } as never)
	}
	const mine = [...world.entities.values()]
		.filter((e) => e.owner === ground.human && e.isUnit && e.def.attacks?.length && !e.def.harvester)
		.map((e) => e.id)
	world.issue({ type: 'order', player: ground.human, entities: mine, order: { type: 'attackMove', point: base }, queue: false } as never)
	await run(2)
	await phase('fight', FIGHT)
	session.dispose()
	host.dispose()
}, 600_000)
