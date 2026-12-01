/**
 * Core gameplay types.
 *
 * Fraction model (the central invariant): every quantity in an order is an integer number of
 * "units", where one unit is 1/denominator of a cup. An order has exactly one denominator, so
 * all arithmetic is integer addition/subtraction and never needs floating point. Floats are only
 * used to draw liquid levels.
 */

export type CustomerId =
  | 'nibbles'
  | 'bolt'
  | 'tutu'
  | 'howlie'
  | 'bonnie'
  | 'zuzu'
  | 'snaggle'
  | 'hissa';

export type CharacterId = CustomerId | 'willa';

export type Operation = 'add' | 'remove';

/** The Add/Remove switch. `null` = nothing chosen yet (every attempt starts here). */
export type Mode = Operation | null;

/** One measured portion the player can pour in or take out. Usable once per attempt. */
export interface PortionCard {
  /** Stable id, unique within the game, e.g. `o1-c4`. */
  readonly id: string;
  /** Numerator in the order's denominator (a 3/8 card has units = 3). */
  readonly units: number;
}

export type RequestKind = 'fresh' | 'tooMuch' | 'tooLittle';

export interface OrderDefinition {
  /** Stable id, e.g. `order-1-nibbles`. */
  readonly id: string;
  readonly customerId: CustomerId;
  readonly potionName: string;
  /** Shared denominator for every fraction in this order. */
  readonly denominator: number;
  /** Liquid already in the jug when the attempt starts (customer's own jug). Never uses a card. */
  readonly startUnits: number;
  readonly targetUnits: number;
  readonly cards: readonly PortionCard[];
  readonly requestKind: RequestKind;
  /** Main potion colour: the customer's own-jug liquid, the fallback and the HUD tint. */
  readonly liquidColor: string;
  /** One magic ingredient colour per card (same order as `cards`). Each pour layers its colour in
   *  the jug; a correct serve swirls them into one finished potion (presentation only). */
  readonly cardColors: readonly string[];
}

/** A committed pour (add) or scoop-out (remove) using one card. */
export interface PortionAction {
  readonly cardId: string;
  readonly op: Operation;
}

/** Why a portion was not applied. Rejections never consume a card or change history. */
export type RejectReason = 'noMode' | 'unknownCard' | 'cardUsed' | 'belowZero' | 'overCapacity';

export type Comparison = 'exact' | 'tooMuch' | 'tooLittle';

export interface ServeResult {
  readonly correct: boolean;
  readonly resultUnits: number;
  readonly targetUnits: number;
  readonly comparison: Comparison;
}
