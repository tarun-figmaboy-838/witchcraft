/**
 * The eight customer orders, in fixed play order, plus the tutorial practice order.
 *
 * To add or change an order: edit this list only. Rules, hints, the ghost hand and the jug all
 * derive from these numbers. Keep every fraction in an order on the order's single denominator,
 * keep startUnits and all cards within two cups (2 × denominator), and make sure the target is
 * reachable (the unit tests check this for every order).
 */
import type { OrderDefinition, PortionCard } from '../game/types';

/** Builds card ids like `o1-c3` from numerators, in the order given. */
function cards(orderNumber: number, numerators: readonly number[]): PortionCard[] {
  return numerators.map((units, index) => ({ id: `o${orderNumber}-c${index + 1}`, units }));
}

export const ORDERS: readonly OrderDefinition[] = [
  {
    id: 'order-1-nibbles',
    customerId: 'nibbles',
    potionName: 'Bat-Flap Potion',
    denominator: 8,
    startUnits: 0,
    targetUnits: 5,
    cards: cards(1, [1, 2, 3, 4]),
    requestKind: 'fresh',
    liquidColor: '#A88BF2',
    cardColors: ['#A88BF2', '#6FE3C2', '#FF7EB6', '#7FD6FF'],
  },
  {
    id: 'order-2-bolt',
    customerId: 'bolt',
    potionName: 'Un-Buzz Potion',
    denominator: 10,
    startUnits: 7,
    targetUnits: 3,
    cards: cards(2, [1, 2, 4, 5]),
    requestKind: 'tooMuch',
    liquidColor: '#F2C14E',
    cardColors: ['#7FD6FF', '#B9EE5C', '#FF8A5C', '#C9B6FF'],
  },
  {
    id: 'order-3-tutu',
    customerId: 'tutu',
    potionName: 'Snug-Wrap Potion',
    denominator: 9,
    startUnits: 0,
    targetUnits: 7,
    cards: cards(3, [1, 2, 4, 5]),
    requestKind: 'fresh',
    liquidColor: '#4FD1C5',
    cardColors: ['#4FD1C5', '#F7B267', '#FF7EB6', '#A88BF2'],
  },
  {
    id: 'order-4-howlie',
    customerId: 'howlie',
    potionName: 'Moon-Howl Potion',
    denominator: 12,
    startUnits: 0,
    targetUnits: 7,
    cards: cards(4, [2, 5, 9]),
    requestKind: 'fresh',
    liquidColor: '#8FC8F7',
    cardColors: ['#8FC8F7', '#C9B6FF', '#FFE27A'],
  },
  {
    id: 'order-5-bonnie',
    customerId: 'bonnie',
    potionName: 'Giggle Potion',
    denominator: 5,
    startUnits: 0,
    targetUnits: 1,
    cards: cards(5, [2, 3, 4]),
    requestKind: 'fresh',
    liquidColor: '#F59AC9',
    cardColors: ['#F59AC9', '#FFE27A', '#6FE3C2'],
  },
  {
    id: 'order-6-zuzu',
    customerId: 'zuzu',
    potionName: 'Zoomies Potion',
    denominator: 3,
    startUnits: 0,
    targetUnits: 4,
    cards: cards(6, [1, 2, 3]),
    requestKind: 'fresh',
    liquidColor: '#B9EE5C',
    cardColors: ['#B9EE5C', '#FF8FB1', '#7FD6FF'],
  },
  {
    id: 'order-7-snaggle',
    customerId: 'snaggle',
    potionName: 'Fix-It Potion',
    denominator: 6,
    // Fennick's own jug already holds 1/6. That liquid is not a card: the 1/6 card below is
    // a separate, still-available portion.
    startUnits: 1,
    targetUnits: 4,
    cards: cards(7, [1, 3, 5]),
    requestKind: 'tooLittle',
    liquidColor: '#FF8A5C',
    cardColors: ['#FFD166', '#7EE0D0', '#C9B6FF'],
  },
  {
    id: 'order-8-hissa',
    customerId: 'hissa',
    potionName: 'Calm-Hiss Potion',
    denominator: 7,
    startUnits: 1,
    targetUnits: 3,
    cards: cards(8, [2, 4, 5]),
    requestKind: 'tooLittle',
    liquidColor: '#D987E8',
    cardColors: ['#7EE0D0', '#FFE27A', '#FF8FB1'],
  },
];

export const ORDER_COUNT = ORDERS.length;

/** Coins left by each satisfied customer (claimed once, as one group). */
export const COINS_PER_ORDER = 3;

/**
 * Tutorial practice: its own jug and cards, never part of the eight orders or the save file.
 * Guided path: Add 3/4, Remove 2/4 (with an Undo demonstration), then Serve.
 */
export const PRACTICE_ORDER: OrderDefinition = {
  id: 'practice',
  customerId: 'nibbles', // unused for practice; required by the type
  potionName: 'Practice Potion',
  denominator: 4,
  startUnits: 0,
  targetUnits: 1,
  cards: [
    { id: 'p-c1', units: 3 },
    { id: 'p-c2', units: 2 },
  ],
  requestKind: 'fresh',
  liquidColor: '#A997D8',
  cardColors: ['#7FE0B8', '#FF8FB1'],
};

export function getOrder(index: number): OrderDefinition {
  const order = ORDERS[index];
  if (!order) throw new Error(`No order at index ${index}`);
  return order;
}
