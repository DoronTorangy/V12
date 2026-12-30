/**
 * The campaign's saved games, out of their chest: a list on the page, on the boards of the pause menu (`look/menuLists.css`),
 * each with what loads it and what throws it away. A page and no thing of the place, since a list of any length, with names
 * somebody typed, reads best as one
 */
import type { CampaignMenuProps } from '@v12-engine/client/app'

type CampaignController = CampaignMenuProps['campaign']

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] =>
	Object.assign(document.createElement(tag), { className, textContent: text })

/** Shows the saved games over a menu; what it gives back takes them away */
export function showSaves(element: HTMLElement, campaign: CampaignController): () => void {
	const veil = el('div', 'pointer-events-auto absolute inset-0 grid place-items-center bg-black/55')
	const box = el('div', '')
	box.dataset.menuList = ''
	box.dataset.theme = 'oak'
	box.setAttribute('role', 'dialog')
	box.setAttribute('aria-label', 'Saved games')
	const close = () => veil.remove()
	const draw = () => {
		box.replaceChildren(el('h2', '', 'Saved games'))
		const saves = campaign.saves.list()
		if (!saves.length) box.append(el('p', '', 'Nothing is saved yet. A game is saved from its menu while it is played.'))
		const rows = el('div', 'scroll-thin')
		rows.dataset.rows = ''
		box.append(rows)
		for (const saved of saves) {
			const row = el('div', '')
			row.dataset.row = ''
			const problem = campaign.saves.problem(saved)
			const words = el('div', '')
			words.append(el('strong', '', saved.name), el('small', '', problem ?? new Date(saved.at).toLocaleString()))
			const load = el('button', '', 'Load')
			load.disabled = !!problem
			load.addEventListener(
				'click',
				() => void campaign.saves.load(saved.id).then((why) => (why ? (words.lastElementChild!.textContent = why) : close()))
			)
			const remove = el('button', '', 'Delete')
			remove.addEventListener('click', () => void campaign.saves.remove(saved.id).then(draw))
			row.append(words, load, remove)
			rows.append(row)
		}
		const back = el('button', '', 'Close')
		back.addEventListener('click', close)
		box.append(back)
		back.focus()
	}
	veil.addEventListener('click', (event) => event.target === veil && close())
	veil.addEventListener('keydown', (event) => event.key === 'Escape' && close())
	veil.append(box)
	element.append(veil)
	void campaign.saves.refresh().then(draw)
	draw()
	return close
}
