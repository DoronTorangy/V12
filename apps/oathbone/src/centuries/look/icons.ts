/**
 * The pictures of what this mode has and the campaign has not (`art/centuries` paints them into `public/images/centuries`), and which of the folk's stand for
 * the rest. Whoever is under something sees the picture of what did it: a mark of an item is the item's, a hero's the ability's. `tests/centuriesIcons.test.ts`
 * says what is without one
 */
import type { IconSet } from '@v12-engine/client'
import { icons as folk } from 'folk/view'
import { items } from '../items'

type Kind = 'items' | 'abilities' | 'buffs'
const bare = (id: string) => id.replace(/^rc\./, '')
const painted = (kind: Kind, name: string) => `/images/centuries/${kind}/${name}.webp`

/** The picture of an item, by its id */
export const itemIcon = (id: string): string => painted('items', bare(id))

/** What the heroes do that the folk of the campaign do not, the vows, and the way home */
const ABILITIES = [
	...['countedhouses', 'hawser', 'ballast', 'keelcut', 'longthrust', 'deadreef', 'vault', 'saltmarsh', 'stapled', 'lid', 'roll', 'takenin'],
	...['curtain', 'through', 'drawnveil', 'moontails', 'onlydance', 'longroad', 'gravemoss', 'bankedcoals', 'burntquills', 'sixeyes', 'drawnblades'],
	...['scythesnap', 'deadbranch', 'shedhusk', 'thicket', 'everyoneschild', 'ribstride', 'anothername', 'headwind', 'wedbelow', 'blackwater'],
	...['shortfuse', 'squib', 'oldglass', 'splinter', 'smallprint', 'coldclause', 'biggame', 'sealegs', 'stillair', 'falconstep'],
	...['twobarrels', 'bothatonce', 'slagladle', 'loadontherun', 'wholekeg', 'markedstock', 'longshot', 'blanket', 'burrtrap', 'onebreath'],
	...['burningteeth', 'bile', 'onallfours', 'everylasttooth', 'staples', 'potsherd', 'totheflame', 'boneneedle'],
	...['lurelight', 'longline', 'divingbell', 'openthesluice', 'foursons', 'thunderskin', 'namesspoken', 'therest'],
	...['twomouths', 'hush', 'borrowedface', 'whatyoureallyare', 'recall'],
	...['rc.slip', 'rc.mend', 'rc.claim', 'rc.fetch', 'rc.hobble', 'rc.unbind']
]

/** What is on somebody and comes from no ability and no item, or is not to be taken for it */
const BUFFS = [
	...['rc.rooted', 'rc.slowed', 'rc.grown', 'rc.unmoved', 'rc.outward', 'rc.lamplight', 'rc.marrow', 'rc.bearing', 'rc.lamped', 'rc.marked'],
	...['rc.bone.salt', 'rc.bone.storm', 'rc.bone.dusk', 'rc.inside', 'rc.left', 'rc.wounded', 'rc.shroud.spent', 'rc.loading']
]

/** What goes off by itself: the picture of what laid it */
const LAID = {
	'rc.kegburst': 'kegtoss',
	'rc.kegtouched': 'kegtoss',
	'rc.chargeburst': 'shortfuse',
	'rc.armslams': 'krakenrise',
	'rc.restbeat': 'therest',
	'rc.restwide': 'therest'
}

/** The ability somebody is under, by the mark it leaves */
const LEFT_BY: Record<string, string> = {
	'rc.castline': 'skybreak',
	'rc.rodline': 'skybreak',
	'rc.rodpair': 'skybreak',
	'rc.forkline': 'forklight',
	'rc.steers': 'grandfinale',
	'rc.burstnow': 'grandfinale',
	'rc.counted': 'countedhouses',
	'rc.inhall': 'knee',
	'rc.anchorrope': 'breaker',
	'rc.anchorhaul': 'breaker',
	'rc.roped': 'hawser',
	'rc.highshield': 'highwater',
	'rc.guarding': 'kingsword',
	'rc.pricked': 'pikewall',
	'rc.deadreef': 'deadreef',
	'rc.behindthegap': 'saltmarsh',
	'rc.takenalong': 'roll',
	'rc.sheltered': 'takenin',
	'rc.takenin': 'takenin',
	'rc.curtain': 'curtain',
	'rc.cut': 'through',
	'rc.drawnveil': 'drawnveil',
	'rc.danced': 'onlydance',
	'rc.dancing': 'onlydance',
	'rc.longroad': 'longroad',
	'rc.banking': 'bankedcoals',
	'rc.pouring': 'heartfire',
	'rc.ownfire': 'phoenixfire',
	'rc.coals': 'bankedcoals',
	'rc.scorched': 'burntquills',
	'rc.ashka.risen': 'phoenixfire',
	'rc.snapped': 'scythesnap',
	'rc.deadbranch': 'deadbranch',
	'rc.ambush': 'deadbranch',
	'rc.shed': 'shedhusk',
	'rc.runs': 'shedhusk',
	'rc.skin': 'shedhusk',
	'rc.onthread': 'redthread',
	'rc.threadline': 'redthread',
	'rc.thorned': 'thicket',
	'rc.inhedge': 'thicket',
	'rc.hedged': 'thicket',
	'rc.ribsopen': 'ribstride',
	'rc.young': 'everyoneschild',
	'rc.name': 'anothername',
	'rc.wet': 'wedbelow',
	'rc.armstrong': 'krakenrise',
	'rc.fuse': 'shortfuse',
	'rc.squibfuse': 'shortfuse',
	'rc.likeness': 'mirrorcourt',
	'rc.glassed': 'oldglass',
	'rc.enthralled': 'enthrall',
	'rc.owes': 'smallprint',
	'rc.called': 'nobodyleft',
	'rc.sealegs': 'sealegs',
	'rc.barreled': 'reelin',
	'rc.adrift': 'reelin',
	'rc.lastrope': 'lastiron',
	'rc.tailwind': 'updraft',
	'rc.underrain': 'arrowfall',
	'rc.stillair': 'stillair',
	'rc.falcon': 'falconstep',
	'rc.barrels': 'twobarrels',
	'rc.loadrun': 'loadontherun',
	'rc.shellin': 'loadontherun',
	'rc.keg': 'wholekeg',
	'rc.notch': 'markedstock',
	'rc.blanket': 'blanket',
	'rc.underfoot': 'burrtrap',
	'rc.burred': 'burrtrap',
	'rc.aimedat': 'onebreath',
	'rc.tooth': 'sourspit',
	'rc.burningteeth': 'burningteeth',
	'rc.biled': 'bile',
	'rc.allfours': 'onallfours',
	'rc.sherd': 'potsherd',
	'rc.needled': 'boneneedle',
	'rc.lured': 'lurelight',
	'rc.swung': 'lurelight',
	'rc.lurerests': 'lurelight',
	'rc.chipped': 'stapled',
	'rc.whitehot': 'heartfire',
	'rc.gritted': 'pikewall',
	'rc.hooked': 'longline',
	'rc.belled': 'divingbell',
	'rc.foursons': 'foursons',
	'rc.named': 'namesspoken',
	'rc.named.again': 'namesspoken',
	'rc.rest': 'therest',
	'rc.pulse': 'quickbeat',
	'rc.pulse.again': 'quickbeat',
	'rc.borrowed': 'borrowedface',
	'rc.known': 'whatyoureallyare',
	'rc.whispers': 'whatyoureallyare',
	'rc.laidbare': 'whatyoureallyare',
	'rc.hobbled': 'rc.hobble',
	// (the dummy's, on the practice field: it is held together)
	'rc.straw': 'staples'
}
/** The same of an item */
const WORN: Record<string, string> = {
	'rc.roaming': 'rc.herderboots',
	// (a hero slipping through their own side's minions)
	'rc.slips': 'rc.wornboots',
	'rc.noosed': 'rc.gallowsrope',
	'rc.honed': 'rc.throatcutter',
	'rc.unseen': 'rc.nightglass',
	'rc.nailed': 'rc.siegenail',
	'rc.pinned': 'rc.siegenail',
	'rc.pinned.spent': 'rc.siegenail',
	'rc.tripped': 'rc.gallowsrope',
	'rc.echoed': 'rc.echoskull',
	'rc.soaked': 'rc.blackwaterphial',
	'rc.pyre.burn': 'rc.pyrelens',
	'rc.stopped': 'rc.stoppedhourglass',
	'rc.tolled': 'rc.gravebell',
	'rc.tolled.spent': 'rc.gravebell',
	'rc.shroud': 'rc.mothshroud',
	'rc.chained': 'rc.chainwinder',
	'rc.lanternlit': 'rc.drownedlantern',
	'rc.threaded': 'rc.mercyneedle',
	'rc.threaded.spent': 'rc.mercyneedle',
	'rc.ramming': 'rc.herdhorn',
	'rc.rammed': 'rc.herdhorn',
	'rc.herded': 'rc.herdhorn',
	'rc.linked': 'rc.oathlink',
	'rc.stitched': 'rc.stitchedshroud',
	'rc.fed': 'rc.bloodbread',
	'rc.oathwine': 'rc.oathwine',
	'rc.redphial': 'rc.redphial',
	'rc.deepphial': 'rc.deepphial',
	'rc.harefoot': 'rc.harefootoil',
	'rc.barked': 'rc.barkdraught',
	'rc.whetted': 'rc.whetoil',
	'rc.bitten': 'rc.whetoil',
	'rc.crowed': 'rc.cagedcrow',
	'rc.salved': 'rc.nightsalve'
}
/** What the folk's own are under by another name */
const CALLED: Record<string, string> = { 'rc.alight': 'burning', 'rc.charred': 'burning', 'rc.bleeding': 'rent', 'rc.quickened.again': 'quickened' }

const map = (of: Record<string, string>, picture: (as: string) => string) =>
	Object.fromEntries(Object.entries(of).map(([id, as]) => [id, picture(as)]))
const folkAbilities: Record<string, string> = folk.abilities
const folkBuffs: Record<string, string> = folk.buffs

const abilities: Record<string, string> = {
	...folkAbilities,
	...Object.fromEntries(ABILITIES.map((id) => [id, painted('abilities', bare(id))])),
	...Object.fromEntries(items.flatMap(({ id, ability, passive }) => [ability, passive].flatMap((of) => (of ? [[of, itemIcon(id)]] : []))))
}
Object.assign(
	abilities,
	map(LAID, (as) => abilities[as])
)

/** Everything of the mode that has a picture, by its id: laid into the view (`hud.icons`), the faces beside them */
export const centuriesIcons = {
	items: Object.fromEntries(items.map(({ id }) => [id, itemIcon(id)])),
	abilities,
	buffs: {
		...folkBuffs,
		// (`rc.steadfast` is the campaign's `steadfast`, and so on)
		...Object.fromEntries(Object.entries(folkBuffs).map(([id, picture]) => [`rc.${id}`, picture])),
		...map(CALLED, (as) => folkBuffs[as]),
		...map(LEFT_BY, (as) => abilities[as]),
		...map(WORN, itemIcon),
		...Object.fromEntries(BUFFS.map((id) => [id, painted('buffs', bare(id))]))
	}
} satisfies IconSet
