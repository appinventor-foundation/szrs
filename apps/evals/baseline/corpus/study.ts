// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

/**
 * The fresh programs of the human study (planning_documents/human_study_v1.md,
 * section 4.1), written by hand for it in 2026-12 and never zoomed before it.
 * Twenty programs: 6 S, 7 M, 5 L and 2 XL, built only from block types the
 * baseline corpus already uses, with names a person would choose. Together with
 * the 20 baseline programs they are the study's 40. Like the baseline corpus,
 * they are frozen once zooms have been generated from them: a change is a new
 * program with a new id.
 */
import {
	and,
	append,
	arith,
	bool,
	callProcedure,
	change,
	chain,
	cmp,
	defineProcedure,
	forEach,
	forRange,
	get,
	ifs,
	itemAt,
	join,
	list,
	listLength,
	mk,
	mod,
	num,
	or,
	print,
	randomInt,
	repeat,
	roundDown,
	set,
	str,
	textLength,
	varId,
	variables,
	whileDo,
	workspace,
	type Raw
} from './blocks.js';
import type { ProgramSource } from './programs.js';

/** A counting loop whose bounds are blocks, not just numbers. */
const forTo = (name: string, from: Raw, to: Raw, body: Raw[]): Raw =>
	mk('controls_for', { VAR: { id: varId(name) } }, { FROM: from, TO: to, BY: num(1), DO: body });

/** Replaces the item at a 1-based position of a list held in a variable. */
const setItem = (name: string, position: Raw, value: Raw): Raw =>
	mk(
		'lists_setIndex',
		{ MODE: 'SET', WHERE: 'FROM_START' },
		{ LIST: get(name), AT: position, TO: value },
		{ isAtField: true }
	);

const texts = (...values: string[]): Raw => list(...values.map(str));
const nums = (...values: number[]): Raw => list(...values.map(num));

// ---- S ----

const evenOdd = workspace(
	[
		forRange('i', 1, 10, 1, [
			ifs(
				[[cmp('EQ', mod(get('i'), num(2)), num(0)), [print(join(get('i'), str(' is even')))]]],
				[print(join(get('i'), str(' is odd')))]
			)
		])
	],
	variables('i')
);

const passwordCheck = workspace(
	[
		chain([
			set('password', str('sunflower42')),
			set('size', textLength(get('password'))),
			ifs(
				[
					[cmp('LT', get('size'), num(8)), [print(str('Too short'))]],
					[cmp('GT', get('size'), num(20)), [print(str('Too long'))]]
				],
				[print(str('Password accepted'))]
			)
		])
	],
	variables('password', 'size')
);

const timesTable = workspace(
	[
		chain([
			set('table', num(7)),
			forRange('n', 1, 10, 1, [
				print(
					join(
						get('table'),
						str(' x '),
						get('n'),
						str(' = '),
						arith('MULTIPLY', get('table'), get('n'))
					)
				)
			])
		])
	],
	variables('table', 'n')
);

const averageOfThree = workspace(
	[
		defineProcedure(
			'average',
			['a', 'b', 'c'],
			[],
			arith('DIVIDE', arith('ADD', arith('ADD', get('a'), get('b')), get('c')), num(3))
		),
		print(
			join(
				str('Average: '),
				callProcedure('average', ['a', 'b', 'c'], [num(12), num(15), num(9)], true)
			)
		)
	],
	variables('a', 'b', 'c')
);

const stopwatch = workspace(
	[
		chain([
			set('seconds', num(135)),
			set('minutes', roundDown(arith('DIVIDE', get('seconds'), num(60)))),
			set('rest', mod(get('seconds'), num(60))),
			print(join(get('minutes'), str(' min '), get('rest'), str(' s')))
		])
	],
	variables('seconds', 'minutes', 'rest')
);

const shoppingList = workspace(
	[
		chain([
			set('items', texts('eggs', 'bread', 'apples')),
			append('items', str('milk')),
			print(join(str('Items: '), listLength(get('items')))),
			forEach('item', get('items'), [print(get('item'))])
		])
	],
	variables('items', 'item')
);

// ---- M ----

const parkingFee = workspace(
	[
		defineProcedure(
			'fee',
			['hours'],
			[
				ifs(
					[
						[cmp('LTE', get('hours'), num(1)), [set('cost', num(0))]],
						[
							cmp('LTE', get('hours'), num(3)),
							[set('cost', arith('MULTIPLY', get('hours'), num(2)))]
						]
					],
					[
						set(
							'cost',
							arith('ADD', num(6), arith('MULTIPLY', arith('MINUS', get('hours'), num(3)), num(4)))
						)
					]
				),
				ifs([[cmp('GT', get('cost'), num(20)), [set('cost', num(20))]]])
			],
			get('cost')
		),
		chain([
			set('stays', nums(1, 2.5, 5, 9)),
			forEach('stay', get('stays'), [
				print(
					join(
						str('Parking for '),
						get('stay'),
						str(' hours costs '),
						callProcedure('fee', ['hours'], [get('stay')], true)
					)
				)
			])
		])
	],
	variables('hours', 'cost', 'stays', 'stay')
);

const stepTracker = workspace(
	[
		chain([
			set('steps', nums(8200, 10400, 6100, 12050, 9900, 4300, 11000)),
			set('goal', num(10000)),
			set('total', num(0)),
			set('best', num(0)),
			set('goalDays', num(0)),
			forEach('day', get('steps'), [
				change('total', get('day')),
				ifs([[cmp('GT', get('day'), get('best')), [set('best', get('day'))]]]),
				ifs([[cmp('GTE', get('day'), get('goal')), [change('goalDays', num(1))]]])
			]),
			print(join(str('Weekly total: '), get('total'))),
			print(join(str('Best day: '), get('best'))),
			print(join(str('Days at goal: '), get('goalDays'), str(' of '), listLength(get('steps'))))
		])
	],
	variables('steps', 'goal', 'total', 'best', 'goalDays', 'day')
);

const trafficLight = workspace(
	[
		chain([
			set('light', str('green')),
			set('cycles', num(0)),
			repeat(6, [
				print(join(str('Light is '), get('light'))),
				ifs(
					[
						[cmp('EQ', get('light'), str('green')), [set('light', str('yellow'))]],
						[cmp('EQ', get('light'), str('yellow')), [set('light', str('red'))]]
					],
					[set('light', str('green')), change('cycles', num(1))]
				)
			]),
			print(join(str('Full cycles: '), get('cycles')))
		])
	],
	variables('light', 'cycles')
);

const primeFinder = workspace(
	[
		defineProcedure(
			'isPrime',
			['n'],
			[
				set('prime', bool(true)),
				ifs([[cmp('LT', get('n'), num(2)), [set('prime', bool(false))]]]),
				forTo('d', num(2), arith('MINUS', get('n'), num(1)), [
					ifs([[cmp('EQ', mod(get('n'), get('d')), num(0)), [set('prime', bool(false))]]])
				])
			],
			get('prime')
		),
		chain([
			set('found', num(0)),
			forRange('k', 1, 30, 1, [
				ifs([
					[
						callProcedure('isPrime', ['n'], [get('k')], true),
						[print(get('k')), change('found', num(1))]
					]
				])
			]),
			print(join(get('found'), str(' primes up to 30')))
		])
	],
	variables('n', 'prime', 'd', 'found', 'k')
);

const savingsGoal = workspace(
	[
		chain([
			set('savings', num(0)),
			set('goal', num(500)),
			set('weekly', num(35)),
			set('weeks', num(0)),
			whileDo(cmp('LT', get('savings'), get('goal')), [
				change('weeks', num(1)),
				change('savings', get('weekly')),
				ifs([
					[
						cmp('EQ', mod(get('weeks'), num(4)), num(0)),
						[set('savings', arith('MULTIPLY', get('savings'), num(1.01)))]
					]
				])
			]),
			print(join(str('Goal reached after '), get('weeks'), str(' weeks'))),
			print(join(str('Saved: '), roundDown(get('savings'))))
		])
	],
	variables('savings', 'goal', 'weekly', 'weeks')
);

const rockPaperScissors = workspace(
	[
		defineProcedure(
			'nameOf',
			['choice'],
			[
				ifs(
					[
						[cmp('EQ', get('choice'), num(1)), [set('name', str('rock'))]],
						[cmp('EQ', get('choice'), num(2)), [set('name', str('paper'))]]
					],
					[set('name', str('scissors'))]
				)
			],
			get('name')
		),
		chain([
			set('player', num(1)),
			set('computer', randomInt(1, 3)),
			print(join(str('You chose '), callProcedure('nameOf', ['choice'], [get('player')], true))),
			print(
				join(str('Computer chose '), callProcedure('nameOf', ['choice'], [get('computer')], true))
			),
			ifs(
				[
					[cmp('EQ', get('player'), get('computer')), [print(str('A draw'))]],
					[
						cmp(
							'EQ',
							mod(arith('ADD', arith('MINUS', get('player'), get('computer')), num(3)), num(3)),
							num(1)
						),
						[print(str('You win'))]
					]
				],
				[print(str('Computer wins'))]
			)
		])
	],
	variables('choice', 'name', 'player', 'computer')
);

const readingLog = workspace(
	[
		defineProcedure(
			'logBook',
			['title', 'pages'],
			[
				append('titles', get('title')),
				change('totalPages', get('pages')),
				ifs([
					[
						cmp('GT', get('pages'), get('longest')),
						[set('longest', get('pages')), set('longestTitle', get('title'))]
					]
				])
			]
		),
		chain([
			set('titles', list()),
			set('totalPages', num(0)),
			set('longest', num(0)),
			set('longestTitle', str('')),
			callProcedure('logBook', ['title', 'pages'], [str('Holes'), num(233)]),
			callProcedure('logBook', ['title', 'pages'], [str('Wonder'), num(310)]),
			callProcedure('logBook', ['title', 'pages'], [str('Coraline'), num(162)]),
			print(join(str('Books read: '), listLength(get('titles')))),
			print(join(str('Pages: '), get('totalPages'))),
			print(join(str('Longest: '), get('longestTitle'), str(' ('), get('longest'), str(' pages)')))
		])
	],
	variables('title', 'pages', 'titles', 'totalPages', 'longest', 'longestTitle')
);

// ---- L ----

const libraryLoans = workspace(
	[
		defineProcedure(
			'findBook',
			['title'],
			[
				set('found', num(0)),
				forTo('i', num(1), listLength(get('titles')), [
					ifs([
						[cmp('EQ', itemAt(get('titles'), get('i')), get('title')), [set('found', get('i'))]]
					])
				])
			],
			get('found')
		),
		defineProcedure(
			'borrow',
			['title'],
			[
				set('position', callProcedure('findBook', ['title'], [get('title')], true)),
				ifs(
					[
						[
							cmp('EQ', get('position'), num(0)),
							[print(join(str('Not in the library: '), get('title')))]
						],
						[
							cmp('EQ', itemAt(get('copies'), get('position')), num(0)),
							[print(join(str('All copies are out: '), get('title')))]
						]
					],
					[
						setItem(
							'copies',
							get('position'),
							arith('MINUS', itemAt(get('copies'), get('position')), num(1))
						),
						change('loans', num(1)),
						print(join(str('Borrowed: '), get('title')))
					]
				)
			]
		),
		defineProcedure(
			'giveBack',
			['title'],
			[
				set('position', callProcedure('findBook', ['title'], [get('title')], true)),
				ifs(
					[
						[
							cmp('GT', get('position'), num(0)),
							[
								setItem(
									'copies',
									get('position'),
									arith('ADD', itemAt(get('copies'), get('position')), num(1))
								),
								change('loans', num(-1)),
								print(join(str('Returned: '), get('title')))
							]
						]
					],
					[print(join(str('That book is not ours: '), get('title')))]
				)
			]
		),
		defineProcedure(
			'report',
			[],
			[
				forTo('i', num(1), listLength(get('titles')), [
					print(
						join(
							itemAt(get('titles'), get('i')),
							str(': '),
							itemAt(get('copies'), get('i')),
							str(' on the shelf')
						)
					)
				]),
				print(join(str('Books on loan: '), get('loans')))
			]
		),
		chain([
			set('titles', texts('Matilda', 'Hatchet', 'Holes', 'Wonder')),
			set('copies', nums(2, 1, 3, 1)),
			set('loans', num(0)),
			callProcedure('borrow', ['title'], [str('Matilda')]),
			callProcedure('borrow', ['title'], [str('Hatchet')]),
			callProcedure('borrow', ['title'], [str('Hatchet')]),
			callProcedure('borrow', ['title'], [str('Dune')]),
			callProcedure('giveBack', ['title'], [str('Matilda')]),
			callProcedure('report', [], [])
		])
	],
	variables('title', 'found', 'i', 'titles', 'position', 'copies', 'loans')
);

const classAttendance = workspace(
	[
		defineProcedure(
			'markPresent',
			['position'],
			[
				ifs(
					[
						[
							and(
								cmp('GTE', get('position'), num(1)),
								cmp('LTE', get('position'), listLength(get('students')))
							),
							[
								setItem(
									'present',
									get('position'),
									arith('ADD', itemAt(get('present'), get('position')), num(1))
								)
							]
						]
					],
					[print(join(str('No student number '), get('position')))]
				)
			]
		),
		defineProcedure(
			'rateOf',
			['position'],
			[],
			roundDown(
				arith(
					'MULTIPLY',
					arith('DIVIDE', itemAt(get('present'), get('position')), get('days')),
					num(100)
				)
			)
		),
		defineProcedure(
			'report',
			[],
			[
				set('warned', num(0)),
				forTo('i', num(1), listLength(get('students')), [
					set('rate', callProcedure('rateOf', ['position'], [get('i')], true)),
					ifs(
						[
							[
								cmp('LT', get('rate'), num(75)),
								[
									print(
										join(
											itemAt(get('students'), get('i')),
											str(': '),
											get('rate'),
											str('% (needs a note home)')
										)
									),
									change('warned', num(1))
								]
							]
						],
						[print(join(itemAt(get('students'), get('i')), str(': '), get('rate'), str('%')))]
					)
				]),
				print(join(str('Students below 75%: '), get('warned')))
			]
		),
		chain([
			set('students', texts('Amara', 'Jonah', 'Priya', 'Tomas')),
			set('present', nums(0, 0, 0, 0)),
			set('days', num(0)),
			repeat(5, [
				change('days', num(1)),
				callProcedure('markPresent', ['position'], [num(1)]),
				callProcedure('markPresent', ['position'], [num(2)]),
				callProcedure('markPresent', ['position'], [randomInt(3, 4)])
			]),
			callProcedure('markPresent', ['position'], [num(9)]),
			callProcedure('report', [], [])
		])
	],
	variables('position', 'students', 'present', 'days', 'warned', 'i', 'rate')
);

const gameScoreboard = workspace(
	[
		defineProcedure(
			'addPoints',
			['player', 'points'],
			[
				ifs(
					[[cmp('EQ', get('player'), get('lastScorer')), [change('streak', num(1))]]],
					[set('streak', num(1)), set('lastScorer', get('player'))]
				),
				ifs([
					[
						cmp('GTE', get('streak'), num(3)),
						[
							set('points', arith('MULTIPLY', get('points'), num(2))),
							print(join(str('Streak bonus for '), itemAt(get('names'), get('player'))))
						]
					]
				]),
				setItem(
					'scores',
					get('player'),
					arith('ADD', itemAt(get('scores'), get('player')), get('points'))
				),
				print(join(itemAt(get('names'), get('player')), str(' scores '), get('points')))
			]
		),
		defineProcedure(
			'checkWinner',
			[],
			[
				set('winner', num(0)),
				forTo('i', num(1), listLength(get('names')), [
					ifs([
						[cmp('GTE', itemAt(get('scores'), get('i')), get('target')), [set('winner', get('i'))]]
					])
				])
			],
			get('winner')
		),
		defineProcedure(
			'resetGame',
			[],
			[set('scores', nums(0, 0)), set('streak', num(0)), set('lastScorer', num(0))]
		),
		chain([
			set('names', texts('Ana', 'Ben')),
			set('target', num(15)),
			callProcedure('resetGame', [], []),
			set('round', num(0)),
			whileDo(
				and(
					cmp('EQ', callProcedure('checkWinner', [], [], true), num(0)),
					cmp('LT', get('round'), num(20))
				),
				[
					change('round', num(1)),
					callProcedure('addPoints', ['player', 'points'], [randomInt(1, 2), randomInt(1, 4)])
				]
			),
			ifs(
				[
					[
						cmp('GT', callProcedure('checkWinner', [], [], true), num(0)),
						[
							print(
								join(
									itemAt(get('names'), callProcedure('checkWinner', [], [], true)),
									str(' wins after '),
									get('round'),
									str(' rounds')
								)
							)
						]
					]
				],
				[print(str('No winner after 20 rounds'))]
			)
		])
	],
	variables(
		'player',
		'points',
		'lastScorer',
		'streak',
		'names',
		'scores',
		'winner',
		'i',
		'target',
		'round'
	)
);

const thermostat = workspace(
	[
		defineProcedure(
			'targetFor',
			['hour'],
			[
				ifs(
					[
						[
							or(cmp('LT', get('hour'), num(7)), cmp('GTE', get('hour'), num(22))),
							[set('target', num(17))]
						],
						[cmp('LT', get('hour'), num(9)), [set('target', num(21))]],
						[cmp('LT', get('hour'), num(17)), [set('target', num(19))]]
					],
					[set('target', num(21))]
				)
			],
			get('target')
		),
		defineProcedure(
			'decide',
			['temp', 'hour'],
			[
				set('target', callProcedure('targetFor', ['hour'], [get('hour')], true)),
				ifs([
					[
						cmp('LT', get('temp'), arith('MINUS', get('target'), num(1))),
						[change('heatingHours', num(2)), print(join(get('hour'), str(':00 heating on')))]
					],
					[
						cmp('GT', get('temp'), arith('ADD', get('target'), num(2))),
						[change('coolingHours', num(2)), print(join(get('hour'), str(':00 cooling on')))]
					]
				])
			]
		),
		defineProcedure(
			'averageReading',
			[],
			[set('total', num(0)), forEach('temp', get('readings'), [change('total', get('temp'))])],
			arith('DIVIDE', get('total'), listLength(get('readings')))
		),
		chain([
			set('readings', nums(15, 15, 16, 18, 20, 21, 23, 24, 23, 21, 19, 16)),
			set('heatingHours', num(0)),
			set('coolingHours', num(0)),
			forTo('i', num(1), listLength(get('readings')), [
				callProcedure(
					'decide',
					['temp', 'hour'],
					[
						itemAt(get('readings'), get('i')),
						arith('MULTIPLY', arith('MINUS', get('i'), num(1)), num(2))
					]
				)
			]),
			print(join(str('Heating on for '), get('heatingHours'), str(' hours'))),
			print(join(str('Cooling on for '), get('coolingHours'), str(' hours'))),
			print(
				join(str('Average temperature: '), roundDown(callProcedure('averageReading', [], [], true)))
			)
		])
	],
	variables('hour', 'target', 'temp', 'heatingHours', 'coolingHours', 'total', 'readings', 'i')
);

const coinLoop = (coin: string, value: number): Raw[] => [
	set(coin, num(0)),
	whileDo(cmp('GTE', get('owed'), num(value)), [change(coin, num(1)), change('owed', num(-value))])
];
const vendingMachine = workspace(
	[
		defineProcedure(
			'insertCoin',
			['coin'],
			[
				set('ok', bool(false)),
				forEach('c', get('accepted'), [
					ifs([[cmp('EQ', get('c'), get('coin')), [set('ok', bool(true))]]])
				]),
				ifs(
					[
						[
							get('ok'),
							[change('credit', get('coin')), print(join(str('Credit: '), get('credit')))]
						]
					],
					[print(join(str('Coin rejected: '), get('coin')))]
				)
			]
		),
		defineProcedure(
			'giveChange',
			[],
			[
				set('owed', get('credit')),
				...coinLoop('quarters', 25),
				...coinLoop('dimes', 10),
				...coinLoop('nickels', 5),
				print(
					join(
						str('Change: '),
						get('quarters'),
						str(' quarters, '),
						get('dimes'),
						str(' dimes, '),
						get('nickels'),
						str(' nickels')
					)
				),
				set('credit', num(0))
			]
		),
		defineProcedure(
			'select',
			['position'],
			[
				ifs(
					[
						[
							cmp('EQ', itemAt(get('stock'), get('position')), num(0)),
							[print(join(str('Sold out: '), itemAt(get('names'), get('position'))))]
						],
						[
							cmp('LT', get('credit'), itemAt(get('prices'), get('position'))),
							[
								print(
									join(
										str('Insert '),
										arith('MINUS', itemAt(get('prices'), get('position')), get('credit')),
										str(' more')
									)
								)
							]
						]
					],
					[
						setItem(
							'stock',
							get('position'),
							arith('MINUS', itemAt(get('stock'), get('position')), num(1))
						),
						change('credit', arith('MINUS', num(0), itemAt(get('prices'), get('position')))),
						change('sales', itemAt(get('prices'), get('position'))),
						print(join(str('Enjoy your '), itemAt(get('names'), get('position')))),
						callProcedure('giveChange', [], [])
					]
				)
			]
		),
		chain([
			set('names', texts('crackers', 'juice', 'gum')),
			set('prices', nums(65, 100, 45)),
			set('stock', nums(5, 0, 2)),
			set('accepted', nums(5, 10, 25)),
			set('credit', num(0)),
			set('sales', num(0)),
			callProcedure('insertCoin', ['coin'], [num(25)]),
			callProcedure('insertCoin', ['coin'], [num(25)]),
			callProcedure('insertCoin', ['coin'], [num(3)]),
			callProcedure('select', ['position'], [num(1)]),
			callProcedure('insertCoin', ['coin'], [num(10)]),
			callProcedure('insertCoin', ['coin'], [num(25)]),
			callProcedure('select', ['position'], [num(1)]),
			callProcedure('select', ['position'], [num(2)]),
			print(join(str('Sales today: '), get('sales')))
		])
	],
	variables(
		'coin',
		'ok',
		'c',
		'accepted',
		'credit',
		'owed',
		'quarters',
		'dimes',
		'nickels',
		'position',
		'stock',
		'names',
		'prices',
		'sales'
	)
);

// ---- XL ----

const restaurantOrders = workspace(
	[
		defineProcedure(
			'findItem',
			['item'],
			[
				set('position', num(0)),
				forTo('i', num(1), listLength(get('menu')), [
					ifs([
						[cmp('EQ', itemAt(get('menu'), get('i')), get('item')), [set('position', get('i'))]]
					])
				])
			],
			get('position')
		),
		defineProcedure(
			'addToOrder',
			['item', 'qty'],
			[
				set('position', callProcedure('findItem', ['item'], [get('item')], true)),
				ifs(
					[
						[
							cmp('EQ', get('position'), num(0)),
							[print(join(str('Not on the menu: '), get('item')))]
						],
						[
							or(cmp('LT', get('qty'), num(1)), cmp('GT', get('qty'), num(10))),
							[print(join(str('Quantity must be 1 to 10, not '), get('qty')))]
						]
					],
					[
						append('orderItems', get('position')),
						append('orderQty', get('qty')),
						print(join(str('Added '), get('qty'), str(' x '), get('item')))
					]
				)
			]
		),
		defineProcedure(
			'orderSubtotal',
			[],
			[
				set('subtotal', num(0)),
				forTo('i', num(1), listLength(get('orderItems')), [
					change(
						'subtotal',
						arith(
							'MULTIPLY',
							itemAt(get('prices'), itemAt(get('orderItems'), get('i'))),
							itemAt(get('orderQty'), get('i'))
						)
					)
				])
			],
			get('subtotal')
		),
		defineProcedure(
			'discountFor',
			['amount', 'coupon'],
			[
				set('discount', num(0)),
				ifs([
					[
						and(cmp('EQ', get('coupon'), str('LUNCH')), cmp('GTE', get('amount'), num(15))),
						[set('discount', arith('MULTIPLY', get('amount'), num(0.1)))]
					],
					[
						and(cmp('EQ', get('coupon'), str('FIVEOFF')), cmp('GTE', get('amount'), num(25))),
						[set('discount', num(5))]
					]
				]),
				ifs([[cmp('GT', get('discount'), num(10)), [set('discount', num(10))]]])
			],
			get('discount')
		),
		defineProcedure(
			'printTicket',
			[],
			[
				print(str('--- Kitchen ticket ---')),
				forTo('i', num(1), listLength(get('orderItems')), [
					print(
						join(
							itemAt(get('orderQty'), get('i')),
							str(' x '),
							itemAt(get('menu'), itemAt(get('orderItems'), get('i')))
						)
					)
				]),
				print(str('----------------------'))
			]
		),
		defineProcedure(
			'closeOrder',
			['coupon'],
			[
				set('subtotal', callProcedure('orderSubtotal', [], [], true)),
				set(
					'discount',
					callProcedure('discountFor', ['amount', 'coupon'], [get('subtotal'), get('coupon')], true)
				),
				set(
					'tip',
					roundDown(arith('MULTIPLY', arith('MINUS', get('subtotal'), get('discount')), num(0.15)))
				),
				set('total', arith('ADD', arith('MINUS', get('subtotal'), get('discount')), get('tip'))),
				change('revenue', get('total')),
				change('orders', num(1)),
				forTo('i', num(1), listLength(get('orderItems')), [
					setItem(
						'sold',
						itemAt(get('orderItems'), get('i')),
						arith(
							'ADD',
							itemAt(get('sold'), itemAt(get('orderItems'), get('i'))),
							itemAt(get('orderQty'), get('i'))
						)
					)
				]),
				callProcedure('printTicket', [], []),
				print(join(str('Subtotal: '), get('subtotal'))),
				ifs([
					[cmp('GT', get('discount'), num(0)), [print(join(str('Discount: '), get('discount')))]]
				]),
				print(join(str('Tip: '), get('tip'))),
				print(join(str('Total: '), get('total'))),
				set('orderItems', list()),
				set('orderQty', list())
			]
		),
		defineProcedure(
			'dailyReport',
			[],
			[
				set('best', num(0)),
				set('bestCount', num(0)),
				forTo('j', num(1), listLength(get('menu')), [
					ifs([
						[
							cmp('GT', itemAt(get('sold'), get('j')), get('bestCount')),
							[set('bestCount', itemAt(get('sold'), get('j'))), set('best', get('j'))]
						]
					])
				]),
				print(join(str('Orders today: '), get('orders'))),
				print(join(str('Revenue: '), get('revenue'))),
				ifs(
					[
						[
							cmp('GT', get('best'), num(0)),
							[
								print(
									join(
										str('Best seller: '),
										itemAt(get('menu'), get('best')),
										str(' ('),
										get('bestCount'),
										str(' sold)')
									)
								)
							]
						]
					],
					[print(str('Nothing sold today'))]
				),
				ifs([
					[
						cmp('GT', get('orders'), num(0)),
						[
							print(
								join(
									str('Average order: '),
									roundDown(arith('DIVIDE', get('revenue'), get('orders')))
								)
							)
						]
					]
				])
			]
		),
		chain([
			set('menu', texts('Burger', 'Fries', 'Salad', 'Soup', 'Lemonade')),
			set('prices', nums(8, 3, 7, 5, 2)),
			set('sold', nums(0, 0, 0, 0, 0)),
			set('orderItems', list()),
			set('orderQty', list()),
			set('revenue', num(0)),
			set('orders', num(0)),
			callProcedure('addToOrder', ['item', 'qty'], [str('Burger'), num(2)]),
			callProcedure('addToOrder', ['item', 'qty'], [str('Fries'), num(2)]),
			callProcedure('addToOrder', ['item', 'qty'], [str('Pizza'), num(1)]),
			callProcedure('closeOrder', ['coupon'], [str('LUNCH')]),
			callProcedure('addToOrder', ['item', 'qty'], [str('Salad'), num(1)]),
			callProcedure('addToOrder', ['item', 'qty'], [str('Soup'), num(12)]),
			callProcedure('addToOrder', ['item', 'qty'], [str('Soup'), num(1)]),
			callProcedure('closeOrder', ['coupon'], [str('')]),
			callProcedure('addToOrder', ['item', 'qty'], [str('Burger'), num(3)]),
			callProcedure('addToOrder', ['item', 'qty'], [str('Lemonade'), num(3)]),
			callProcedure('closeOrder', ['coupon'], [str('FIVEOFF')]),
			callProcedure('dailyReport', [], [])
		])
	],
	variables(
		'item',
		'qty',
		'position',
		'i',
		'j',
		'menu',
		'prices',
		'sold',
		'orderItems',
		'orderQty',
		'subtotal',
		'amount',
		'coupon',
		'discount',
		'tip',
		'total',
		'revenue',
		'orders',
		'best',
		'bestCount'
	)
);

const cellIndex = (r: Raw, c: Raw): Raw =>
	arith('ADD', arith('MULTIPLY', arith('MINUS', r, num(1)), get('size')), c);
const cellAt = (r: Raw, c: Raw): Raw => callProcedure('cellAt', ['r', 'c'], [r, c], true);
const gridRobot = workspace(
	[
		defineProcedure('cellAt', ['r', 'c'], [], itemAt(get('grid'), cellIndex(get('r'), get('c')))),
		defineProcedure(
			'setCell',
			['r', 'c', 'value'],
			[setItem('grid', cellIndex(get('r'), get('c')), get('value'))]
		),
		defineProcedure(
			'canMoveTo',
			['r', 'c'],
			[
				ifs(
					[
						[
							or(
								or(cmp('LT', get('r'), num(1)), cmp('GT', get('r'), get('size'))),
								or(cmp('LT', get('c'), num(1)), cmp('GT', get('c'), get('size')))
							),
							[set('free', bool(false))]
						],
						[cmp('EQ', cellAt(get('r'), get('c')), str('#')), [set('free', bool(false))]]
					],
					[set('free', bool(true))]
				)
			],
			get('free')
		),
		defineProcedure(
			'move',
			['command'],
			[
				set('known', bool(true)),
				set('nextRow', get('row')),
				set('nextCol', get('col')),
				ifs(
					[
						[
							cmp('EQ', get('command'), str('up')),
							[set('nextRow', arith('MINUS', get('row'), num(1)))]
						],
						[
							cmp('EQ', get('command'), str('down')),
							[set('nextRow', arith('ADD', get('row'), num(1)))]
						],
						[
							cmp('EQ', get('command'), str('left')),
							[set('nextCol', arith('MINUS', get('col'), num(1)))]
						],
						[
							cmp('EQ', get('command'), str('right')),
							[set('nextCol', arith('ADD', get('col'), num(1)))]
						]
					],
					[print(join(str('Unknown command: '), get('command'))), set('known', bool(false))]
				),
				ifs([
					[
						get('known'),
						[
							ifs(
								[
									[
										callProcedure('canMoveTo', ['r', 'c'], [get('nextRow'), get('nextCol')], true),
										[
											set('row', get('nextRow')),
											set('col', get('nextCol')),
											change('steps', num(1)),
											ifs([
												[
													cmp('EQ', cellAt(get('row'), get('col')), str('c')),
													[
														change('coins', num(1)),
														callProcedure(
															'setCell',
															['r', 'c', 'value'],
															[get('row'), get('col'), str('.')]
														),
														print(join(str('Coin at '), get('row'), str(','), get('col')))
													]
												]
											])
										]
									]
								],
								[
									change('bumps', num(1)),
									print(join(str('Bump at '), get('nextRow'), str(','), get('nextCol')))
								]
							)
						]
					]
				])
			]
		),
		defineProcedure(
			'drawGrid',
			[],
			[
				forTo('y', num(1), get('size'), [
					set('line', str('')),
					forTo('x', num(1), get('size'), [
						ifs(
							[
								[
									and(cmp('EQ', get('y'), get('row')), cmp('EQ', get('x'), get('col'))),
									[set('line', join(get('line'), str('R')))]
								]
							],
							[set('line', join(get('line'), cellAt(get('y'), get('x'))))]
						)
					]),
					print(get('line'))
				])
			]
		),
		defineProcedure(
			'coinsLeft',
			[],
			[
				set('left', num(0)),
				forEach('cell', get('grid'), [
					ifs([[cmp('EQ', get('cell'), str('c')), [change('left', num(1))]]])
				])
			],
			get('left')
		),
		chain([
			set('size', num(5)),
			set(
				'grid',
				// prettier-ignore
				texts(
					'.', '.', 'c', '#', '.',
					'#', '.', '#', '.', 'c',
					'.', '.', '.', '.', '#',
					'c', '#', '#', '.', '.',
					'.', '.', 'c', '.', 'c'
				)
			),
			set('row', num(1)),
			set('col', num(1)),
			set('coins', num(0)),
			set('steps', num(0)),
			set('bumps', num(0)),
			set(
				'commands',
				texts(
					'right',
					'right',
					'down',
					'down',
					'left',
					'down',
					'down',
					'right',
					'right',
					'jump',
					'right',
					'up'
				)
			),
			callProcedure('drawGrid', [], []),
			forEach('command', get('commands'), [callProcedure('move', ['command'], [get('command')])]),
			callProcedure('drawGrid', [], []),
			print(
				join(
					str('Coins: '),
					get('coins'),
					str(', steps: '),
					get('steps'),
					str(', bumps: '),
					get('bumps')
				)
			),
			ifs(
				[
					[
						cmp('EQ', callProcedure('coinsLeft', [], [], true), num(0)),
						[print(str('All coins collected!'))]
					]
				],
				[print(join(callProcedure('coinsLeft', [], [], true), str(' coins left')))]
			)
		])
	],
	variables(
		'r',
		'c',
		'value',
		'grid',
		'size',
		'free',
		'command',
		'row',
		'col',
		'nextRow',
		'nextCol',
		'steps',
		'coins',
		'bumps',
		'known',
		'y',
		'x',
		'line',
		'left',
		'cell',
		'commands'
	)
);

export const studyPrograms: ProgramSource[] = [
	{
		id: 'even-odd',
		title: 'Even or odd',
		description: 'A loop over 1 to 10 that labels each number with an if / else.',
		expectedConcepts: [1, 1],
		workspace: evenOdd
	},
	{
		id: 'password-check',
		title: 'Password length check',
		description: 'A length measured once and tested against a lower and an upper limit.',
		expectedConcepts: [1, 1],
		workspace: passwordCheck
	},
	{
		id: 'times-table',
		title: 'Times table',
		description: 'One table number used in a loop of ten printed lines.',
		expectedConcepts: [1, 1],
		workspace: timesTable
	},
	{
		id: 'average-of-three',
		title: 'Average of three',
		description: 'A procedure with three parameters returning their mean, and one call.',
		expectedConcepts: [1, 2],
		columns: [[1], [0]],
		workspace: averageOfThree
	},
	{
		id: 'stopwatch',
		title: 'Seconds to minutes',
		description: 'Seconds split into whole minutes and the remainder, then printed.',
		expectedConcepts: [1, 1],
		workspace: stopwatch
	},
	{
		id: 'shopping-list',
		title: 'Shopping list',
		description: 'A list made, one item appended, its length printed and each item printed.',
		expectedConcepts: [1, 2],
		workspace: shoppingList
	},
	{
		id: 'parking-fee',
		title: 'Parking fee',
		description:
			'A tiered fee procedure with a cap, applied to a list of stays: rules and their use apart.',
		expectedConcepts: [2, 2],
		columns: [[1], [0]],
		workspace: parkingFee
	},
	{
		id: 'step-tracker',
		title: 'Step tracker',
		description:
			'One pass over a week of step counts computing a total, the best day and the days at goal.',
		expectedConcepts: [1, 3],
		workspace: stepTracker
	},
	{
		id: 'traffic-light',
		title: 'Traffic light',
		description: 'A three-state cycle in a repeat loop, counting full cycles.',
		expectedConcepts: [1, 2],
		workspace: trafficLight
	},
	{
		id: 'prime-finder',
		title: 'Prime finder',
		description:
			'A primality test procedure with a loop bounded by its argument, used to list primes up to 30.',
		expectedConcepts: [2, 2],
		columns: [[1], [0]],
		workspace: primeFinder
	},
	{
		id: 'savings-goal',
		title: 'Savings goal',
		description: 'A while loop adding a weekly amount, with interest every fourth week.',
		expectedConcepts: [1, 2],
		workspace: savingsGoal
	},
	{
		id: 'rock-paper-scissors',
		title: 'Rock, paper, scissors',
		description:
			'A procedure naming a choice, a random computer move and a winner found by modular arithmetic.',
		expectedConcepts: [2, 3],
		columns: [[1], [0]],
		workspace: rockPaperScissors
	},
	{
		id: 'reading-log',
		title: 'Reading log',
		description:
			'A procedure logging a book (list, running total, longest so far), three calls and a summary.',
		expectedConcepts: [2, 3],
		columns: [[1], [0]],
		workspace: readingLog
	},
	{
		id: 'library-loans',
		title: 'Library loans',
		description:
			'Lookup, borrow, return and a shelf report over two parallel lists, with not-found and none-left cases.',
		expectedConcepts: [3, 5],
		columns: [[4, 3], [1, 2], [0]],
		workspace: libraryLoans
	},
	{
		id: 'class-attendance',
		title: 'Class attendance',
		description:
			'Marking attendance with a range check, a rate per student and a report flagging low attendance.',
		expectedConcepts: [3, 4],
		columns: [
			[3, 0],
			[2, 1]
		],
		workspace: classAttendance
	},
	{
		id: 'game-scoreboard',
		title: 'Game scoreboard',
		description:
			'Points with a streak bonus, a winner check, a reset and a random game loop until someone wins.',
		expectedConcepts: [3, 5],
		columns: [
			[3, 2],
			[0, 1]
		],
		workspace: gameScoreboard
	},
	{
		id: 'thermostat',
		title: 'Thermostat schedule',
		description:
			'A target temperature by time of day, a heat-or-cool decision per reading and an average.',
		expectedConcepts: [3, 4],
		columns: [
			[3, 2],
			[1, 0]
		],
		workspace: thermostat
	},
	{
		id: 'vending-machine',
		title: 'Vending machine',
		description:
			'Coin validation, a sale with sold-out and short-credit cases, and change in three coin loops.',
		expectedConcepts: [3, 5],
		columns: [
			[3, 0],
			[2, 1]
		],
		workspace: vendingMachine
	},
	{
		id: 'restaurant-orders',
		title: 'Restaurant orders',
		description:
			'Taking orders against a menu, totals with coupons and tips, kitchen tickets, sales tracking and a daily report.',
		expectedConcepts: [4, 7],
		columns: [[7, 6], [1, 0], [5], [2, 3, 4]],
		workspace: restaurantOrders
	},
	{
		id: 'grid-robot',
		title: 'Grid robot',
		description:
			'A robot on a 5 by 5 grid in a list: cell access, wall and edge checks, moves from a command list, coins and a drawn map.',
		expectedConcepts: [4, 6],
		columns: [[6, 5], [3], [2, 0, 1], [4]],
		workspace: gridRobot
	}
];

// The warm-up of the human study (protocol 5.2): one small program, the same
// for every reviewer, not scored. It is not one of the 40 items, so no reviewer
// ever sees a program twice.
const busFare = workspace(
	[
		chain([
			set('age', num(70)),
			ifs(
				[
					[cmp('LT', get('age'), num(12)), [set('fare', num(1))]],
					[cmp('GTE', get('age'), num(65)), [set('fare', num(1.5))]]
				],
				[set('fare', num(3))]
			),
			print(join(str('Your fare is '), get('fare')))
		])
	],
	variables('age', 'fare')
);

export const warmUpProgram: ProgramSource = {
	id: 'bus-fare',
	title: 'Bus fare',
	description: "A fare chosen by age: child, senior or adult. The study's practice program.",
	expectedConcepts: [1, 1],
	workspace: busFare
};
