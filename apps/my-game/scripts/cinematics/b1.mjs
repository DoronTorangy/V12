/**
 * Book I's cinematics (`campaign.md` Part 4, I.1–I.8), as beats: each its shots in the play area's own cells, the
 * lines said over them, and the spectacle of `book-two.md` §7 "Book I gets" (`vocabulary.mjs`)
 */
import { cinematic, given, line, page, shot } from './vocabulary.mjs'

export const BOOK_ONE = [
	// I.1 The First Ship
	cinematic('b1.firstship.intro', {
		name: 'The First Ship — intro',
		hour: 1,
		beats: [
			{ shot: shot(62, 9, 16, 0.2, 0.9), lines: [page('b1.firstship.intro.page')] },
			{
				shot: shot(60, 8, 11, 0.5, 0.42),
				lines: [line('halvan', 'b1.firstship.intro.1'), line('sera', 'b1.firstship.intro.2')],
				// the Patience's hull in the swell, and the storm's lightning over the bar
				handheld: 0.35,
				fx: [{ fx: 'lightning', at: { x: 84, z: 30 }, delay: 1.5, for: null }],
				flash: '#dfe8ff',
				flashAt: 1.5,
				shake: 0.4,
				shakeAt: 1.6
			},
			{
				shot: shot(62, 16, 22, -0.2, 0.6, 0.85),
				lines: [line('anneth', 'b1.firstship.intro.3'), line('tomas', 'b1.firstship.intro.4'), line('edrin', 'b1.firstship.intro.5')]
			},
			// the Hearth-pot's boat over the bar, slowly: the sea white round it
			{ shot: shot(38, 16, 9, 0.9, 0.38, 0.9), lines: [], hold: 2.6, slow: 0.35, fx: [{ fx: 'splash', on: 'edrinBoat' }], handheld: 0.25 },
			{ shot: shot(108, 76, 26, -0.4, 0.4, 0.8), lines: [], hold: 3.5 }
		]
	}),
	cinematic('b1.firstship.outro', {
		name: 'The First Ship — outro',
		hour: 6,
		beats: [
			{ shot: shot(50, 70, 14, 0.3, 0.55), lines: [line('halvan', 'b1.firstship.outro.1')] },
			{ shot: shot(52, 71, 9, -0.4, 0.45), lines: [line('anneth', 'b1.firstship.outro.2'), line('edrin', 'b1.firstship.outro.3')] },
			{ shot: shot(108, 82, 20, -0.5, 0.35, 0.85), lines: [line('tomas', 'b1.firstship.outro.4'), line('sera', 'b1.firstship.outro.5')] },
			{ shot: shot(50, 70, 18, 0.1, 1.05), lines: [page('b1.firstship.outro.page')], hold: 2 }
		]
	}),
	// I.2 Salt Ground
	cinematic('b1.saltground.intro', {
		name: 'Salt Ground — intro',
		hour: 7,
		beats: [
			{ shot: shot(52, 80, 18, 0.3, 1.1), lines: [page('b1.saltground.intro.page')] },
			{
				shot: shot(54, 70, 40, 0.1, 0.75, 0.8),
				// the tide coming over the flats under the morning's mist
				fx: [
					{ fx: 'mist', at: 'flatsC', params: { radius: 14 } },
					{ fx: 'mist', at: 'flatsB', params: { radius: 12 }, delay: 2 }
				],
				lines: [
					line('sera', 'b1.saltground.intro.1'),
					line('anneth', 'b1.saltground.intro.2'),
					line('sera', 'b1.saltground.intro.3'),
					line('edrin', 'b1.saltground.intro.4')
				]
			},
			{ rail: 'headlandRoad', distance: 14, pitch: 0.65, lines: [], hold: 4 }
		]
	}),
	cinematic('b1.saltground.clerk', {
		name: 'Salt Ground — the clerk',
		beats: [
			{
				shot: shot(50, 84, 14, -0.4, 0.6),
				lines: [
					line('clerk', 'b1.saltground.clerk.1'),
					line('edrin', 'b1.saltground.clerk.2'),
					line('clerk', 'b1.saltground.clerk.3'),
					line('edrin', 'b1.saltground.clerk.4'),
					line('clerk', 'b1.saltground.clerk.5')
				],
				choice: {
					name: 'tax',
					question: 'b1.saltground.taxChoice',
					options: [
						['pay', 'b1.saltground.taxPay'],
						['refuse', 'b1.saltground.taxRefuse']
					]
				}
			}
		]
	}),
	// I.3 The Herd on the Fields
	cinematic('b1.herd.intro', {
		name: 'The Herd on the Fields — intro',
		hour: 6,
		beats: [
			{ shot: shot(28, 58, 16, 0.3, 1.05), lines: [page('b1.herd.intro.page')] },
			{ shot: shot(30, 56, 30, 0.5, 0.6, 0.85), lines: [], hold: 3 },
			{
				shot: shot(44, 60, 14, -0.6, 0.5),
				lines: [
					line('tomas', 'b1.herd.intro.1'),
					line('edrin', 'b1.herd.intro.2'),
					line('tomas', 'b1.herd.intro.3'),
					line('edrin', 'b1.herd.intro.4'),
					line('anneth', 'b1.herd.intro.5')
				]
			},
			// the kraal across the stream at dawn, its fires
			{
				shot: shot(84, 58, 22, -1.2, 0.45, 0.85),
				lines: [],
				hold: 3.5,
				fx: [
					{ fx: 'campfire', on: 'guestFire' },
					{ fx: 'smoke', at: { x: 100, z: 62 }, params: { size: 0.6 } }
				]
			}
		]
	}),
	cinematic('b1.herd.talk', {
		name: 'The Herd on the Fields — the talk at the guest-fire',
		beats: [
			{ shot: shot(95, 58, 9, 0.3, 0.42), lines: [line('tarin', 'b1.herd.talk.1'), line('tarin', 'b1.herd.talk.2')] },
			{ shot: shot(94, 59, 8, -0.8, 0.4), lines: [line('edrin', 'b1.herd.talk.3'), line('tarin', 'b1.herd.talk.4')], hold: 1.5 }
		]
	}),
	cinematic('b1.herd.decision', {
		name: 'The Herd on the Fields — the fields decided',
		hour: 18,
		beats: [
			{
				shot: shot(36, 58, 26, 0.4, 0.6),
				lines: [],
				choice: {
					name: 'herds',
					question: 'b1.herd.decision.question',
					options: [
						['fenced', 'b1.herd.decision.fenced'],
						['shared', 'b1.herd.decision.shared'],
						['traded', 'b1.herd.decision.traded']
					]
				}
			}
		]
	}),
	cinematic('b1.herd.outro', {
		name: 'The Herd on the Fields — outro',
		hour: 19,
		params: { herds: { kind: 'choice', default: 'shared' } },
		beats: [
			{ shot: shot(40, 58, 22, 0.5, 0.55), lines: [], hold: 3 },
			{ shot: shot(66, 60, 18, -0.4, 0.5), lines: [], hold: 2.5 },
			{ shot: shot(90, 64, 16, -0.9, 0.45), lines: [line('mael', 'b1.herd.outro.1'), line('tarin', 'b1.herd.outro.2')] },
			{ shot: shot(28, 58, 16, 0.2, 1.05), lines: [page('b1.herd.outro.page')], hold: 2 }
		]
	}),
	cinematic('b1.herd.raid', {
		name: 'The Herd on the Fields — the raid',
		hour: 23,
		beats: [
			{ shot: shot(96, 52, 20, -1, 0.5), lines: [], hold: 3 },
			{ shot: shot(30, 60, 26, 0.6, 0.55), lines: [], hold: 4 }
		]
	}),
	// I.4 Fever Tide
	cinematic('b1.fever.intro', {
		name: 'Fever Tide — intro',
		hour: 22,
		beats: [
			{ shot: shot(48, 22, 16, 0, 1.05), lines: [page('b1.fever.intro.page')] },
			{
				shot: shot(48, 26, 12, 0.4, 0.5),
				lines: [
					line('halvan', 'b1.fever.intro.1'),
					line('sera', 'b1.fever.intro.2'),
					line('anneth', 'b1.fever.intro.3'),
					line('edrin', 'b1.fever.intro.4')
				]
			},
			{ shot: shot(48, 60, 40, 0, 0.75, 0.85), lines: [], hold: 3.5 }
		]
	}),
	cinematic('b1.fever.outro', {
		name: 'Fever Tide — outro',
		hour: 20,
		params: { book: { kind: 'choice', default: 'none' } },
		beats: [
			{ shot: shot(48, 24, 10, 0.4, 0.45), lines: [line('halvan', 'b1.fever.outro.1'), line('edrin', 'b1.fever.outro.2')] },
			{ shot: shot(46, 22, 9, -0.4, 0.45), lines: [line('anneth', 'b1.fever.outro.3'), line('edrin', 'b1.fever.outro.4')] },
			// the sea's edge coming back over the shoal, under mist
			{
				shot: shot(48, 60, 30, 0, 0.7, 0.85),
				lines: [page('b1.fever.outro.page')],
				hold: 2,
				fx: [{ fx: 'mist', at: 'shoal', params: { radius: 16 } }]
			}
		]
	}),
	// I.5 The First Fire
	cinematic('b1.fire.intro', {
		name: 'The First Fire — intro',
		hour: 22,
		beats: [
			// the Wick barn burning on the far dyke, under the page
			{
				shot: shot(61, 110, 16, -0.3, 1.05),
				lines: [page('b1.fire.intro.page')],
				fx: [
					{ fx: 'fire', on: 'byre', params: { size: 1.4 } },
					{ fx: 'embers', on: 'byre' },
					{ fx: 'smoke', on: 'byre', params: { size: 1.6 } }
				]
			},
			{
				shot: shot(58, 60, 16, 0.4, 0.55),
				lines: [line('tomas', 'b1.fire.intro.1'), line('edrin', 'b1.fire.intro.2'), line('sera', 'b1.fire.intro.3'), line('tomas', 'b1.fire.intro.4')]
			},
			// the riders on the meadow, the first fire-arrows going over
			{
				shot: shot(100, 66, 30, -1.4, 0.4, 0.8),
				lines: [line('brannoc', 'b1.fire.intro.5')],
				hold: 1.5,
				fx: [
					{ fx: 'fire-trail', at: 'archers', delay: 0.5, for: 2 },
					{ fx: 'torch', at: 'brannoc' }
				]
			}
		]
	}),
	cinematic('b1.fire.choice', {
		name: 'The First Fire — at dawn',
		hour: 6,
		beats: [
			{
				shot: shot(70, 64, 26, -1.2, 0.5),
				lines: [],
				choice: {
					name: 'pursue',
					question: 'b1.fire.choice.question',
					options: [
						['pursue', 'b1.fire.choice.pursue'],
						['letGo', 'b1.fire.choice.letGo']
					]
				}
			}
		]
	}),
	cinematic('b1.fire.outro', {
		name: 'The First Fire — outro',
		hour: 6.5,
		params: { pursued: { kind: 'choice', default: 'letGo' }, spared: { kind: 'number', default: 0 } },
		beats: [
			// the Wick barn at dawn: its roof goes in
			{
				shot: shot(58, 110, 15, 0.4, 0.5),
				lines: [],
				hold: 3,
				kill: [{ unit: 'byre', how: 'burnt' }],
				fx: [{ fx: 'smoke', at: { x: 54.5, z: 113 }, params: { size: 1.8 } }],
				hour: 6
			},
			{ shot: shot(58, 62, 14, 0.5, 0.5), lines: [], hold: 2.5 },
			{
				shot: shot(62, 64, 12, -0.6, 0.45),
				together: true,
				lines: [
					line('tomas', 'b1.fire.outro.pursued.1', given('pursued', 'pursued')),
					line('sera', 'b1.fire.outro.letGo.1', given('pursued', 'letGo'))
				]
			},
			{
				shot: shot(62, 64, 11, -0.5, 0.45),
				together: true,
				lines: [
					line('edrin', 'b1.fire.outro.pursued.2', given('pursued', 'pursued')),
					line('edrin', 'b1.fire.outro.letGo.2', given('pursued', 'letGo'))
				]
			},
			{
				shot: shot(62, 64, 11, -0.4, 0.45),
				lines: [
					line('tomas', 'b1.fire.outro.pursued.3', given('pursued', 'pursued')),
					line('edrin', 'b1.fire.outro.pursued.4', given('pursued', 'pursued'))
				]
			},
			{
				shot: shot(54, 64, 8, 0.2, 0.5),
				lines: [
					page('b1.fire.outro.sheet'),
					line('anneth', 'b1.fire.outro.1'),
					line('edrin', 'b1.fire.outro.2'),
					line('anneth', 'b1.fire.outro.3'),
					line('edrin', 'b1.fire.outro.4')
				]
			},
			{ shot: shot(52, 64, 18, 0.1, 1.05), lines: [page('b1.fire.outro.page')], hold: 2 }
		]
	}),
	// I.6 The Queen's Gift
	cinematic('b1.gift.intro', {
		name: 'The Queen’s Gift — intro',
		hour: 21,
		beats: [
			{ shot: shot(64, 88, 16, 0.2, 1.05), lines: [page('b1.gift.intro.page')] },
			{
				shot: shot(66, 86, 9, 0.5, 0.42),
				lines: [
					line('envoy', 'b1.gift.intro.1'),
					line('edrin', 'b1.gift.intro.2'),
					line('envoy', 'b1.gift.intro.3'),
					line('sera', 'b1.gift.intro.4'),
					line('edrin', 'b1.gift.intro.5'),
					line('envoy', 'b1.gift.intro.6')
				]
			},
			// the sluices in the sleet, the sea's water at the gates
			{
				shot: shot(32, 22, 12, 0.3, 0.45, 0.8),
				lines: [],
				hold: 3.5,
				weather: { kind: 'sleet', amount: 0.8 },
				fx: [
					{ fx: 'splash', on: 'sluice02', params: { size: 0.8 } },
					{ fx: 'splash', on: 'sluice03', params: { size: 0.8 }, delay: 0.7 },
					{ fx: 'ripple', at: { x: 30, z: 18 } }
				]
			}
		]
	}),
	cinematic('b1.gift.outro', {
		name: 'The Queen’s Gift — outro',
		hour: 7,
		params: { alive: { kind: 'choice', default: 'none' }, flooded: { kind: 'number', default: 0 } },
		beats: [
			{ shot: shot(10, 12, 22, 0.8, 0.45), lines: [line('sera', 'b1.gift.outro.1'), line('edrin', 'b1.gift.outro.2')] },
			{
				shot: shot(66, 88, 8, -0.4, 0.45),
				together: true,
				lines: [line('agent', 'b1.gift.outro.3', given('alive', 'alive'))]
			},
			{ shot: shot(66, 88, 8, -0.3, 0.45), together: true, lines: [line('edrin', 'b1.gift.outro.4', given('alive', 'alive'))] },
			{
				shot: shot(62, 90, 9, 0.3, 0.45),
				lines: [
					line('anneth', 'b1.gift.outro.5'),
					line('edrin', 'b1.gift.outro.6'),
					line('anneth', 'b1.gift.outro.7'),
					line('edrin', 'b1.gift.outro.8')
				]
			},
			{ shot: shot(64, 88, 18, 0.1, 1.05), lines: [page('b1.gift.outro.page')], hold: 2 }
		]
	}),
	// I.7 The Caul in Flood
	cinematic('b1.flood.intro', {
		name: 'The Caul in Flood — intro',
		hour: 9,
		beats: [
			{ shot: shot(34, 92, 16, 0.2, 1.05), lines: [page('b1.flood.intro.page')] },
			{ shot: shot(80, 90, 60, 0.1, 0.6, 0.85), lines: [], hold: 3 },
			{
				shot: shot(38, 90, 12, 0.6, 0.45),
				lines: [
					line('tomas', 'b1.flood.intro.1'),
					line('edrin', 'b1.flood.intro.2'),
					line('tomas', 'b1.flood.intro.3'),
					line('edrin', 'b1.flood.intro.4'),
					line('tomas', 'b1.flood.intro.5'),
					line('edrin', 'b1.flood.intro.6')
				]
			},
			{ shot: shot(110, 84, 18, -0.8, 0.45, 0.85), lines: [], hold: 3 }
		]
	}),
	cinematic('b1.flood.outro', {
		name: 'The Caul in Flood — outro',
		hour: 19,
		params: { drowned: { kind: 'number', default: 0 } },
		beats: [
			// where the bridge was: the river through it, rubble in the white water, the mist off it
			{
				shot: shot(70, 44, 18, -0.5, 0.42, 0.85),
				lines: [],
				hold: 3,
				fx: [
					{ fx: 'rubble-fall', at: { x: 72, z: 40 }, for: null },
					{ fx: 'splash', at: { x: 70, z: 40 }, params: { size: 1.6 }, delay: 0.4 },
					{ fx: 'mist', at: { x: 72, z: 44 }, params: { radius: 10 } }
				],
				shake: 0.5,
				shakeAt: 0.4
			},
			{ shot: shot(136, 128, 24, 0.6, 0.45), lines: [], hold: 3 },
			{
				shot: shot(134, 126, 9, -0.4, 0.4),
				lines: [
					line('tarin', 'b1.flood.outro.1'),
					line('edrin', 'b1.flood.outro.2'),
					line('tarin', 'b1.flood.outro.3'),
					line('tarin', 'b1.flood.outro.4'),
					line('edrin', 'b1.flood.outro.5'),
					line('tarin', 'b1.flood.outro.6'),
					line('edrin', 'b1.flood.outro.7')
				]
			},
			{ shot: shot(34, 92, 18, 0.1, 1.05), lines: [page('b1.flood.outro.page')], hold: 2 }
		]
	}),
	// I.8 The Water Compact
	cinematic('b1.compact.intro', {
		name: 'The Water Compact — intro',
		hour: 12,
		beats: [
			{ shot: shot(63, 64, 18, 0.2, 1.05), lines: [page('b1.compact.intro.page')] },
			{ shot: shot(63, 58, 11, -0.4, 0.45), lines: [line('kesh', 'b1.compact.intro.1')] },
			{ shot: shot(56, 64, 12, 0.6, 0.45), lines: [line('halvan', 'b1.compact.intro.2'), line('edrin', 'b1.compact.intro.3')] },
			{
				shot: shot(63, 68, 9, 0.1, 0.4),
				lines: [
					line('tarin', 'b1.compact.intro.compact1'),
					line('tarin', 'b1.compact.intro.compact2'),
					line('tarin', 'b1.compact.intro.compact3'),
					line('edrin', 'b1.compact.intro.4'),
					line('tarin', 'b1.compact.intro.5')
				]
			},
			{ shot: shot(64, 92, 24, 3.1, 0.5, 0.8), lines: [], hold: 3 }
		]
	}),
	cinematic('b1.compact.garrick', {
		name: 'The Water Compact — Garrick',
		beats: [
			{ shot: shot(62, 65, 7, 0.8, 0.35, 0.8), lines: [line('garrick', 'b1.compact.garrick.1'), line('tarin', 'b1.compact.garrick.2')] },
			// Tarin's blow, slowly; the flash of it
			{ shot: shot(61, 66, 5, -0.6, 0.3, 0.95), lines: [], hold: 2.2, slow: 0.3, flash: '#fff4e0', flashAt: 0.4, shake: 0.6, shakeAt: 0.4 }
		]
	}),
	cinematic('b1.compact.fee', {
		name: 'The Water Compact — Kesh’s fee',
		beats: [
			{
				shot: shot(63, 58, 10, -0.3, 0.42),
				lines: [line('kesh', 'b1.compact.fee.1')],
				choice: {
					name: 'fee',
					question: 'b1.compact.feeChoice.question',
					options: [
						['paid', 'b1.compact.feeChoice.paid'],
						['refused', 'b1.compact.feeChoice.refused']
					]
				}
			}
		]
	}),
	cinematic('b1.compact.outro', {
		name: 'The Water Compact — outro',
		hour: 19,
		params: { held: { kind: 'number', default: 0 }, killed: { kind: 'number', default: 0 }, fee: { kind: 'choice', default: 'paid' } },
		beats: [
			{ shot: shot(61, 65, 8, 0.6, 0.4), lines: [page('b1.compact.outro.fourthLine')], hold: 1.5 },
			{
				shot: shot(66, 66, 10, -0.8, 0.35),
				lines: [
					line('tarin', 'b1.compact.outro.1'),
					line('edrin', 'b1.compact.outro.2'),
					line('tarin', 'b1.compact.outro.3'),
					line('edrin', 'b1.compact.outro.4')
				]
			},
			// evening: the pavilion struck and its dust, torches lit on the island
			{
				shot: shot(40, 100, 30, -0.6, 0.45, 0.8),
				lines: [],
				hold: 4,
				hour: 19.5,
				kill: [{ unit: 'pavilion' }],
				fx: [
					{ fx: 'dust', on: 'pavilion', params: { size: 1.5 } },
					{ fx: 'torch', at: { x: 58, z: 63 } },
					{ fx: 'torch', at: { x: 68, z: 66 } },
					{ fx: 'torch', at: { x: 63, z: 58 } }
				]
			},
			{
				shot: shot(58, 64, 8, 0.3, 0.45),
				lines: [
					line('anneth', 'b1.compact.outro.5'),
					line('edrin', 'b1.compact.outro.6'),
					line('anneth', 'b1.compact.outro.7'),
					line('edrin', 'b1.compact.outro.8'),
					line('anneth', 'b1.compact.outro.9'),
					line('edrin', 'b1.compact.outro.10')
				]
			},
			{ shot: shot(63, 64, 18, 0.1, 1.05), lines: [page('b1.compact.outro.page'), page('b1.compact.outro.title')], hold: 2.5 }
		]
	}),
	cinematic('b1.saltground.outro', {
		name: 'Salt Ground — outro',
		hour: 19,
		beats: [
			{
				shot: shot(64, 50, 22, 0.5, 0.55),
				lines: [line('sera', 'b1.saltground.outro.1'), line('edrin', 'b1.saltground.outro.2'), line('sera', 'b1.saltground.outro.3')]
			},
			{ shot: shot(110, 60, 46, 1.3, 0.35, 0.85), lines: [line('edrin', 'b1.saltground.outro.4'), line('halvan', 'b1.saltground.outro.5')] },
			{ shot: shot(52, 80, 16, 0.2, 1.1), lines: [page('b1.saltground.outro.page')], hold: 2 }
		]
	})
]
