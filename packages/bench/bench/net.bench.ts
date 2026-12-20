/**
 * What snapshot networking costs the host, past the 200 units the engine's `wire.test.ts` measures (architecture review A2): 2, 4
 * and 8 seats, two teams, and 2 observers, × 200, 500 and 1000 footmen that do not die, fighting in the middle of a
 * flat map under fog, every seat a `RemoteSession` over `loopback()`. For each: the host's milliseconds per round of
 * sending, split into capture / quantize / fog / diff / stringify (`SessionHost.takeTiming().parts`), the tick's,
 * bytes a second per seat (raw, and deflated message by message, an upper bound of what permessage-deflate sends), and
 * what is kept per seat for deltas (`frames`). Run with `npm run bench -- net`; `NET=2x200,8x1000` runs only those.
 * `NET_BUFFS=1` puts a buff of 30 s on every footman; `NET_HUD=1` has the rules share all the plates could show
 * (`RuleSettings.hud`: the buffs' seconds left, the abilities' cooldowns, experience), `NET_HUD=buffs,icons` some of it,
 * for what that costs the wire. `NET_ARMY=casters` makes the army one with abilities (RV41): of every four, two
 * footmen, a priest and a sorceress (heal and slow cast by themselves, every ability's cooldown on the wire), and a
 * Oathbreaker and a Stormcaller for each seat, at level 6 with what they could learn learned. `NET_KEYS=1` prints, under each row, what the characters each seat is sent a second
 * carry, field by field (`SessionHostOptions.bytesByKey`: `entity.x`, `entity.own.abilities`, `rest.players`), the
 * largest first.
 */
import { it } from 'vitest'
import { deflateRawSync } from 'node:zlib'
import {
	applyBuff,
	connect,
	createMap,
	createWorldFromMap,
	type GameMap,
	learn,
	loopback,
	type LoopbackEnd,
	type RemoteSession,
	SessionHost,
	setHeroLevel,
	type World
} from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { melee } from 'example/src/games/melee'
import { record } from './record'

/** Melee, its rules sharing everything the plates could show where `NET_HUD` says */
const shared = process.env.NET_HUD?.split(',') ?? []
const every = shared.includes('1')
const game = shared.length
	? {
			...melee,
			settings: {
				...melee.settings,
				hud: {
					shareBuffTimes: every || shared.includes('buffs'),
					shareAbilities:
						every || shared.includes('cooldowns') ? ('cooldowns' as const) : shared.includes('icons') ? ('icons' as const) : ('none' as const),
					shareXp: every || shared.includes('xp')
				}
			}
		}
	: melee

const SIZE = 160
/** Seconds of the fight before measuring, and measured */
const WARM = 3
const MEASURED = 10
const OBSERVERS = 2

function netMap(seats: number): GameMap {
	const map = createMap({ name: 'The wire', width: SIZE, depth: SIZE, game: 'melee' })
	map.players = Array.from({ length: seats }, (_, i) => ({
		id: i + 1,
		name: `Seat ${i + 1}`,
		team: (i % 2) + 1,
		color: [((i * 37) % 100) / 100, ((i * 61) % 100) / 100, ((i * 83) % 100) / 100] as [number, number, number],
		start: { x: SIZE / 2, z: SIZE / 2 }
	}))
	return map
}

/** `units` footmen in all, each seat's a block on its team's side, sent at the other side; a hall each far off, so nobody wins */
function fight(world: World, seats: number, units: number): void {
	const casters = process.env.NET_ARMY === 'casters'
	for (const type of casters ? ['footman', 'priest', 'sorceress', 'oathbreaker', 'stormcaller'] : ['footman'])
		world.redefine('units', type, { stats: { health: 10_000_000 } })
	const each = Math.floor(units / seats)
	const middle = SIZE / 2
	for (let seat = 0; seat < seats; seat++) {
		const player = seat + 1
		const side = seat % 2 === 0 ? -1 : 1
		// the seats of a team one below the other
		const lane = Math.floor(seat / 2) - (seats / 2 - 1) / 2
		world.spawn('townhall', player, { x: side < 0 ? 10 : SIZE - 10, z: 10 + seat * 16 })
		const rows = Math.ceil(Math.sqrt(each / 2))
		const ids: number[] = []
		const held: number[] = []
		for (let i = 0; i < each; i++) {
			const row = i % rows
			const column = Math.floor(i / rows)
			const type = casters && i % 4 === 1 ? 'priest' : casters && i % 4 === 3 ? 'sorceress' : 'footman'
			const footman = world.spawn(type, player, {
				x: middle + side * (6 + column * 1.1),
				z: middle + lane * rows * 1.3 + (row - rows / 2) * 1.1
			})
			if (process.env.NET_BUFFS) applyBuff(world, footman, 'innerFire', 30)
			// the casters stand where they are: a unit with an order does not cast by itself
			if (type === 'footman') ids.push(footman.id)
			else held.push(footman.id)
		}
		if (casters)
			for (const [i, type] of ['oathbreaker', 'stormcaller'].entries()) {
				const hero = world.spawn(type, player, { x: middle + side * 4, z: middle + lane * rows * 1.3 + (i - 0.5) * 2 })
				setHeroLevel(world, hero, 6)
				for (const ability of hero.def.hero?.learns ?? []) learn(world, hero, ability)
				ids.push(hero.id)
			}
		world.issue({ type: 'order', player, entities: ids, order: { type: 'attackMove', point: { x: middle - side * 20, z: middle } } })
		// heal and slow cast by themselves, as a player turns them on
		if (casters) for (const ability of ['heal', 'slow']) world.issue({ type: 'autocast', player, entities: held, ability, enabled: true })
	}
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

interface Row {
	seats: number
	units: number
	tickMs: number
	sendMs: number
	parts: Record<string, number>
	perSeat: number
	deflated: number
	welcome: number
	frames: number
	framesKb: number
	/** What the host counts its kept frames as (`keptBytes` is held to it), per seat */
	countedKb: number
	/** Characters a second per seat by what they carry, with `NET_KEYS` */
	keys?: Record<string, number>
}

async function measure(seats: number, units: number): Promise<Row> {
	const world = await createWorldFromMap({ map: netMap(seats), rules: game, seed: 7 })
	fight(world, seats, units)
	const host = new SessionHost(world, { ownsWorld: true, bytesByKey: !!process.env.NET_KEYS })
	const ends: LoopbackEnd[] = []
	const sessions: RemoteSession[] = []
	for (let seat = 0; seat < seats + OBSERVERS; seat++) {
		const [client, server] = loopback()
		const observer = seat >= seats
		host.connect(observer ? 1 : seat + 1, server, { observer })
		sessions.push(await connect(client, { rules: game }))
		ends.push(server)
	}
	const welcome = ends.reduce((sum, end) => sum + end.bytesSent, 0) / ends.length
	const dt = 1 / world.tickRate
	// the host's ticks and sends, what they sent arrived, every screen given its snapshots
	const run = async (seconds: number) => {
		for (let t = 0; t < seconds; t += dt) {
			host.update(dt)
			await settle()
			for (const session of sessions) session.update(dt)
		}
	}
	await run(WARM)
	host.takeTiming()
	const before = ends.map((end) => end.bytesSent)
	// what the first seat is sent, to deflate: a hook on its end
	const sample: string[] = []
	const first = ends[0]
	const send = first.send.bind(first)
	first.send = (text: string) => {
		if (text.startsWith('{"type":"delta"')) sample.push(text)
		send(text)
	}
	await run(MEASURED)
	const timing = host.takeTiming()
	const perSeat = ends.reduce((sum, end, i) => sum + end.bytesSent - before[i], 0) / ends.length / MEASURED
	const deflated = sample.reduce((sum, text) => sum + deflateRawSync(text).length, 0) / MEASURED
	const kept = (host as unknown as { seats: Set<{ frames: Map<number, unknown> }> }).seats
	let frames = 0
	let framesBytes = 0
	for (const seat of kept) {
		frames += seat.frames.size
		for (const frame of seat.frames.values()) framesBytes += JSON.stringify(frame).length
	}
	const rounds = Math.max(timing.sends, 1)
	const row: Row = {
		seats,
		units,
		tickMs: timing.tickTime / Math.max(timing.ticks, 1),
		sendMs: timing.sendTime / rounds,
		parts: Object.fromEntries(Object.entries(timing.parts).map(([part, ms]) => [part, ms / rounds])),
		perSeat,
		deflated,
		welcome,
		frames: frames / kept.size,
		framesKb: framesBytes / kept.size / 1024,
		countedKb: host.kept().reduce((sum, seat) => sum + seat.bytes, 0) / kept.size / 1024,
		...(timing.keys && {
			keys: Object.fromEntries(Object.entries(timing.keys).map(([key, characters]) => [key, characters / ends.length / MEASURED]))
		})
	}
	for (const session of sessions) session.dispose()
	host.dispose()
	return row
}

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`

it('snapshot networking, by seats and units (A2)', async () => {
	setDebugChecks(false)
	const asked = process.env.NET?.split(',').map((each) => each.split('x').map(Number) as [number, number])
	const cases = asked ?? [2, 4, 8].flatMap((seats) => [200, 500, 1000].map((units) => [seats, units] as [number, number]))
	const lines = [
		'seats+obs units | tick ms | send ms (capture quantize fog diff stringify) | per seat /s raw, deflated | welcome | frames kept/seat (as the host counts them)',
		'--------------- | ------- | --------------------------------------------- | ------------------------- | ------- | -----------------------------------------'
	]
	for (const [seats, units] of cases) {
		const row = await measure(seats, units)
		const { capture, quantize, fog, diff, stringify } = row.parts
		record(`net ${seats}x${units}, tick`, row.tickMs, 'ms')
		record(`net ${seats}x${units}, send`, row.sendMs, 'ms')
		record(`net ${seats}x${units}, per seat a second`, row.perSeat / 1024, 'KB')
		lines.push(
			`${`${seats}+${OBSERVERS}`.padEnd(9)} ${String(units).padStart(5)} | ${row.tickMs.toFixed(2).padStart(7)} | ${row.sendMs.toFixed(2).padStart(7)} (${[capture, quantize, fog, diff, stringify].map((ms) => ms.toFixed(2)).join(' ')}) | ${kb(row.perSeat)}, ${kb(row.deflated)} | ${kb(row.welcome)} | ${row.frames.toFixed(1)}, ${kb(row.framesKb * 1024)} (${kb(row.countedKb * 1024)})`
		)
		process.stdout.write(`${lines.at(-1)}\n`)
		if (row.keys) {
			const largest = Object.entries(row.keys)
				.sort((a, b) => b[1] - a[1])
				.slice(0, Number(process.env.NET_KEYS) > 1 ? Number(process.env.NET_KEYS) : 16)
			lines.push(`    per seat /s: ${largest.map(([key, characters]) => `${key} ${kb(characters)}`).join(', ')}`)
			process.stdout.write(`${lines.at(-1)}\n`)
		}
	}
	process.stdout.write(`\nNET\n${lines.join('\n')}\n`)
}, 1_800_000)
