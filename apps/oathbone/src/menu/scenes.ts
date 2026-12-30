/**
 * The menus' scenes: each a place of the game's land with its things in it (`places/`), its page over it (`stage/page.ts`).
 * Going from one to another is the camera setting off, and the next place coming in over it once it stands
 */
import { applyTokens, clearTokens } from '@v12-engine/client'
import type { CampaignMenuProps, Scene, SceneOpenContext, SceneRef } from '@v12-engine/client/app'
import { hudTheme } from '../look/hud'
import { GAME_NAME } from '../name'
import { chapterOf, LOOK_AHEAD, OFFERED } from './chapters'
import { showEarlier } from './earlier'
import { campaignPlace, type CampaignModel, DIFFICULTY_WORDS, settingOut } from './places/campaign'
import { FILMS_SCENE, pickedFromWall } from '../cinematics/back'
import { FILMS, type FilmEntry, filmScene } from '../cinematics/films'
import { creditsPlace } from './places/credits'
import { filmsPlace } from './places/films'
import { settingControls, settingsPlace, type Stand, STANDS, turnTo } from './places/settings'
import { showSaves } from './saves'
import { type Ahead, type MenuPage, openPage, prepareWorlds } from './stage/page'
import type { Control } from './stage/stage'
import { stageOf } from './stage/world'
import { CHOICES, leaving, NAME, title } from './places/title'
import {
	choosePeople,
	chooseTrophy,
	chosenTrophy,
	STATE_WORDS,
	trophyBeside,
	TROPHIES,
	TROPHY_PEOPLES,
	trophyMode,
	trophyPlace
} from './places/trophies'

/** Seconds the camera is on its way before the next scene is asked for */
const SETS_OFF = 0.12

const titleStage = stageOf(title, 'menu-title')

/** Where each choice of the title goes */
export interface TitleWays {
	campaign: SceneRef<any>
	cinematics: SceneRef<any>
	settings: SceneRef<any>
	credits: SceneRef<any>
	/** Every mission the campaign lists: what its place is built from, known before it is opened */
	missions: readonly string[]
}

/** The trophies' scene of a people (`trophyScenes`): the one whose place the chosen one stands in */
const trophyRef = (people: string = chosenTrophy().people): SceneRef<any> => ({ id: `trophies-${people}` })

/** The title and main menu: the first scene of the game (`home`) */
export function titleScene(ways: TitleWays): Scene {
	return {
		id: 'home',
		name: NAME,
		names: [ways.campaign, ways.cinematics, ways.settings, ways.credits, ...TROPHY_PEOPLES.map((people) => trophyRef(people))],
		open(element, context) {
			const { stage, world } = titleStage
			const controls: Control[] = CHOICES.map((choice) => ({
				id: choice.id,
				label: choice.words,
				run: () => {
					const shot = leaving(choice.points)
					if (shot) void stage.camera.to(shot, 2.4)
					const go = () => context.goTo(choice.id === 'trophies' ? trophyRef() : ways[choice.id])
					setTimeout(go, stage.still ? 0 : SETS_OFF * 1000)
				}
			}))
			// Every other menu is put up while the title is looked at, the likeliest first: its board then only wakes it
			const onShown = () => prepareWorlds(() => menusAhead(ways.missions), context)
			const page: MenuPage = { title: NAME, controls, frame: 0.62, onShown }
			return openPage(stage, world, element, context, page)
		}
	}
}

/** Where the client keeps how far the campaign is (`defineCampaign`), and where the menu keeps what its table was last built from */
const PROGRESS = 'v12:campaign:oathbone'
const SHAPE = 'oathbone:menu:campaign'

const FIRST_SHAPE = { difficulties: ['easy', 'normal', 'hard'], difficulty: 'normal' }

/**
 * What the campaign's place is built from, as one word: whether the harbor fell (it stands in what is left of it), whether the
 * earlier missions are there, how hard it can be. What else a chapter won changes, the place changes as one comes to it
 */
const builtFrom = (won: (id: string) => boolean, earlier: boolean, difficulties: readonly string[]): string =>
	JSON.stringify([!!won('harborfall'), earlier, difficulties])

/**
 * The campaign's page as far as it is known before the campaign's menu is opened: enough to put its place up ahead. Read
 * from what the browser keeps; should it be wrong, the place is made anew
 */
function campaignAhead(missions: readonly string[]): (Ahead & { lost: boolean }) | undefined {
	try {
		const shape = (JSON.parse(localStorage.getItem(SHAPE) ?? 'null') ?? FIRST_SHAPE) as typeof FIRST_SHAPE
		const earlier = missions.some((id) => !chapterOf(id))
		const done = ((JSON.parse(localStorage.getItem(PROGRESS) ?? '{}') as { done?: Record<string, unknown> }).done ?? {}) as Record<string, unknown>
		const won = (id: string) => done[id]
		const campaign = {
			missions: [],
			won,
			reached: () => true,
			next: () => ({ id: '' }),
			difficulties: shape.difficulties,
			difficulty: () => shape.difficulty
		}
		const model = { campaign, chosen: () => '' } as unknown as CampaignModel
		const controls: Control[] = earlier ? [{ id: 'earlier', label: 'Earlier missions', run: () => {} }] : []
		return {
			...campaignStage,
			page: { controls, model },
			state: builtFrom((id) => !!won(id), earlier, shape.difficulties),
			lost: !!won('harborfall')
		}
	} catch {
		return undefined
	}
}

/** The title, put up again behind the campaign's menu when that is come back to from a mission */
const homeAhead = (): Ahead => ({ ...titleStage, page: { controls: CHOICES.map(({ id, words }) => ({ id, label: words, run: () => {} })) } })

/** The menus the title leads to, as they are put up ahead of their opening: the likeliest first */
function menusAhead(missions: readonly string[]): Ahead[] {
	const campaign = campaignAhead(missions)
	if (campaign) harborLost = campaign.lost
	const nowhere = () => {}
	return [
		...(campaign ? [campaign] : []),
		trophiesAhead(chosenTrophy().people),
		{ ...settingsStage, page: { controls: settingsControls(nowhere, nowhere) } },
		{ ...filmsStage, page: { controls: filmsControls(nowhere, nowhere) } },
		{ ...creditsStage, page: { controls: creditsControls(nowhere) } }
	]
}

/** Whether Lantern Harbor has fallen (the fifth chapter is won): the campaign's place is then what is left of it */
let harborLost = false
const campaignStage = stageOf(campaignPlace, () => (harborLost ? 'menu-campaign-lost' : 'menu-campaign'))

/** What the campaign's scene was opened with, kept for its menu: the client gives a campaign's menu the campaign and not the scene */
let opened: SceneOpenContext | undefined

/** The campaign's menu, in its place (`defineCampaign({ menu: { mount } })`) */
export function campaignMenu(element: HTMLElement, { campaign }: CampaignMenuProps): () => void {
	const context = opened
	if (!context) throw new Error("The campaign's menu is opened through its scene (campaignScene)")
	const { stage, world } = campaignStage
	harborLost = !!campaign.won('harborfall')
	// the chapters that are built have their stones on the table; what else the campaign still lists is the game as it was
	const chapters = campaign.missions.filter((mission) => OFFERED.includes(mission.id) || LOOK_AHEAD.includes(mission.id))
	// (a later chapter of which something is registered already is neither: its place on the map is not yet reached)
	const earlier = campaign.missions.filter((mission) => !chapterOf(mission.id))
	// (where the campaign is at; with that one an earlier mission, the first chapter there is)
	const at = campaign.next().id
	let chosen = chapterOf(at) || !chapters.length ? at : (chapters.find((mission) => !campaign.won(mission.id)) ?? chapters[0]).id
	let over: (() => void) | undefined
	const setOut = (id: string) => {
		const shot = settingOut()
		if (shot) void stage.camera.to(shot, 2.6)
		setTimeout(() => campaign.play(id), stage.still ? 0 : SETS_OFF * 1000)
	}
	const controls: Control[] = [
		...chapters.map((mission) => ({
			id: `mission-${mission.id}`,
			label: `Chapter ${chapterOf(mission.id)!.number}: ${mission.name}`,
			value: () =>
				campaign.won(mission.id) ? 'won' : campaign.reached(mission.id) ? (chosen === mission.id ? 'chosen' : 'open') : 'not yet reached',
			disabled: () => !campaign.reached(mission.id),
			run: () => void (chosen = mission.id)
		})),
		...campaign.difficulties.map((difficulty) => ({
			id: `difficulty-${difficulty}`,
			label: DIFFICULTY_WORDS[difficulty] ?? difficulty,
			value: () => (campaign.difficulty() === difficulty ? 'chosen' : ''),
			run: () => campaign.setDifficulty(difficulty)
		})),
		{ id: 'go', label: 'Set out', disabled: () => !campaign.reached(chosen), run: () => setOut(chosen) },
		{ id: 'saves', label: 'Saved games', run: () => void (over = showSaves(element, campaign)) },
		...(earlier.length
			? [{ id: 'earlier', label: 'Earlier missions', run: () => void (over = showEarlier(element, campaign, earlier, setOut)) }]
			: []),
		// (named: `campaign.leave` goes where the page began, which its address may have made this very menu)
		{ id: 'back', label: 'Back', run: () => context.goTo({ id: 'home' }) }
	]
	const model: CampaignModel = { campaign, chosen: () => chosen }
	const state = builtFrom((id) => !!campaign.won(id), earlier.length > 0, campaign.difficulties)
	try {
		localStorage.setItem(SHAPE, JSON.stringify({ difficulties: campaign.difficulties, difficulty: campaign.difficulty() }))
	} catch {
		// (a browser that keeps nothing: the place is then never put up ahead)
	}
	// (come back to from a mission, the others are gone: the title first, which is one press away)
	const onShown = () => prepareWorlds(() => [homeAhead(), ...menusAhead(campaign.missions.map((mission) => mission.id))], context)
	const close = openPage(stage, world, element, context, { title: campaign.name, controls, model, state, onShown })
	return () => {
		over?.()
		close()
	}
}

/** The campaign's menu scene, as the client made it, told what it is opened with */
export function campaignScene(menu: Scene): Scene {
	return {
		...menu,
		open(element, context) {
			opened = context
			return menu.open(element, context)
		}
	}
}

/** A scene of the client's own (its whole list of settings), wearing the game's look as its missions' HUD does */
export function inTheLook(scene: Scene): Scene {
	return {
		...scene,
		open(element, context) {
			applyTokens(element, hudTheme)
			element.dataset.theme = 'oak'
			const close = scene.open(element, context)
			return () => {
				close?.()
				clearTokens(element, Object.keys(hudTheme))
				delete element.dataset.theme
			}
		}
	}
}

const settingsStage = stageOf(settingsPlace, 'menu-settings')

const settingsControls = (all: () => void, back: () => void): Control[] => [
	...(Object.keys(STANDS) as Stand[]).map((stand) => ({ id: `to-${stand}`, label: STANDS[stand], run: () => turnTo(settingsStage.stage, stand) })),
	...settingControls(settingsStage.stage),
	{ id: 'all', label: 'Every setting and the keys', run: all },
	{ id: 'back', label: 'Back', run: back }
]

/** The settings, in their place (`settings`): what matters most as mechanisms, and the way into the client's whole list (`all`) */
export function settingsScene(ways: { back: SceneRef<any>; all: SceneRef<any> }): Scene {
	return {
		id: 'settings',
		name: 'Settings',
		names: Object.values(ways),
		open(element, context) {
			const { stage, world } = settingsStage
			const controls = settingsControls(
				() => context.goTo(ways.all),
				() => context.goTo(ways.back)
			)
			const close = openPage(stage, world, element, context, { title: 'Settings', controls })
			// (Escape is the way back, as from the credits)
			const leave = (event: KeyboardEvent) => event.key === 'Escape' && context.goTo(ways.back)
			addEventListener('keydown', leave)
			return () => {
				removeEventListener('keydown', leave)
				close()
			}
		}
	}
}

const filmsStage = stageOf(filmsPlace, 'menu-films')

const filmsControls = (show: (film: FilmEntry) => void, back: () => void): Control[] => [
	...FILMS.flatMap((column) => column.films.map((film) => ({ id: film.id, label: `${column.name}: ${film.name}`, run: () => show(film) }))),
	{ id: 'back', label: 'Back', run: back }
]

/** Every film of the game on a wall, to be picked (`cinematics`): each is then played live, and comes back here */
export function filmsScene(back: SceneRef<any>): Scene {
	return {
		id: FILMS_SCENE,
		name: 'Cinematics',
		names: [back, ...FILMS.flatMap((column) => column.films.map(filmScene))],
		open(element, context) {
			const { stage, world } = filmsStage
			const show = (film: FilmEntry) => {
				pickedFromWall()
				context.goTo(filmScene(film))
			}
			const close = openPage(stage, world, element, context, {
				title: 'Cinematics',
				controls: filmsControls(show, () => context.goTo(back)),
				frame: 0.6
			})
			const leave = (event: KeyboardEvent) => event.key === 'Escape' && context.goTo(back)
			addEventListener('keydown', leave)
			return () => {
				removeEventListener('keydown', leave)
				close()
			}
		}
	}
}

const creditsStage = stageOf(creditsPlace, 'menu-credits')

const creditsControls = (back: () => void): Control[] => [{ id: 'back', label: 'Back', run: back }]

/** The credits, in their place (`credits`) */
export function creditsScene(back: SceneRef<any>): Scene {
	return {
		id: 'credits',
		name: 'Credits',
		names: [back],
		open(element, context) {
			const { stage, world } = creditsStage
			const controls = creditsControls(() => context.goTo(back))
			const close = openPage(stage, world, element, context, {
				title: `Credits: ${GAME_NAME}. Made by Doron Torangy. Made with V12.`,
				controls
			})
			const leave = (event: KeyboardEvent) => event.key === 'Escape' && context.goTo(back)
			addEventListener('keydown', leave)
			return () => {
				removeEventListener('keydown', leave)
				close()
			}
		}
	}
}

const trophyStages = TROPHY_PEOPLES.map((people) => {
	const place = trophyPlace(people)
	return { people, place, ...stageOf(place, `menu-trophy-${people}`) }
})

/** The place of a people's trophies, to put up ahead: what stands on it asks nothing of its page */
function trophiesAhead(people: string): Ahead {
	const { stage, world } = trophyStages.find((each) => each.people === people)!
	return { stage, world, page: { controls: [] } }
}

/**
 * The trophies (`places/trophies.ts`): a scene for each people's place, all one room to who is in it. A face of the wall
 * pressed goes to who it is, in its people's place; the keys move, turn and come close as the hand does
 */
export function trophyScenes(back: SceneRef<any>): Scene[] {
	return trophyStages.map(({ people, place, stage, world }) => ({
		id: `trophies-${people}`,
		name: 'The Muster',
		names: [back, ...TROPHY_PEOPLES.map((each) => trophyRef(each))],
		open(element, context) {
			choosePeople(people)
			/** Goes to one of the roll: here where it is of this people, else by the way to its people's place */
			const go = (id: string, mode: 'wall' | 'figure') => {
				chooseTrophy(id, mode)
				if (chosenTrophy().people === people) place.show()
				else context.goTo(trophyRef())
			}
			// (for who tries the room with a script, as `openPage` leaves its stage)
			if (context.runtime.dev) Object.assign(window, { trophyRoom: place })
			place.onFace = (trophy) => go(trophy.id, 'figure')
			place.onPeople = (other) => go(TROPHIES.find((each) => each.people === other)!.id, 'wall')
			const atFigure = () => trophyMode() === 'figure'
			const controls: Control[] = [
				...[0, 1, 2, 3].map((index) => ({
					id: `state-${index}`,
					label: 'Shown as',
					value: () => STATE_WORDS[place.states()[index]] ?? '',
					disabled: () => !atFigure() || !place.states()[index],
					run: () => place.state(place.states()[index])
				})),
				{ id: 'strike', label: 'Strike', disabled: () => !atFigure(), run: () => place.strike() },
				{ id: 'previous', label: 'The one before', disabled: () => !atFigure(), run: () => go(trophyBeside(-1).id, 'figure') },
				{ id: 'next', label: 'The next', disabled: () => !atFigure(), run: () => go(trophyBeside(1).id, 'figure') },
				{ id: 'wall', label: 'Back to the wall', disabled: () => !atFigure(), run: () => go(chosenTrophy().id, 'wall') },
				...TROPHIES.map((trophy) => ({ id: `face-${trophy.id}`, label: `${trophy.name}, ${trophy.people}`, run: () => go(trophy.id, 'figure') })),
				{ id: 'back', label: 'Back', run: () => context.goTo(back) }
			]
			// (the other peoples' places, from the next one on: a walk along the wall goes through them all)
			const at = TROPHY_PEOPLES.indexOf(people)
			const others = [...TROPHY_PEOPLES.slice(at + 1), ...TROPHY_PEOPLES.slice(0, at)]
			const onShown = () => prepareWorlds(() => others.map(trophiesAhead), context)
			const close = openPage(stage, world, element, context, { title: `The Muster: ${chosenTrophy().name}`, controls, frame: 0.7, onShown })
			const keys = (event: KeyboardEvent) => {
				// (the keys are the list's while one of its buttons has them)
				if (event.key === 'Escape') return atFigure() ? go(chosenTrophy().id, 'wall') : context.goTo(back)
				if (!atFigure() || (document.activeElement && document.activeElement !== document.body && document.activeElement.tagName === 'BUTTON')) return
				const moves: Record<string, Parameters<typeof place.nudge>[0]> = {
					ArrowLeft: { aside: -0.25 },
					ArrowRight: { aside: 0.25 },
					ArrowUp: { up: 0.25 },
					ArrowDown: { up: -0.25 },
					a: { turn: 0.3 },
					d: { turn: -0.3 },
					q: { turn: 0.3 },
					e: { turn: -0.3 },
					w: { zoom: 0.15 },
					s: { zoom: -0.15 },
					'+': { zoom: 0.15 },
					'=': { zoom: 0.15 },
					'-': { zoom: -0.15 }
				}
				const move = moves[event.key]
				if (move) place.nudge(move)
				else if (event.key === 'PageDown' || event.key === '.') go(trophyBeside(1).id, 'figure')
				else if (event.key === 'PageUp' || event.key === ',') go(trophyBeside(-1).id, 'figure')
				else return
				event.preventDefault()
				event.stopImmediatePropagation()
			}
			addEventListener('keydown', keys, true)
			return () => {
				removeEventListener('keydown', keys, true)
				close()
			}
		}
	}))
}
