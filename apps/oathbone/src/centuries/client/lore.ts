/** Who the twenty-five are, for the gallery and the Vigil: what they are good for, whom they go well with and have trouble from, their story and a line of theirs */

export type Hard = 'Easy' | 'Medium' | 'Hard'

export interface Lore {
	/** What one is in a team, in a word or two */
	role: string
	hard: Hard
	/** Damage, toughness and control, one to five */
	bars: readonly [damage: number, toughness: number, control: number]
	/** Heroes they fight well beside, and those who give them trouble */
	beside: readonly string[]
	trouble: readonly string[]
	/** What they say */
	said: string
	/** Their story, a paragraph each */
	story: readonly string[]
}

export const LORE: Record<string, Lore> = {
	// ---- top
	tidesworn: {
		role: 'Tank',
		hard: 'Easy',
		bars: [2, 5, 4],
		beside: ['krakenbride', 'glazemother'],
		trouble: ['whalebane', 'skarneth'],
		said: 'Forty-one houses. Ask me their names.',
		story: [
			'When the army came down the coast road, Orsen opened the sea gates. Three of his own villages lay behind them. He had walked through all three the evening before, and counted the houses.',
			'It worked. The army drowned, Brinehold stood, and nobody in the harbor has ever spoken of it to his face. He would rather they did.',
			'Later he went down with his own ship, in golden armor, and came up again. He keeps the anchor. He says a man ought to carry what pulls at him.'
		]
	},
	aldrec: {
		role: 'Heavy fighter',
		hard: 'Medium',
		bars: [4, 4, 3],
		beside: ['motherrend', 'drumcaller'],
		trouble: ['skyquiver', 'glazewarden'],
		said: 'I gave the order. I am still giving it.',
		story: [
			'Aldrec was king of Brinehold before Orsen, and a better one. He knew the price of rope and the names of the pilots. When the fleet was lost he stayed aboard, because it was his fleet.',
			'The dead found him useful. He walked up the beach one autumn with water running out of his sleeves, and the harbor bell rang for a king, and then it stopped.',
			'He does as he is told now. But at night he still gives orders to ships that sank with him, and sometimes something out there answers.'
		]
	},
	reefpiker: {
		role: 'Fighter with reach',
		hard: 'Medium',
		bars: [3, 4, 3],
		beside: ['deepcaller', 'tidesworn'],
		trouble: ['hawkflint', 'silkreaver'],
		said: 'This far. I have a pike that says so.',
		story: [
			'There was a gap in the sea wall at Saltmarsh, as wide as a cart. The masons needed nine days. Maren stood in it for eleven.',
			'On the sixth day she noticed that she could not feel her left hand, and that it had barnacles on it. She decided to think about that later.',
			'The gap is closed. The reef never quite let go of her, and she has stopped asking it to. Coral is good armor, and it does not need polishing.'
		]
	},
	glazewarden: {
		role: 'Tank',
		hard: 'Easy',
		bars: [2, 5, 4],
		beside: ['slagbarrel', 'glazemother'],
		trouble: ['krakenbride', 'whalebane'],
		said: 'Hm. Still warm.',
		story: [
			'Corm is a jar. Oma threw him in the worst winter Coldforge ever had, to carry the last of the embers over the pass, and because nobody was left who could lift him she taught him to walk.',
			'He fell eleven times on the way. She stapled him wherever they stopped. When they lifted the lid on the other side, the embers were still red.',
			'Nobody has told him that it is over. He picks up whoever looks cold, puts them inside and closes the lid, and is surprised when they object.'
		]
	},
	veildancer: {
		role: 'Duelist',
		hard: 'Hard',
		bars: [5, 2, 2],
		beside: ['palewing', 'duskregent'],
		trouble: ['tidesworn', 'deepcaller'],
		said: 'You were looking at the veil.',
		story: [
			'In the wood they dance for the dead: one dancer, one veil, one night. Liss was the best there was. When her teacher died she danced for him until morning, and would not stop at the end.',
			'Nobody has seen her face since. It may be that there is a rule about it. It may be that she forgot she still had the veil on.',
			'She says fighting is the same dance with somebody else in it. Most people are poor partners. She is patient with them for about as long as it takes.'
		]
	},
	// ---- jungle
	herdfather: {
		role: 'Starts fights',
		hard: 'Easy',
		bars: [2, 5, 4],
		beside: ['stormshepherd', 'cinderhart'],
		trouble: ['thornmantle', 'skarneth'],
		said: 'Walk behind me. It is a path once I have been there.',
		story: [
			'Every herd on the plateau has a bell, and when the herd is gone somebody has to take it. Bram takes it. He has so many in his antlers now that he is heard a valley away.',
			'He carries the names as well: those of people who have nobody left to say them. He says them while he walks. It takes him from one full moon to the next.',
			'He is the gentlest thing in the Windhollow. Do not stand between him and a grave.'
		]
	},
	cinderhart: {
		role: 'Diving fighter',
		hard: 'Medium',
		bars: [4, 3, 3],
		beside: ['glazemother', 'herdfather'],
		trouble: ['tidesworn', 'whalebane'],
		said: 'The children were cold. What would you have done?',
		story: [
			'Ashka is queen in Coldforge, where the kilns went out. One night the children were freezing, and somebody came to the door who could help. She did not ask enough questions.',
			'The children lived. They put their hands in soot and printed them on her cloak, and she has worn it ever since, over a breastplate that had to be clamped shut on what burns behind it.',
			'She knows by now what she signed. Ask her whether she would do it again, and she will look at the cloak first. Then she will say yes.'
		]
	},
	silkreaver: {
		role: 'Assassin',
		hard: 'Hard',
		bars: [5, 2, 3],
		beside: ['duskregent', 'deepcaller'],
		trouble: ['glazemother', 'reefpiker'],
		said: 'Hold still. I used to do this for a living.',
		story: [
			'Vesh made the finest cloth in the wood. Brides waited two years for it. Then the other half of her grew, and the brides stopped coming.',
			'Malcor still came. He sat down on her floor as if she had the usual number of legs, and asked whether she could do something for him. That was all it took.',
			'She is his knife now. What she catches she winds up and carries on her back, neatly, with the seams on the inside. She has never liked poor work.'
		]
	},
	thornmantle: {
		role: 'Ambusher',
		hard: 'Medium',
		bars: [4, 2, 4],
		beside: ['veildancer', 'hawkflint'],
		trouble: ['skyquiver', 'herdfather'],
		said: '…',
		story: [
			'The woodcutters of the Mothveil have a saying: count the trees on your way in. They do not say what to do if there is one fewer on your way out.',
			'Ghesh stood at the edge of the wood for a whole winter once, with snow on its shoulders, because a man had gone in with a torch and would have to come out again.',
			'It does not hate anybody. It was asked to keep the wood, a long time ago, and the one who asked is dead, so there is nobody to tell it that it may sit down.'
		]
	},
	motherrend: {
		role: 'Calls her young',
		hard: 'Medium',
		bars: [4, 4, 2],
		beside: ['aldrec', 'spitejaw'],
		trouble: ['fusewick', 'cinderhart'],
		said: 'Come here. You are thin.',
		story: [
			'She walks on her own ribs, and under them hang the ones who are not born yet. She sings to them. It is a lullaby from a village that is not there any more, and she has the words almost right.',
			'Somebody must have been a mother once, in all that, for it to have come out like this. She sets a place for everyone. She knows when you have not slept.',
			'The Dreadmourn are afraid of very little. They are quiet when she goes past, and they stand up straight.'
		]
	},
	// ---- middle
	stormshepherd: {
		role: 'Mage',
		hard: 'Easy',
		bars: [4, 2, 3],
		beside: ['herdfather', 'skyquiver'],
		trouble: ['silkreaver', 'whalebane'],
		said: 'There is no room left on this arm. Do not make me start on the other.',
		story: [
			'Torrun leads the Windhollow because everybody who wanted to is dead. He writes their names on his right arm, himself, with a needle. The last ones are very small.',
			'The storm follows him as the herds do. He never called it. He thinks it mistook him for somebody, years ago, and has been too proud to admit it.',
			'People say he is hard. He counts his sheep twice every evening, and his people three times.'
		]
	},
	krakenbride: {
		role: 'Mage who holds ground',
		hard: 'Medium',
		bars: [4, 2, 4],
		beside: ['tidesworn', 'deepcaller'],
		trouble: ['skarneth', 'hawkflint'],
		said: 'It is listening. Say something kind.',
		story: [
			'Something lives under Lantern Harbor, and every few years it used to come up. Vaela was nineteen when she went down the steps to it in her mother’s linen, and asked what it would take.',
			'It has not touched the harbor since. Her father was told at breakfast. He counted the steps, afterwards, and has not been down there again.',
			'She rings a bell when she walks, so that people can get out of the way. It is not her they need to avoid. It is only that her husband is shy, and does not always look where he puts his arms.'
		]
	},
	fusewick: {
		role: 'Hits from very far',
		hard: 'Medium',
		bars: [5, 1, 2],
		beside: ['glazewarden', 'thornmantle'],
		trouble: ['veildancer', 'cinderhart'],
		said: 'That one was meant to do that!',
		story: [
			'Kiln imps live as long as their wick. Fusewick’s is down to a stump, and he has worked out that if he is quick he can still use up everything he ever built.',
			'The coat belonged to a captain of sappers, who laughed at all his jokes. He does not talk about the captain. He talks about everything else, loudly, mostly in order not to.',
			'He has nine fingers and two rockets left. He says the numbers are not connected.'
		]
	},
	duskregent: {
		role: 'Trickster',
		hard: 'Hard',
		bars: [4, 2, 4],
		beside: ['silkreaver', 'liarmouth'],
		trouble: ['veildancer', 'herdfather'],
		said: 'You have met me before. I made sure you would forget.',
		story: [
			'The Mothveil were not always of this wood. They ran from somewhere, one night, all of them. Malcor was seven, and a moth carried him. He looked back.',
			'Everybody who was older has died since. He is the only one who knows what they ran from, and he has told them that he remembers nothing. They sleep better for it.',
			'He wears the mask for strangers. Under it is a tired old man, who looks at every new face a moment too long, in case it is one he knows.'
		]
	},
	skarneth: {
		role: 'Battle mage',
		hard: 'Hard',
		bars: [5, 3, 2],
		beside: ['spitejaw', 'motherrend'],
		trouble: ['skyquiver', 'reefpiker'],
		said: 'Read it again. I will wait.',
		story: [
			'His world had gates, and he was the one who kept them. When the dark came it offered him a fair trade: open them, and your family lives. He opened them. His family lives.',
			'It was all exactly as agreed. He has thought about the wording for nine hundred years, and there is nothing wrong with it.',
			'Now he makes the bargains. He has never broken one and never lied in one, and he always asks whether you are sure. He would like somebody, one day, to say no.'
		]
	},
	// ---- bottom
	whalebane: {
		role: 'Hunter',
		hard: 'Medium',
		bars: [5, 2, 2],
		beside: ['deepcaller', 'reefpiker'],
		trouble: ['silkreaver', 'skyquiver'],
		said: 'The big one first. It is always the big one.',
		story: [
			'Forty went out after the white whale and Harrow came home. He had the rope about his hand the whole time. It was the boat that let go.',
			'He found it again four winters later. Its jaw is what he wears across his shoulders. He had thought that it would feel like something.',
			'So he hunts whatever is largest, wherever there is one. He is good company on a quiet night. He still sets out forty cups, if you let him near the table.'
		]
	},
	skyquiver: {
		role: 'Archer',
		hard: 'Easy',
		bars: [4, 1, 3],
		beside: ['drumcaller', 'stormshepherd'],
		trouble: ['silkreaver', 'cinderhart'],
		said: 'This one has your name on it. I am sorry. I did the lettering myself.',
		story: [
			'Ilka can put out a candle across a valley. At the summer fairs she used to do it for honey cakes, and was sick every year.',
			'Then there was a war to be good at. She writes a name on every arrow: not that of the one it is for, but that of the one it is owed to. She has never shot one without a name.',
			'When it is over she wants to keep bees. She has asked everybody who knows about bees. They all tell her the same thing, and she asks them again.'
		]
	},
	slagbarrel: {
		role: 'Up close',
		hard: 'Medium',
		bars: [5, 2, 2],
		beside: ['glazewarden', 'liarmouth'],
		trouble: ['hawkflint', 'krakenbride'],
		said: 'Come closer. No, closer. It is not a good gun.',
		story: [
			'Coldforge ran out of iron, and then of powder, and then of sappers. Cobb was still there. He made himself a gun out of two drainpipes and fired them in the kiln.',
			'It shoots whatever goes in: slag, nails, buttons, once a wedding ring, for which he has apologized. It carries about as far as he can spit.',
			'He sleeps an arm’s length from his powder keg. He has worked out that if it ever goes off he will be the last to hear about it.'
		]
	},
	hawkflint: {
		role: 'Sniper',
		hard: 'Hard',
		bars: [5, 1, 2],
		beside: ['thornmantle', 'deepcaller'],
		trouble: ['silkreaver', 'herdfather'],
		said: 'Seven marks. Two to go.',
		story: [
			'They carried Josk out of the fire in a blanket when he was four. He saw them over the edge of it, nine men on horses, and he never forgot a face.',
			'He learned to shoot, and then to wait, which took longer. There is a mark on the stock of his rifle for each of them. Seven have a line through them.',
			'He still has the blanket. People think he wears it for the cold.'
		]
	},
	spitejaw: {
		role: 'Wears them down',
		hard: 'Medium',
		bars: [5, 1, 2],
		beside: ['motherrend', 'liarmouth'],
		trouble: ['veildancer', 'whalebane'],
		said: 'Hhhhhhk.',
		story: [
			'Nobody gave it a name. The soldiers on the wall called it Grin, because you have to call it something when you hear it at night.',
			'It has a neck, and a jaw that opens in four, and behind its teeth it keeps a fire going. When it has spat them all it stands still for a moment, and grows more.',
			'Mother Rend says it was a sweet child. Nobody has ever been able to find out whether she is joking.'
		]
	},
	// ---- support
	glazemother: {
		role: 'Shields',
		hard: 'Easy',
		bars: [1, 4, 3],
		beside: ['glazewarden', 'slagbarrel'],
		trouble: ['thornmantle', 'skarneth'],
		said: 'Broken is only a shape. Hand me the staples.',
		story: [
			'The people of Coldforge are fired clay, and Oma threw the first of them on her wheel. She remembers every thumbprint. She has outlived most of them, and wears their names on her belt.',
			'Her gown is a vessel as tall as a man. It has been broken so often that there is more staple in it than glaze. She could make a new one in a day, and will not hear of it.',
			'She scolds everybody, kings included. Somewhere in the middle of it, one notices that nothing hurts any more.'
		]
	},
	palewing: {
		role: 'Healer',
		hard: 'Medium',
		bars: [2, 2, 3],
		beside: ['veildancer', 'skyquiver'],
		trouble: ['silkreaver', 'spitejaw'],
		said: 'I was made for something. Until they tell me, I am doing this.',
		story: [
			'One spring there was a white cocoon in the wood, where everything is dark. They all stood round it. Sylie came out, looked at them, and asked what she was for. Nobody answered.',
			'She has noticed that they stop talking when she lands. She has noticed that Malcor cannot look at her wings. She does not press them. She mends people instead, and hopes it is that.',
			'It is not that. But nobody has had the heart to tell her, and by now several hundred of them are alive because of it.'
		]
	},
	deepcaller: {
		role: 'Catches people',
		hard: 'Hard',
		bars: [2, 3, 5],
		beside: ['whalebane', 'krakenbride'],
		trouble: ['palewing', 'glazewarden'],
		said: 'There is a light down there. You would like it.',
		story: [
			'The pearl divers of Brinehold have a last mark on the rope, painted red. Ondrel untied the rope at the red mark, to see what was further down.',
			'They came up after three days, with something burning on a stalk over their brow, and asked for soup. They have answered every question about it since, truthfully. That is why people have stopped asking.',
			'The light is real. It is the only thing in all of Brinehold that has never gone out. Things come to it. Ondrel is careful which way they turn it.'
		]
	},
	drumcaller: {
		role: 'Makes a team faster',
		hard: 'Medium',
		bars: [2, 2, 3],
		beside: ['skyquiver', 'aldrec'],
		trouble: ['hawkflint', 'duskregent'],
		said: 'Listen. That was Tam. He was always ahead of the beat.',
		story: [
			'Ebbe had four sons, and taught them all to drum. The eldest kept time. The second was too loud. The third was better than his father. Tam was nine.',
			'He painted their names on the skin himself, one after another, over eleven years. When he plays, he leaves a little room in the beat for each of them.',
			'Soldiers who march behind him say that it is easier to run. They say it sounds like more than one drum.'
		]
	},
	liarmouth: {
		role: 'Deceiver',
		hard: 'Hard',
		bars: [2, 2, 4],
		beside: ['slagbarrel', 'duskregent'],
		trouble: ['skyquiver', 'stormshepherd'],
		said: 'I am on your side. So am I.',
		story: [
			'Whist has one mouth for you, and one for what it means. They do not always agree. Once they argued for a whole night outside a fort, and the garrison opened the gate to ask them to stop.',
			'It learned to speak from people calling out to one another in the dark. That is why it sounds so much like somebody you know.',
			'There is an eye at the tip of every finger, and all of them are looking at you. It says that this is how it shows an interest. The other mouth says nothing.'
		]
	}
}
