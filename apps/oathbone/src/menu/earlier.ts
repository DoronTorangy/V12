/**
 * The missions of the game as it was before its twelve chapters, for as long as the campaign still lists them: a list on
 * the page (`look/menuLists.css`), each with what plays it. No thing of the place, since they are on their way out
 */
import type { CampaignMenuProps } from '@v12-engine/client/app'

type CampaignController = CampaignMenuProps['campaign']
type Mission = CampaignController['missions'][number]

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] =>
	Object.assign(document.createElement(tag), { className, textContent: text })

/** Shows the earlier missions over the campaign's menu; `play` sets out for one. What it gives back takes the list away */
export function showEarlier(
	element: HTMLElement,
	campaign: CampaignController,
	missions: readonly Mission[],
	play: (id: string) => void
): () => void {
	const veil = el('div', 'pointer-events-auto absolute inset-0 grid place-items-center bg-black/55')
	const box = el('div', '')
	box.dataset.menuList = ''
	box.dataset.theme = 'oak'
	box.setAttribute('role', 'dialog')
	box.setAttribute('aria-label', 'Earlier missions')
	const close = () => veil.remove()
	box.append(
		el('h2', '', 'Earlier missions'),
		el('p', '', 'The five missions of the game as it was. They stay until the chapters have taken their place.')
	)
	const rows = el('div', 'scroll-thin')
	rows.dataset.rows = ''
	box.append(rows)
	for (const mission of missions) {
		const row = el('div', '')
		row.dataset.row = ''
		const words = el('div', '')
		words.append(el('strong', '', mission.name), el('small', '', mission.description ?? ''))
		const go = el('button', '', 'Play')
		go.dataset.mission = mission.id
		go.disabled = !campaign.reached(mission.id)
		go.addEventListener('click', () => {
			close()
			play(mission.id)
		})
		row.append(words, go)
		rows.append(row)
	}
	const back = el('button', '', 'Close')
	back.addEventListener('click', close)
	box.append(back)
	veil.addEventListener('click', (event) => event.target === veil && close())
	veil.addEventListener('keydown', (event) => event.key === 'Escape' && close())
	veil.append(box)
	element.append(veil)
	back.focus()
	return close
}
