import { sql } from "../src/lib/db/index.ts";
import { tabooCards } from "../src/features/taboo/cards.ts";

if (!sql) throw new Error("DATABASE_URL is required to seed PostgreSQL");

const slugify = (value: string) =>
  value
    .toLocaleLowerCase()
    .normalize("NFKD")
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-|-$/g, "");

await sql.begin(async (transaction) => {
  const categoryIds = new Map<string, string>();
  for (const category of new Set(tabooCards.map((card) => card.category))) {
    const slug = slugify(category);
    const [row] = await transaction<{ id: string }[]>`
      insert into public.taboo_categories (name, slug, locale, active)
      values (${category}, ${slug}, 'en', false)
      on conflict (slug) do update set name = excluded.name
      returning id
    `;
    categoryIds.set(category, row.id);
  }

  for (const card of tabooCards) {
    const categoryId = categoryIds.get(card.category);
    if (!categoryId) throw new Error(`Missing category for ${card.targetWord}`);
    await transaction`
      insert into public.taboo_cards
        (target_word, forbidden_words, category_id, difficulty, locale, status, source_note)
      values
        (${card.targetWord}, ${transaction.array([...card.forbiddenWords])}, ${categoryId}, ${card.difficulty}, ${card.locale}, 'draft', ${card.sourceNote})
      on conflict (locale, target_word) do nothing
    `;
  }
});

console.log(
  `Seeded ${tabooCards.length} original TABOO draft cards. They remain inactive pending editorial review.`,
);
await sql.end();
