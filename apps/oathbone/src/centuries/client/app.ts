/** The client as an app of scenes: the first screen with all that opens over it, the heroes, the Vigil, and the match */
import { applyTokens } from '@v12-engine/client'
import { type Scene, startApp } from '@v12-engine/client/app'
import { hudTheme } from '../../look/hud'
import { curtain } from '../../menu/stage/curtain'
import { everybody, seatOf } from './draft'
import { keep, kept, partOf } from './kit'
import { game, matchScene, seatAt, type Setup, setUp } from './playing'
import { galleryScene } from './screens/gallery'
import { homeScene, played } from './screens/home'
import { vigilScene } from './screens/vigil'
import { SIDES } from '../numbers'

const SCENES: Scene[] = [homeScene as Scene, galleryScene, vigilScene as Scene, matchScene as Scene]

/** What an address asks for at once, with nobody asked anything; nothing where it asks for no match */
export function askedFor(search: string): Setup | undefined {
	const asked = new URLSearchParams(search)
	if (!['hero', 'map', 'delay', 'server', 'alone', 'against', 'practice'].some((name) => asked.has(name))) return undefined
	const number = (name: string) => (asked.has(name) ? Number(asked.get(name)) : undefined)
	const server = asked.get('server')
	const map = asked.get('map') === 'lane' ? 'lane' : 'tithefield'
	const hero = asked.get('hero')
	const mine = { hero: hero ? partOf(hero).unit.id : kept().hero, vow: asked.get('vow') ?? kept().vow }
	const me = map === 'lane' ? SIDES.sworn.seats[0] : seatOf(mine.hero)
	const against = asked.get('against')
	const drawn = map === 'lane' ? { [me]: mine } : everybody(mine)
	return {
		map,
		me,
		picks: { ...drawn, ...(against && { [SIDES.forsworn.seats[0]]: { hero: against } }) },
		...(asked.has('alone') && { alone: true }),
		...(asked.has('practice') && { practice: true }),
		...(asked.has('delay') && { line: { delay: number('delay')!, jitter: number('jitter'), loss: number('loss'), rate: number('rate') } }),
		// (online the seat and who sits in it are the server's to say)
		...(server && { online: { session: () => seatAt(server, asked.get('name') ?? 'Player') } })
	}
}

/** Everything a game needs made off the page's own thread, where that can be */
const groundWorker = () => new Worker(new URL('../../ground.worker.ts', import.meta.url), { type: 'module' })
const navigationWorker = () => new Worker(new URL('../../navigation.worker.ts', import.meta.url), { type: 'module' })

export function start(target: string) {
	const setup = askedFor(location.search)
	if (setup) {
		setUp(setup)
		const mine = setup.picks[setup.me]
		if (mine?.hero && new URLSearchParams(location.search).has('hero')) keep({ hero: mine.hero, vow: kept().vow })
		played({ map: setup.map, ...(setup.practice && { practice: true }), ...(setup.line && { line: setup.line }) })
	}
	const first = setup ? 'match' : 'home'
	const asked = new URLSearchParams(location.search)
	const opens = setup ? first : (['heroes', 'vigil'].find((id) => asked.has(id)) ?? first)
	applyTokens(document.body, hudTheme)
	document.body.dataset.theme = 'oak'
	const dark = curtain()
	const scenes = SCENES.map((scene): Scene =>
		scene.id !== opens
			? scene
			: {
					...scene,
					open(element, context) {
						const close = scene.open(element, context)
						setTimeout(dark.lift, 200)
						return close
					}
				}
	)
	return startApp({
		target,
		game,
		scenes,
		start: opens,
		// (a match is put up behind the pick, and the pick takes its time: what comes before its turn would cover it)
		patience: 300,
		fullscreenButton: false,
		groundWorker,
		navigationWorker,
		// (for who builds it: `scripts/look.mjs` and the console)
		onGame: (client) => void Object.assign(window, { game: client })
	})
}
