export type DeckCard = { id: string };

export function createTurnDeck<T extends DeckCard>(
  currentCard: T | null,
  queuedCards: T[],
): T[] {
  return [...(currentCard ? [currentCard] : []), ...queuedCards];
}

export function getDeckCard<T extends DeckCard>(
  deck: T[],
  index: number,
): T | undefined {
  return deck[index];
}

export function getNextDeckCard<T extends DeckCard>(
  deck: T[],
  currentIndex: number,
): T | undefined {
  return getDeckCard(deck, currentIndex + 1);
}

export function advanceDeckIndex(
  deck: DeckCard[],
  currentIndex: number,
  displayedCardId: string,
): number | null {
  if (getDeckCard(deck, currentIndex)?.id !== displayedCardId) return null;
  return getNextDeckCard(deck, currentIndex) ? currentIndex + 1 : null;
}
