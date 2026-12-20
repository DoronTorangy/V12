/**
 * The look's components on a page (`book-two.md` §7b, T48): the `warden` theme registered over `stone`, and every
 * component of `look/ui` mounted in its frame, doing what it is for
 */
import { themeNamed } from '@v12-engine/client'
import { render } from 'solid-js/web'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
	Button,
	Checkbox,
	Dialog,
	Frame,
	IconButton,
	Input,
	Panel,
	Progress,
	Radio,
	Scroll,
	Skeleton,
	Spinner,
	Tabs,
	Toast,
	Tooltip,
	WARDEN
} from '../src/look/ui'

let dispose: (() => void) | undefined
afterEach(() => {
	dispose?.()
	document.body.replaceChildren()
})

/** Mounts a component on the page, gives back its element */
function mount(made: () => unknown): HTMLElement {
	const element = document.createElement('div')
	document.body.append(element)
	dispose = render(made as () => never, element)
	return element
}

describe('the look', () => {
	it('registers the warden theme over stone: the Hearth’s gold its accent, parchment its words, square corners', () => {
		const theme = themeNamed('warden')
		expect(theme.accent).toBe(WARDEN.accent)
		expect(theme.foreground).toBe(WARDEN.foreground)
		expect(theme.radius).toBe('0px')
	})

	it('has buttons in a brass rim, or framed in stone, that do what they are pressed for', () => {
		const pressed = vi.fn()
		const element = mount(() => (
			<>
				<Button onClick={pressed}>Begin</Button>
				<Button framed size='lg'>
					Campaign
				</Button>
				<IconButton label='Menu'>≡</IconButton>
			</>
		))
		const [plain, framed, icon] = [...element.querySelectorAll('button')]
		expect(plain.className).toContain('wd-frame-button')
		expect(framed.className).toContain('wd-frame-button-framed')
		expect(icon.getAttribute('aria-label')).toBe('Menu')
		plain.click()
		expect(pressed).toHaveBeenCalledOnce()
	})

	it('has panels of leather, stone and parchment with a title, a frame, and a scroll', () => {
		const element = mount(() => (
			<>
				<Panel title='Book II'>words</Panel>
				<Panel of='stone'>stone</Panel>
				<Panel of='parchment'>parchment</Panel>
				<Frame kind='input' />
				<Scroll>The Ledger</Scroll>
			</>
		))
		expect([...element.querySelectorAll('[data-panel]')].map((each) => each.className.match(/wd-frame-\w+/)?.[0])).toEqual([
			'wd-frame-panel',
			'wd-frame-stone',
			'wd-frame-parchment'
		])
		expect(element.textContent).toContain('Book II')
		expect(element.querySelector('.wd-scroll .wd-frame-parchment')?.textContent).toBe('The Ledger')
	})

	it('has tabs, a box to tick, one of several and a well to type in', () => {
		const ticked = vi.fn()
		const picked = vi.fn()
		const element = mount(() => (
			<>
				<Tabs
					tabs={[
						{ id: 'b1', label: 'I' },
						{ id: 'b2', label: 'II' }
					]}
				>
					{(id) => <div>{id}</div>}
				</Tabs>
				<Checkbox checked={false} onValue={ticked}>
					Subtitles
				</Checkbox>
				<Radio
					label='Difficulty'
					options={[
						{ id: 'kinsman', label: 'Kinsman' },
						{ id: 'warden', label: 'Warden' }
					]}
					value='warden'
					onValue={picked}
				/>
				<Input value='' />
			</>
		))
		expect(element.querySelectorAll('.wd-frame-tab')).toHaveLength(2)
		expect(element.querySelector('.wd-check')).not.toBeNull()
		const radios = element.querySelectorAll<HTMLElement>('[role=radio]')
		expect(radios[1].getAttribute('aria-checked')).toBe('true')
		radios[0].click()
		expect(picked).toHaveBeenCalledWith('kinsman')
		expect(element.querySelector('input[type=text]')?.className).toContain('wd-frame-input')
	})

	it('has a bar of molten gold, a skeleton and a spinner', () => {
		const element = mount(() => (
			<>
				<Progress value={3} max={4} label='Loading' />
				<Skeleton class='h-4' />
				<Spinner />
			</>
		))
		expect(element.querySelector<HTMLElement>('.wd-progress-fill')!.style.width).toBe('75%')
		expect(element.querySelector('.wd-skeleton')).not.toBeNull()
		expect(element.querySelector('[role=status]')).not.toBeNull()
	})

	it('draws what floats over the game: a tooltip on parchment, a toast in stone, a dialog that answers', () => {
		const target = document.createElement('div')
		const closed = vi.fn()
		const answered = vi.fn()
		const element = mount(() => (
			<>
				<Tooltip tip={{ target, content: 'Field Dressing', key: 'Q', placement: 'top', rich: false }} />
				<Toast toast={{ id: 't', message: 'The dyke is cut', tone: 'danger', action: { label: 'Look', run: () => {} } }} close={closed} />
				<Dialog
					dialog={{
						id: 1,
						title: 'Leave the mission?',
						message: 'What is not saved is lost.',
						buttons: [{ label: 'Leave', value: 'leave', variant: 'primary' }],
						close: answered
					}}
				/>
			</>
		))
		expect(element.querySelector('.wd-frame-parchment')?.textContent).toContain('Field Dressing')
		expect(element.textContent).toContain('The dyke is cut')
		const leave = [...element.querySelectorAll('button')].find((each) => each.textContent === 'Leave')!
		leave.click()
		expect(answered).toHaveBeenCalledWith('leave')
		const look = [...element.querySelectorAll('button')].find((each) => each.textContent === 'Look')!
		look.click()
		expect(closed).toHaveBeenCalled()
	})
})

describe('the screens between the missions', () => {
	it('briefs on parchment: the scene framed, the words, a seal for each objective (open for the optional), Begin and Back', async () => {
		const { Briefing } = await import('../src/look/screens/Briefing')
		const begun = vi.fn()
		const back = vi.fn()
		const element = mount(() => (
			<Briefing
				campaign='The Warden of the Lowmarch'
				mission='The First Fire'
				text='Brannoc Redhand said tonight.'
				picture='/images/missions/b1-fire.svg'
				objectives={['Hold the hall', 'The wounded (optional)']}
				begin={begun}
				back={back}
			/>
		))
		expect(element.querySelector<HTMLImageElement>('[data-briefing] img')!.src).toContain('/images/loading/b1-fire.svg')
		const seals = [...element.querySelectorAll<HTMLImageElement>('[data-objectives] img')].map((each) => each.src.split('/').pop())
		expect(seals).toEqual(['seal.svg', 'sealOpen.svg'])
		;[...element.querySelectorAll('button')].find((each) => each.textContent === 'Begin')!.click()
		expect(begun).toHaveBeenCalledOnce()
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
		expect(back).toHaveBeenCalledOnce()
	})

	it('debriefs with the stars pressed as seals, the mission’s line, the Ledger’s two numbers and the time, and the way on', async () => {
		const { Debrief } = await import('../src/look/screens/Briefing')
		const on = vi.fn()
		const element = mount(() => (
			<Debrief
				campaign='The Warden of the Lowmarch'
				mission='The First Fire'
				text='The hall held.'
				seconds={1234}
				stats={[
					{ id: 'warden.named', name: 'Named', value: 5 },
					{ id: 'warden.spared', name: 'Spared', value: 3 }
				]}
				rating={2}
				next='On to The Queen’s Gift'
				goOn={on}
				back={() => {}}
			/>
		))
		expect([...element.querySelectorAll('[data-star]')].map((each) => each.getAttribute('data-star'))).toEqual(['won', 'won', 'not'])
		expect(element.querySelector('[data-ledger]')!.textContent).toBe('Named · 5Spared · 320:34')
		;[...element.querySelectorAll('button')].find((each) => each.textContent === 'On to The Queen’s Gift')!.click()
		expect(on).toHaveBeenCalledOnce()
	})
})

describe('the menus', () => {
	it('start with the game’s name on a plate and its buttons framed down the right, each going where it says', async () => {
		const { StartScreen } = await import('../src/look/screens/StartScreen')
		const went: unknown[] = []
		const scene = {
			id: 'home',
			name: 'Home',
			title: 'The Warden of the Lowmarch',
			buttons: [
				{ label: 'Campaign', scene: 'warden' },
				{ label: 'Credits', run: () => went.push('credits') }
			]
		}
		const element = mount(() => <StartScreen scene={scene as never} goTo={((to: unknown) => went.push(to)) as never} scenes={{} as never} />)
		expect(element.querySelector('h1')!.textContent).toBe('The Warden of the Lowmarch')
		const buttons = [...element.querySelectorAll<HTMLButtonElement>('[data-start-buttons] button')]
		expect(buttons.map((each) => each.className.includes('wd-frame-button-framed'))).toEqual([true, true])
		buttons[0].click()
		buttons[1].click()
		expect(went).toEqual(['warden', 'credits'])
	})

	it('has the campaign as the classic screen: books as tabs, missions as rows, the open ones played, the words of the one pointed at', async () => {
		const { CampaignMenu } = await import('../src/look/screens/CampaignMenu')
		const played: string[] = []
		const missions = [
			{ id: 'b1-firstship', name: 'The First Ship', description: 'Boats over the shoals', picture: 'missions/b1-firstship.svg' },
			{ id: 'b1-saltground', name: 'Salt Ground', description: 'The Hearth lit', picture: 'missions/b1-saltground.svg' },
			{ id: 'b2-fences', name: 'Fences', description: 'The line', picture: 'missions/b2-fences.svg' }
		]
		const campaign = {
			id: 'warden',
			name: 'The Warden of the Lowmarch',
			missions,
			chapters: [
				{ id: 'b1', name: 'I. The Landing', missions: ['b1-firstship', 'b1-saltground'] },
				{ id: 'b2', name: 'II. The Small Wars', missions: ['b2-fences'] }
			],
			progress: () => ({ at: 'b1-saltground', done: {} }),
			next: () => missions[1],
			won: (id: string) => (id === 'b1-firstship' ? { seconds: 700, best: 725, finished: 1 } : undefined),
			reached: (id: string) => id !== 'b2-fences',
			complete: () => false,
			difficulties: ['warden', 'kinsman', 'ledger'],
			difficulty: () => 'warden',
			setDifficulty: () => {},
			total: () => 3,
			play: (id: string) => played.push(id),
			startOver: () => {},
			leave: () => {},
			saves: { list: () => [], refresh: async () => {}, problem: () => undefined, load: async () => undefined }
		}
		const element = mount(() => <CampaignMenu campaign={campaign as never} subtitle='Books I–II' />)
		expect([...element.querySelectorAll('[role=tab]')].map((each) => each.textContent)).toEqual(['I. The Landing', 'II. The Small Wars'])
		expect([...element.querySelectorAll('[data-mission]')].map((each) => each.getAttribute('data-mission'))).toEqual([
			'b1-firstship',
			'b1-saltground'
		])
		expect(element.querySelector('[data-mission="b1-firstship"]')!.textContent).toContain('12:05')
		expect(element.querySelector('[data-mission-words]')!.textContent).toContain('The Hearth lit')
		;[...element.querySelectorAll('button')].find((each) => each.textContent === 'Play')!.click()
		expect(played).toEqual(['b1-saltground'])
		element.querySelectorAll<HTMLElement>('[role=tab]')[1].click()
		const fences = element.querySelector<HTMLButtonElement>('[data-mission="b2-fences"]')!
		expect(fences.disabled).toBe(true)
	})
})
