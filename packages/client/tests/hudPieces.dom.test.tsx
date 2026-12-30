/**
 * The HUD's pieces (HUD plan H2): client-free components a game builds its own HUD from, and the client's HUD is
 * made of. Each draws what it is given, in the theme's colours, and does nothing on its own: what a press does is
 * the caller's
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createSignal } from 'solid-js'
import { render } from '#client/ui/kit/index'
import {
	Bar,
	BuffRow,
	Chips,
	glyphOf,
	KeyButton,
	registerGlyph,
	Ring,
	Slot,
	SquareButton,
	StatGrid,
	TipCard,
	UnitTile
} from '#client/ui/hud/pieces/index'

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

function show(component: () => unknown): HTMLElement {
	const page = document.createElement('div')
	document.body.append(page)
	undo.push(render(page, component as never, {}))
	return page
}

describe("the HUD's pieces", () => {
	it('a bar is a progress bar of its value, coloured by its tone or by what is left of health, with its words and marks', async () => {
		const [hp, setHp] = createSignal(864)
		const page = show(() => <Bar value={hp()} max={1100} tone='health-auto' size='md' ticks={100} label={`${hp()} / 1100`} name='Health' />)
		await wait()
		const bar = page.querySelector('[role="progressbar"]')!
		expect(bar.getAttribute('aria-valuenow')).toBe('864')
		expect(bar.getAttribute('aria-valuemax')).toBe('1100')
		const range = page.querySelector<HTMLElement>('[data-part="range"]')!
		expect(range.style.width).toMatch(/^78\.5/)
		expect(range.style.getPropertyValue('--vg-bar')).toContain('--vg-health-high')
		// a mark every 100 of 1100: ten between
		expect(page.querySelectorAll('[data-part="track"] > span.w-px').length).toBe(10)
		expect(page.textContent).toContain('864 / 1100')
		setHp(200)
		await wait()
		expect(range.style.getPropertyValue('--vg-bar')).toContain('--vg-health-low')
		expect(bar.getAttribute('aria-valuenow')).toBe('200')
	})

	it('a bar with a shield after its value draws both as parts of the whole', async () => {
		const page = show(() => <Bar value={50} max={100} extra={{ value: 100 }} />)
		await wait()
		const parts = [...page.querySelectorAll<HTMLElement>('[data-part="track"] > span')]
		expect(parts[0].style.width).toBe('25%')
		expect(parts[1].style.left).toBe('25%')
		expect(parts[1].style.width).toBe('50%')
	})

	it('a ring fills around what is in it, with its badge', async () => {
		const page = show(() => (
			<Ring value={0.75} size={100} name='Experience' badge={<b>9</b>}>
				<i>face</i>
			</Ring>
		))
		await wait()
		expect(page.querySelector('[role="progressbar"]')!.getAttribute('aria-valuenow')).toBe('750')
		expect(page.querySelector('circle[data-part="circle-range"]')).toBeTruthy()
		expect(page.querySelector('i')!.textContent).toBe('face')
		expect(page.querySelector('b')!.textContent).toBe('9')
	})

	it('a slot shows its key, corner, cooldown and level, and tells its caller of a press, a right-click and a point', () => {
		const pressed: string[] = []
		const page = show(() => (
			<Slot
				name='Holy Strike'
				glyph='attack'
				hotkey='Q'
				corner={{ value: 60, tone: 'mana' }}
				cooldown={0.5}
				seconds={6}
				level={2}
				maxLevel={4}
				learnable
				onPress={() => pressed.push('press')}
				onAlt={() => pressed.push('alt')}
				onLearn={() => pressed.push('learn')}
			/>
		))
		const key = page.querySelector<HTMLButtonElement>('button[aria-label="Q Holy Strike"]')!
		expect(key.textContent).toContain('Q')
		expect(key.textContent).toContain('60')
		expect(key.textContent).toContain('6')
		expect(key.querySelector('svg')).toBeTruthy()
		expect(page.querySelector('[aria-label="Level 2 of 4"]')!.children.length).toBe(4)
		key.click()
		key.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
		page.querySelector<HTMLButtonElement>('button[aria-label="Learn Holy Strike"]')!.click()
		expect(pressed).toEqual(['press', 'alt', 'learn'])
	})

	it('a passive slot is not pressed, and one with no picture shows its words', () => {
		const pressed: string[] = []
		const page = show(() => (
			<>
				<Slot name='Bulwark Aura' passive onPress={() => pressed.push('aura')} />
				<Slot name='Train footman' label='Footman' />
			</>
		))
		page.querySelector<HTMLButtonElement>('button[aria-label="Bulwark Aura"]')!.click()
		expect(pressed).toEqual([])
		expect(page.querySelector('button[aria-label="Train footman"]')!.textContent).toBe('Footman')
	})

	it('a slot says what state it is in, for a game that dresses its keys', () => {
		const page = show(() => (
			<>
				<Slot name='Strike' icon='strike.webp' cooldown={0.4} seconds={3} hotkey='Q' />
				<Slot name='Rally' disabled />
				<Slot name='Aura' passive />
			</>
		))
		const states = (name: string) => page.querySelector(`button[aria-label$="${name}"]`)!.getAttribute('data-key')!.split(' ')
		expect(states('Strike')).toEqual(expect.arrayContaining(['cooling', 'picture']))
		expect(states('Rally')).toContain('disabled')
		expect(states('Aura')).toContain('passive')
		expect(page.querySelector<HTMLElement>('[data-key-sweep]')!.style.height).toBe('40%')
		expect(page.querySelector('[data-key-seconds]')!.textContent).toBe('3')
		expect(page.querySelector('[data-key-letter]')!.textContent).toBe('Q')
	})

	it('a tip card says what a thing is, what it costs, what it does and what else, each where a game can dress it', () => {
		const page = show(() => (
			<TipCard
				name='Undertow'
				icon='undertow.webp'
				kind='Level 2'
				hotkey='W'
				facts={[
					{ glyph: 'mana', text: 75 },
					{ glyph: 'cooldown', text: '12 s' }
				]}
				notes={['Not enough mana']}
			>
				Drags them under
			</TipCard>
		))
		const said = (part: string) => page.querySelector(`[data-tip-${part}]`)?.textContent?.trim()
		expect(said('name')).toBe('Undertow')
		expect(said('kind')).toBe('Level 2')
		expect(said('text')).toBe('Drags them under')
		expect(said('note')).toBe('Not enough mana')
		expect([...page.querySelectorAll('[data-tip-fact]')].map((fact) => [fact.getAttribute('data-tip-fact'), fact.textContent])).toEqual([
			['mana', '75'],
			['cooldown', '12 s']
		])
		expect(page.querySelector('[data-tip-picture]')!.getAttribute('data-tip-picture')).toBe('image')
		// (nothing left standing empty)
		const bare = show(() => <TipCard name='Move' />)
		for (const part of ['picture', 'kind', 'facts', 'text', 'note']) expect(bare.querySelector(`[data-tip-${part}]`)).toBeNull()
	})

	it('a stat grid shows the short names and each number in its tone, or in the colour of a change', () => {
		const page = show(() => (
			<StatGrid
				rows={[
					{ id: 'attackDamage', label: 'Attack', short: 'AD', value: '112', tone: 'physical' },
					{ id: 'armor', label: 'Armor', value: '48', change: 'up' }
				]}
			/>
		))
		const [first, second] = [...page.querySelectorAll('[data-stat]')]
		expect(first.textContent).toBe('AD112')
		expect(first.querySelector('dd')!.getAttribute('style')).toContain('--vg-tone-physical')
		expect(second.textContent).toBe('Armor48')
		expect(second.querySelector('dd')!.getAttribute('style')).toContain('--vg-stat-up')
	})

	it('buffs show their seconds, and harm in red', () => {
		const page = show(() => (
			<BuffRow
				buffs={[
					{ id: 'blessed', name: 'Blessed', harmful: false, seconds: 12 },
					{ id: 'slowed', name: 'Slowed', harmful: true, seconds: 3 }
				]}
			/>
		))
		const [blessed, slowed] = [...page.querySelectorAll<HTMLElement>('[data-buff]')]
		expect(blessed.textContent).toContain('12')
		expect(blessed.dataset.buffKind).toBe('helpful')
		expect(slowed.dataset.buffKind).toBe('harmful')
		// (its tooltip is built as it shows; its name is there for who listens)
		expect(slowed.dataset.tip).toBe('')
		expect(slowed.getAttribute('aria-label')).toBe('Slowed')
	})

	it('chips pick one on Ark, and tell the caller', async () => {
		const picked: string[] = []
		const [value, setValue] = createSignal('footman')
		const page = show(() => (
			<Chips
				chips={[
					{ id: 'aldric', label: 'Aldric', count: 1 },
					{ id: 'footman', label: 'Footman', count: 5 }
				]}
				value={value()}
				onPick={(id) => (picked.push(id), setValue(id))}
			/>
		))
		await wait()
		const chip = (id: string) => page.querySelector<HTMLButtonElement>(`[data-chip="${id}"]`)!
		expect(chip('footman').dataset.state).toBe('on')
		expect(chip('footman').textContent).toBe('Footman×5')
		chip('aldric').click()
		await wait()
		expect(picked).toEqual(['aldric'])
		expect(chip('aldric').dataset.state).toBe('on')
		expect(chip('footman').dataset.state).toBe('off')
	})

	it('a unit tile shows its name, health and level, gold when active', () => {
		const page = show(() => <UnitTile name='Aldric' health={864} maxHealth={1100} level={9} active />)
		const tile = page.querySelector<HTMLElement>('[data-unit-tile]')!
		expect(tile.textContent).toContain('Aldric')
		expect(tile.textContent).toContain('864')
		expect(tile.textContent).toContain('/ 1100')
		expect(tile.textContent).toContain('9')
		expect(tile.dataset.active).toBe('')
	})

	it('buttons show their keys, and a game can draw its own glyphs', () => {
		const page = show(() => (
			<>
				<KeyButton label='Menu' hotkey='F10' />
				<SquareButton glyph='chat' label='Chat' />
			</>
		))
		expect(page.querySelector('button')!.textContent).toBe('MenuF10')
		expect(page.querySelector('button[aria-label="Chat"] svg')).toBeTruthy()
		const Mine = () => <svg data-mine />
		registerGlyph('chat', Mine)
		expect(glyphOf('chat')).toBe(Mine)
		// a command's id after its kind finds the glyph of its name
		registerGlyph('footman', Mine)
		expect(glyphOf('train:footman')).toBe(Mine)
	})
})
