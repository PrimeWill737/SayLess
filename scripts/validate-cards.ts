import { tabooCards, validateTabooCards } from "../src/features/taboo/cards.ts";

const errors = validateTabooCards(tabooCards);
if (errors.length) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
} else {
  const published = tabooCards.filter(
    (card) => card.status === "published",
  ).length;
  console.log(
    `Validated ${tabooCards.length} unique TABOO draft cards across ${new Set(tabooCards.map((card) => card.category)).size} categories; ${published} are published. Human editorial review is still required.`,
  );
}
