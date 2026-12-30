/**
 * Plays a film of the game's and says what is wrong with each of its shots, and leaves a sheet of its pictures.
 *
 *   node scripts/film-check.mjs opening                      the opening
 *   node scripts/film-check.mjs drowned.kings [more films]   films of a mission: its map is opened first
 *
 * About as long as the films, with the time to load. Of every shot: how far the picture slides after its cut, whom it is of and how much of the time
 * they are out of the frame or behind a hill, what was taken out of its way, blows and spells that are only a clip, and what the kit could not do
 * (`film.notes`). Of every line: whether its speaker's mouth is seen, and how fast it has to be read. What wants a look is marked with `!`.
 *
 *   node scripts/film-check.mjs try.js --map proving         a film to try something with, not in the game: the body of a function given
 *                                                            `cut`, `kit` (all of `kit.ts`), `looks`, `ids` and `makeFilm`, which plays it
 *
 *   --from 40 --until 80   only these seconds of it      --speed 2       how fast it is played: 1.6 when left out, slower is truer
 *   --out <folder>         where the pictures go: a folder of the system's for what is temporary when left out
 *   --at <address>         the dev server: http://localhost:3527     --map <map>   the map a film plays on, where it is not its mission's name
 *   --pictures 2           pictures of each shot: right after the cut, then spread over it
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		from: { type: 'string' },
		until: { type: 'string' },
		out: { type: 'string' },
		speed: { type: 'string' },
		at: { type: 'string' },
		map: { type: 'string' },
		pictures: { type: 'string' }
	}
})
if (!positionals.length) throw new Error('which film? node scripts/film-check.mjs opening | <mission>.<film>')
const { at: server = 'http://localhost:3527', pictures = '2', speed = '1.6' } = values
const [from, until] = [Number(values.from ?? 0), Number(values.until ?? 1e6)]
const [width, height] = (process.env.SIZE ?? '1280x720').split('x').map(Number)

/** Set in the page before anything of the game: looks at the film once a frame */
function watch({ speed, from }) {
	const seen = { frames: [], fx: [], done: false }
	window.filmSeen = seen
	window.filmMade = (film) => {
		if (window.filmNow) return
		window.filmNow = film
		Object.assign(seen, { fx: [], frames: [], done: false })
		film.clock.speed = speed
		const { cut } = film
		const { fx } = cut
		cut.fx = (name, options) => {
			const on = typeof options?.on === 'number' ? options.on : undefined
			const at = options?.at
			seen.fx.push({ time: film.time, name, on, x: at?.x, z: at?.z })
			return fx.call(cut, name, options)
		}
		const play = film.play.bind(film)
		film.play = async () => {
			if (window.filmNow !== film) return play()
			seen.playing = true
			seen.seconds = film.seconds
			try {
				await play()
			} finally {
				if (window.filmNow === film) seen.done = true
			}
		}
		let shot
		const look = () => {
			if (seen.done || window.filmNow !== film) return
			requestAnimationFrame(look)
			const now = film.shotNow
			if (!seen.playing || !now || film.covered) return
			// (a mission's first film begins before the game has its camera)
			const camera = window.game?.camera
			if (!camera) return
			const { pose } = film.poseOf(now, film.time)
			const cut = now !== shot
			shot = now
			const lens = film.lensAt(now, film.time)
			seen.frames.push({
				time: film.time,
				shot: film.shots.indexOf(now),
				cut,
				slide: Math.abs(camera.focusHeight - film.ground(pose.x, pose.z)),
				faces: film.lines
					.filter((line) => line.actor && line.at <= film.time && film.time < line.until)
					.map((line) => {
						const { x, y, z, yaw, open } = line.actor.acting.face
						const { eye, ahead, right, up, high, wide } = lens
						const to = [x - eye.x, y - eye.y, z - eye.z]
						const of = (way) => to[0] * way.x + to[1] * way.y + to[2] * way.z
						const deep = of(ahead)
						const turned = Math.cos(Math.atan2(-to[0], -to[2]) - yaw)
						const framed = x !== 0 && deep > 0.2 && Math.abs(of(right) / deep / wide) < 1 && Math.abs(of(up) / deep / high) < 1
						return {
							line: film.lines.indexOf(line),
							framed: framed && deep < 40,
							seen: framed && turned > -0.1 && !line.actor.covers,
							// how much of the picture's height the head is
							big: 0.35 / deep / high / 2,
							open
						}
					})
			})
		}
		requestAnimationFrame(look)
	}
	if (from) window.filmFrom = from
}

/** In the page, at the end: what each shot and each line was */
function told({ from, until }) {
	const { filmNow: film, filmSeen: seen } = window
	const round = (value, places = 2) => Number(value.toFixed(places))
	const blows = []
	for (const who of film.actors)
		for (const mark of who.marks) {
			const clip = who.clipOf(mark.clip)
			if (mark.loop || !/Attack|Shoot|Throw|^attack$|Bite|Magic|Ultimate|Cast/.test(clip) || /Hit|Idle/.test(clip)) continue
			const long = who.prop.seconds(clip) ?? 1
			const share = who.model?.clips?.[clip]?.marks?.find((each) => each.name === 'hit')?.at ?? 0.45
			const world = mark.at + Math.max(share * long - mark.from, 0) / Math.max(mark.rate, 0.05)
			blows.push({ who, clip, time: film.filmed(world), world, place: who.place(world) })
		}
	const shots = film.shots.map((shot, i) => {
		const frames = seen.frames.filter((frame) => frame.shot === i)
		const clears = shot.clears ?? { things: [], grass: [], units: [], actors: [], subjects: [] }
		const kinds = {}
		for (const { kind } of clears.things) kinds[kind] = (kinds[kind] ?? 0) + 1
		return {
			i,
			from: shot.from,
			until: Math.min(shot.until, film.shots[i + 1]?.from ?? shot.until),
			// (later than that a moving camera goes softly over bumps, which is no slide)
			slide: round(Math.max(0, ...frames.filter((frame) => frame.time < shot.from + 0.15).map((frame) => frame.slide)), 3),
			frames: frames.length,
			// (its first frames, one by one: how far off each was)
			first: frames.slice(0, 8).map((frame) => [round(frame.time), round(frame.slide, 3)]),
			of: clears.subjects.map(({ who, out, buried }) => ({ who, out: round(out), buried: round(buried) })),
			cleared: {
				...kinds,
				...(clears.grass.length && { grass: clears.grass.length }),
				...(clears.units.length && { units: clears.units.length }),
				...(clears.actors.length && { people: clears.actors.map((who) => who.type ?? 'somebody').join(' + ') })
			},
			bare: blows
				.filter(({ who, time, world, place }) => {
					// (what was before the watched seconds was never played, so nobody could see its effects)
					if (time < (from && from + 0.5) || time >= until) return false
					if (time < shot.from || time >= Math.min(shot.until, film.shots[i + 1]?.from ?? Infinity) || !who.seen(world)) return false
					const lens = film.lensAt(shot, time)
					const [dx, dz] = [place.x - lens.eye.x, place.z - lens.eye.z]
					const deep = dx * lens.ahead.x + dz * lens.ahead.z
					if (deep < 0 || deep > 30 || Math.abs((dx * lens.right.x + dz * lens.right.z) / deep / lens.wide) > 1) return false
					return !seen.fx.some(
						(fx) =>
							Math.abs(fx.time - time) < 0.45 && (fx.on === who.prop.id || (fx.x !== undefined && Math.hypot(fx.x - place.x, fx.z - place.z) < 4.5))
					)
				})
				.map(({ who, clip, time }) => `${who.type ?? 'somebody'} ${clip} at ${round(time, 1)}`),
			notes: film.notes.filter(({ at }) => at >= shot.from && at < shot.until).map(({ note }) => note)
		}
	})
	const lines = film.lines.map((line, i) => {
		const faces = seen.frames.flatMap((frame) => frame.faces.filter((face) => face.line === i))
		const frames = Math.max(faces.length, 1)
		return {
			at: round(line.at),
			long: round(line.until - line.at),
			speaker: line.speaker,
			words: line.words,
			rate: round(line.words.split(/\s+/).length / (line.until - line.at), 1),
			acted: !!line.actor,
			framed: round(faces.filter((face) => face.framed).length / frames),
			seen: round(faces.filter((face) => face.seen).length / frames),
			big: round(Math.max(0, ...faces.filter((face) => face.seen).map((face) => face.big)), 3),
			open: round(Math.max(0, ...faces.map((face) => face.open)))
		}
	})
	const within = ({ from: start, at = start }) => at >= from - 0.01 && at < until
	// where the film goes on and no shot does: black, or the shot before standing still
	const empty = []
	let reached = 0
	for (const shot of shots) {
		if (shot.from - reached > 0.5) empty.push({ from: round(reached, 1), until: round(shot.from, 1) })
		reached = Math.max(reached, shot.until)
	}
	if (film.seconds - reached > 0.5) empty.push({ from: round(reached, 1), until: round(film.seconds, 1), end: true })
	const last = Math.max(0, ...film.lines.map((line) => line.until))
	return {
		seconds: round(film.seconds, 1),
		empty: empty.filter((each) => each.until > from && each.from < until),
		cutShort: last > film.seconds + 0.05 ? round(last, 1) : undefined,
		shots: shots.filter((shot) => shot.until > from && within({ at: Math.max(shot.from, from) })),
		lines: lines.filter(within),
		fx: seen.fx.length
	}
}

const browser = await chromium.launch({
	channel: process.env.CHANNEL ?? 'chrome',
	headless: true,
	args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio']
})
try {
	for (const name of positionals)
		await check(name).catch((error) => {
			// (the films after it are looked at all the same)
			console.log(`\n! ${name} could not be looked at: ${error.message}`)
			process.exitCode = 1
		})
} finally {
	await browser.close()
}

async function check(name) {
	const out = values.out ?? join(tmpdir(), 'film-check')
	mkdirSync(out, { recursive: true })
	const page = await browser.newPage({ viewport: { width, height } })
	const wrong = new Set()
	page.on('pageerror', (error) => wrong.add(error.message))
	page.on('console', (message) => message.type() === 'error' && wrong.add(message.text().slice(0, 300)))
	// (the dev server's word of a file saved goes nowhere: the page stays as it was loaded, whoever works beside it)
	await page.routeWebSocket(/./, () => {})
	await page.addInitScript(watch, { speed: Number(speed), from })
	const began = Date.now()
	const opening = name === 'opening'
	const body = name.endsWith('.js') ? readFileSync(name, 'utf8') : undefined
	const map = values.map ?? name.split('.')[0]
	const plain = basename(name, '.js')
	await page.goto(opening ? `${server}/?opening${from ? `&t=${from}` : ''}` : `${server}/?play&map=${map}`, { timeout: 120_000 })
	await page
		.waitForFunction(() => window.game?.state?.tick > 0, undefined, { timeout: 90_000 })
		.catch(() => {
			throw new Error(`the game did not start for ${name}: ${[...wrong].join('\n') || 'nothing was said why'}`)
		})
	if (!opening) {
		// (what the mission plays as it begins makes way)
		await page.waitForTimeout(1500)
		await page.evaluate(
			async ({ name, from, body }) => {
				window.game.skipCinematic?.()
				// (its end shows again whom it had hidden: only then may the next one hide them)
				await new Promise((done) => setTimeout(done, 900))
				// (the mission goes on behind the film: what it says is not to stand under the film's pictures. The film's own lines go another way)
				const { dialog } = window.game.session?.world ?? {}
				if (dialog) dialog.say = () => undefined
				window.filmNow = undefined
				Object.assign(window.filmSeen, { playing: false, done: false })
				if (!body) return void window.game.play(name, from ? { t: from } : undefined)
				const load = (path) => import(path)
				const [kit, ids, { looks }] = await Promise.all(['/src/cinematics/kit.ts', '/src/ids.ts', '/src/cinematics/kit/looks.ts'].map(load))
				const film = new (async () => {}).constructor('cut', 'kit', 'looks', 'ids', 'makeFilm', body)
				const makeFilm = (cut, how) => kit.makeFilm(cut, { ...how, from })
				void window.game.play((cut) => film(cut, kit, looks, ids, makeFilm)).catch((error) => console.error(String(error?.stack ?? error)))
			},
			{ name, from, body }
		)
	}
	await page
		.waitForFunction(() => window.filmSeen.playing, undefined, { timeout: 60_000, polling: 50 })
		.catch(() => {
			throw new Error(`${name} did not begin in a minute: ${[...wrong].join('\n') || 'nothing was said why'}`)
		})
	const shots = await page.evaluate(() =>
		window.filmNow.shots.map(({ from, until }, i, all) => ({ from, until: Math.min(until, all[i + 1]?.from ?? until, window.filmNow.seconds) }))
	)

	const many = Number(pictures)
	const wanted = shots.flatMap(({ from: start, until: end }, shot) =>
		Array.from({ length: many }, (_, i) => ({ shot, time: start + 0.03 + (end - start) * (i / many) * (i ? 1.1 : 1) })).filter(
			({ time }) => time >= from && time < Math.min(until, end)
		)
	)
	const taken = []
	for (const { shot, time } of wanted) {
		const at = await page
			.waitForFunction(
				(time) => {
					const film = window.filmNow
					if (window.filmSeen.done) return -1
					if (film.time < time) return false
					film.clock.held = true
					return film.time
				},
				time,
				{ polling: 'raf', timeout: 120_000 }
			)
			.then((handle) => handle.jsonValue())
		if (at === -1) break
		const file = join(out, `${plain}-${String(shot).padStart(2, '0')}-${at.toFixed(2)}.jpg`)
		await page.screenshot({ path: file, type: 'jpeg', quality: 82 })
		await page.evaluate(() => void (window.filmNow.clock.held = false))
		taken.push({ shot, at, file })
	}
	await page.waitForFunction((until) => window.filmSeen.done || window.filmNow.time >= until, until, { timeout: 120_000 }).catch(() => {})
	const report = await page.evaluate(told, { from, until })
	await page.close()

	say(name, report, wrong, ((Date.now() - began) / 1000).toFixed(0))
	writeFileSync(join(out, `${plain}.json`), JSON.stringify(report, null, '\t'))
	for (const file of await sheets(plain, taken, report, out)) console.log(file)
}

function say(name, { shots, lines, fx, seconds, empty, cutShort }, wrong, took) {
	console.log(`\n${name}: ${shots.length} shots, ${lines.length} lines, ${fx} effects, looked at in ${took} s`)
	for (const shot of shots) {
		const bad = [
			...(shot.slide > 0.05 ? [`slides ${shot.slide} m after the cut`] : []),
			...shot.of.filter(({ out }) => out > 0.4).map(({ who, out }) => `${who} is out of the frame ${Math.round(out * 100)}% of it`),
			...shot.of.filter(({ buried }) => buried > 0.25).map(({ who, buried }) => `the ground is before ${who} ${Math.round(buried * 100)}% of it`),
			...shot.bare.map((blow) => `only a clip: ${blow}`),
			...shot.notes
		]
		const cleared = Object.entries(shot.cleared).map(([kind, count]) => (kind === 'people' ? count : `${count} ${kind}`))
		console.log(
			`${bad.length ? '!' : ' '} ${String(shot.i).padStart(2)} ${shot.from.toFixed(1).padStart(6)}–${shot.until.toFixed(1).padEnd(6)} of ${shot.of.map(({ who }) => who).join(', ') || 'the land'}${cleared.length ? `; out of the way: ${cleared.join(', ')}` : ''}${bad.map((each) => `\n      ! ${each}`).join('')}`
		)
	}
	for (const line of lines) {
		const bad = [
			...(line.framed > 0.2 && line.seen < line.framed * 0.5
				? [`in the picture, and their mouth is seen ${Math.round(line.seen * 100)}% of it`]
				: []),
			...(line.rate > 3.6 ? [`${line.rate} words a second: too fast to read`] : [])
		]
		console.log(
			`${bad.length ? '!' : ' '} ${line.at.toFixed(1).padStart(6)} +${line.long.toFixed(1)} ${line.speaker}${!line.acted ? ' (nobody of the film)' : line.framed ? '' : ' (over another picture)'}: ${line.words}${bad.map((each) => `\n      ! ${each}`).join('')}`
		)
	}
	for (const each of empty)
		console.log(
			`! ${each.from}–${each.until}: no shot for ${(each.until - each.from).toFixed(1)} s${each.end ? ', at the end: the film is longer than its shots (`film.seconds`)' : ''}`
		)
	if (cutShort) console.log(`! the last line ends at ${cutShort}, and the film at ${seconds}`)
	for (const each of [...wrong].slice(0, 8)) console.log('! the page:', each)
}

/** The pictures on sheets of thirty, each under its shot and second, red where something was said of the shot */
async function sheets(name, taken, { shots }, out) {
	const files = []
	const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
	for (let i = 0; i < taken.length; i += 30) {
		const cells = taken.slice(i, i + 30).map(({ shot, at, file }) => {
			const said = shots.find((each) => each.i === shot)
			const bad = said && (said.slide > 0.05 || said.bare.length || said.notes.length || said.of.some((each) => each.out > 0.4 || each.buried > 0.25))
			return `<figure><img src="data:image/jpeg;base64,${readFileSync(file).toString('base64')}"><figcaption${bad ? ' class="bad"' : ''}>${shot} · ${at.toFixed(1)} s</figcaption></figure>`
		})
		await page.setContent(
			`<style>body{margin:8px;background:#111;color:#ddd;font:14px system-ui;display:grid;grid-template-columns:repeat(5,1fr);align-content:start;gap:8px}figure{margin:0}img{width:100%;display:block}.bad{color:#f76}</style>${cells.join('')}`
		)
		const file = join(out, `${name}-sheet${taken.length > 30 ? `-${i / 30 + 1}` : ''}.jpg`)
		await page.screenshot({ path: file, type: 'jpeg', quality: 80, fullPage: true })
		files.push(file)
	}
	await page.close()
	return files
}
