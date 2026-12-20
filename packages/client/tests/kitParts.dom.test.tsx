/**
 * Ark's parts the kit gives with its look, to put together (S44): what folds, a tree, panes with a bar between them.
 * Each is Ark's own, dressed by classes alone
 */
import { afterEach, describe, expect, it } from 'vitest'
import { For } from 'solid-js'
import { Collapsible, render, Splitter, styled, TreeView } from '#client/ui/kit/index'

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))
async function until<T>(found: () => T | null | undefined | false): Promise<T> {
	const end = Date.now() + 1000
	for (;;) {
		const value = found()
		if (value) return value
		if (Date.now() > end) throw new Error('waited too long')
		await wait(5)
	}
}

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

describe("Ark's parts with the kit's look", () => {
	it('a part keeps its own look before whatever class it is given, and takes all it took', () => {
		const Loud = styled((props: { class?: string; title?: string }) => <b class={props.class} title={props.title} />, 'text-accent')
		const page = show(() => <Loud class='underline' title='Said' />)
		const made = page.querySelector('b')!
		expect(made.className).toBe('text-accent underline')
		expect(made.title).toBe('Said')
	})

	it('what folds opens under what is pressed, and says so', async () => {
		const page = show(() => (
			<Collapsible.Root>
				<Collapsible.Trigger>More</Collapsible.Trigger>
				<Collapsible.Content>What was folded away</Collapsible.Content>
			</Collapsible.Root>
		))
		const trigger = page.querySelector('button')!
		expect(trigger.getAttribute('aria-expanded')).toBe('false')
		expect(trigger.className).toContain('hover:text-accent')
		trigger.click()
		await until(() => trigger.getAttribute('aria-expanded') === 'true')
		const content = page.querySelector<HTMLElement>('[data-scope="collapsible"][data-part="content"]')!
		expect(content.hidden).toBe(false)
		expect(content.className).toContain('overflow-hidden')
		expect(page.textContent).toContain('What was folded away')
	})

	it('a tree shows its nodes, each as deep as it is, with what is under an open one', async () => {
		interface Folder {
			id: string
			name: string
			children?: Folder[]
		}
		const tree = TreeView.createTreeCollection<Folder>({
			nodeToValue: (node) => node.id,
			nodeToString: (node) => node.name,
			rootNode: {
				id: 'root',
				name: '',
				children: [
					{ id: 'units', name: 'Units', children: [{ id: 'knight', name: 'Knight' }] },
					{ id: 'regions', name: 'Regions' }
				]
			}
		})
		const page = show(() => (
			<TreeView.Root collection={tree} defaultExpandedValue={['units']}>
				<TreeView.Tree>
					<For each={tree.rootNode.children}>{(node, index) => <TreeView.Node node={node} indexPath={[index()]} label={(each) => each.name} />}</For>
				</TreeView.Tree>
			</TreeView.Root>
		))
		const treeElement = await until(() => page.querySelector('[role="tree"]'))
		const items = [...treeElement.querySelectorAll<HTMLElement>('[role="treeitem"]')]
		expect(items.map((item) => item.textContent)).toContain('Knight')
		const knight = items.find((item) => item.textContent === 'Knight')!
		const units = treeElement.querySelector<HTMLElement>('[data-part="branch-control"]')!
		expect(units.getAttribute('data-state')).toBe('open')
		// deeper, by Ark's own measure, which the kit's class reads
		expect(knight.style.getPropertyValue('--depth')).toBe('2')
		expect(knight.className).toContain('ps-[calc(var(--depth)*14px-8px)]')
	})

	it('panes share their room, with a bar between them a screen reader knows for one', async () => {
		const page = show(() => (
			<Splitter.Root panels={[{ id: 'tools' }, { id: 'map' }]} defaultSize={[30, 70]} class='h-20'>
				<Splitter.Panel id='tools'>Tools</Splitter.Panel>
				<Splitter.ResizeTrigger id='tools:map' aria-label='Share the room' />
				<Splitter.Panel id='map'>The map</Splitter.Panel>
			</Splitter.Root>
		))
		const bar = await until(() => page.querySelector<HTMLElement>('[role="separator"]'))
		expect(bar.getAttribute('aria-valuenow')).toBe('30')
		expect(page.querySelector('[data-part="root"]')!.className).toContain('h-20')
	})
})
