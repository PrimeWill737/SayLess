export type TabooDifficulty = "easy" | "medium" | "hard" | "expert";
export type TabooCard = {
  targetWord: string;
  forbiddenWords: readonly string[];
  category: string;
  difficulty: TabooDifficulty;
  locale: string;
  status: "draft" | "reviewed" | "published" | "archived";
  sourceNote: string;
};

const groups: ReadonlyArray<{
  category: string;
  locale?: string;
  groups: readonly (readonly [string, string, string, string, string])[];
}> = [
  {
    category: "Everyday life",
    groups: [
      ["alarm clock", "snooze button", "morning", "wake up", "bedside"],
      ["pillow", "blanket", "mattress", "bedsheet", "bedroom"],
      ["sofa", "cushion", "armchair", "living room", "sit down"],
      ["vacuum cleaner", "dustpan", "broom", "sweep", "cleaning"],
      ["toothbrush", "toothpaste", "floss", "dentist", "bathroom"],
      ["wallet", "purse", "cash", "coins", "money"],
      ["umbrella", "raincoat", "downpour", "wet", "weather"],
      ["backpack", "lunchbox", "school bag", "books", "student"],
      ["laundry", "washing machine", "detergent", "clothesline", "clothes"],
      ["birthday cake", "candles", "present", "party", "celebrate"],
      ["cereal", "milk", "bowl", "spoon", "breakfast"],
      ["thermos", "hot drink", "lid", "vacuum flask", "travel"],
      ["soap", "lather", "wash", "suds", "clean"],
      ["key", "lock", "door", "keyhole", "metal"],
      ["mirror", "reflection", "glass", "vanity", "look"],
      ["shopping list", "groceries", "errands", "items", "remember"],
    ],
  },
  {
    category: "Entertainment",
    groups: [
      ["movie", "cinema", "screen", "popcorn", "film"],
      ["actor", "actress", "director", "cast", "scene"],
      ["microphone", "singer", "concert", "stage", "music"],
      ["guitar", "drums", "piano", "band", "instrument"],
      ["novel", "fiction", "author", "paperback", "narrative"],
      ["comedian", "joke", "punchline", "laugh", "stand-up"],
      ["dance", "choreography", "ballet", "rhythm", "perform"],
      ["television", "remote control", "programme", "series", "watch"],
      ["video game", "controller", "console", "level", "player"],
      ["Nollywood", "premiere", "script", "producer", "set"],
      ["radio", "station", "dial", "broadcast", "frequency"],
      ["podcast", "show", "host", "co-host", "audio player"],
      ["cartoon", "animation", "drawing", "character", "children"],
      ["fashion show", "model", "catwalk", "designer", "wardrobe"],
    ],
  },
  {
    category: "Relationships",
    groups: [
      ["best friend", "loyalty", "secret", "trust", "friendship"],
      ["neighbour", "next door", "community", "wave", "street"],
      ["grandmother", "grandfather", "grandchild", "family tree", "elder"],
      ["wedding", "bride", "groom", "vows", "marriage"],
      ["apology", "forgive", "regret", "sorry", "make up"],
      ["handshake", "greeting", "meet", "introduce", "hello"],
      ["teamwork", "cooperate", "together", "group", "collaborate"],
      ["mentor", "guidance", "advice", "experience", "role model"],
      ["date night", "romance", "candlelight", "couple", "affection"],
      ["reunion", "relative", "cousin", "gathering", "family"],
    ],
  },
  {
    category: "Food and culture",
    locale: "en-NG",
    groups: [
      ["jollof rice", "tomato stew", "party rice", "pepper", "Nigerian"],
      ["suya", "yaji", "grill", "skewer", "roasted meat"],
      ["pounded yam", "mortar", "pestle", "swallow", "soup"],
      ["egusi", "melon seed", "leaf", "draw soup", "fufu"],
      ["moi moi", "beans", "steamed", "leaf wrap", "seasoning"],
      ["chin chin", "crunchy", "snack", "flour", "fried"],
      ["plantain", "dodo", "ripe", "sliced", "fry"],
      ["puff puff", "dough", "yeast", "round", "street food"],
      ["akara", "bean cake", "morning meal", "frying", "pap"],
      ["banga soup", "palm fruit", "Delta", "starch", "spicy"],
    ],
  },
  {
    category: "Sports",
    groups: [
      ["football", "goal", "pitch", "kick", "match"],
      ["goalkeeper", "mitts", "save", "goalpost", "keeper"],
      ["referee", "whistle", "foul", "yellow card", "official"],
      ["striker", "forward", "shoot", "score", "attack"],
      ["marathon", "finish line", "runner", "distance", "race"],
      ["basketball", "hoop", "hardwood", "dribble", "dunk"],
      ["tennis", "racket", "serve", "baseline", "racquet sport"],
      ["swimming", "pool", "stroke", "lane", "swim cap"],
      ["boxing", "boxing gloves", "ring", "knockout", "punch"],
      ["Super Eagles", "football fans", "jersey", "national team", "supporter"],
    ],
  },
  {
    category: "Education and science",
    groups: [
      ["laboratory", "experiment", "safety glasses", "beaker", "scientist"],
      ["gravity", "fall", "force", "Newton", "pull"],
      ["volcano", "lava", "eruption", "magma", "ash"],
      ["planet", "orbit", "solar system", "outer space", "astronomy"],
      ["microscope", "objective lens", "slide", "magnify", "specimen"],
      ["equation", "variable", "algebra", "solve", "mathematics"],
      ["dictionary", "definition", "word", "alphabetical", "reference"],
      ["classroom", "teacher", "desk", "homework", "school"],
      ["electricity", "circuit", "current", "voltage", "power"],
      ["ecosystem", "habitat", "species", "environment", "food chain"],
    ],
  },
  {
    category: "Technology",
    groups: [
      ["smartphone", "touchscreen", "app", "call", "mobile"],
      ["keyboard", "typing", "keycaps", "letters", "computer"],
      ["password", "login", "secret code", "account", "security"],
      ["headphones", "earbuds", "listen", "sound", "audio"],
      ["camera", "viewfinder", "photo", "flash", "picture"],
      ["internet", "website", "browser", "online", "network"],
      ["battery", "charge", "power bank", "plug", "energy"],
      ["printer", "paper", "ink", "document", "print"],
      ["robot", "sensor", "automation", "machine", "artificial intelligence"],
      ["satellite", "signal", "communication", "GPS", "altitude"],
    ],
  },
  {
    category: "Places and travel",
    groups: [
      ["airport", "boarding pass", "terminal", "flight", "luggage"],
      ["passport", "visa", "border", "stamp", "travel document"],
      ["hotel", "reception", "room key", "guest", "reservation"],
      ["beach", "sand", "shoreline", "waves", "shore"],
      ["mountain", "summit", "climb", "peak", "hiking"],
      ["market", "stall", "vendor", "bargain", "shopping"],
      ["bus stop", "commute", "route", "fare", "passenger"],
      ["map", "compass", "direction", "navigate", "destination"],
      ["Lagos", "Third Mainland Bridge", "Ikeja", "traffic", "Nigeria"],
      ["Accra", "Ghana", "kente", "coast", "West Africa"],
    ],
  },
  {
    category: "Religion and general knowledge",
    groups: [
      ["Bible", "Scripture", "chapter", "verse", "book"],
      ["parable", "lesson", "storytelling", "Jesus", "teaching"],
      ["Noah", "ark", "flood", "animals", "covenant"],
      ["Moses", "Exodus", "Pharaoh", "sea", "commandments"],
      ["David", "Goliath", "sling", "giant", "shepherd"],
      ["prayer", "amen", "worship", "faith", "church"],
      ["Easter", "resurrection", "tomb", "Sunday", "celebration"],
      ["planet Earth", "globe", "continents", "world", "landmass"],
      ["calendar", "month", "week", "date", "year"],
      ["rainbow", "colours", "spectrum", "light", "prism"],
    ],
  },
];

const difficulties: readonly TabooDifficulty[] = [
  "easy",
  "medium",
  "hard",
  "expert",
];
export const tabooCards: readonly TabooCard[] = groups.flatMap((group) =>
  group.groups
    .map((cluster, index) =>
      cluster.map((targetWord, wordIndex) => ({
        targetWord,
        forbiddenWords: [
          ...cluster.filter((_, i) => i !== wordIndex),
          group.category.toLocaleLowerCase(),
        ],
        category: group.category,
        difficulty: difficulties[(index + wordIndex) % difficulties.length],
        locale: group.locale ?? "en",
        status: "draft" as const,
        sourceNote:
          "Original SAYLESS launch deck; editorial review required before production.",
      })),
    )
    .flat(),
);

export function validateTabooCards(
  cards: readonly TabooCard[],
  options: { minimumPublished?: number } = {},
): string[] {
  const errors: string[] = [];
  const targets = new Set<string>();
  const categoryCounts = new Map<string, number>();
  const publishedCount = cards.filter(
    (card) => card.status === "published",
  ).length;
  for (const [index, card] of cards.entries()) {
    const label = `card ${index + 1}`;
    const target = card.targetWord.trim().toLocaleLowerCase();
    if (!target) errors.push(`${label}: target is empty`);
    if (targets.has(target))
      errors.push(`${label}: duplicate target ${card.targetWord}`);
    targets.add(target);
    if (card.forbiddenWords.length < 3 || card.forbiddenWords.length > 7)
      errors.push(`${label}: forbidden word count must be 3–7`);
    if (card.forbiddenWords.some((word) => !word.trim()))
      errors.push(`${label}: empty forbidden word`);
    if (
      new Set(
        card.forbiddenWords.map((word) => word.trim().toLocaleLowerCase()),
      ).size !== card.forbiddenWords.length
    )
      errors.push(`${label}: duplicate forbidden word`);
    if (!card.category.trim()) errors.push(`${label}: category is empty`);
    if (!card.sourceNote.trim()) errors.push(`${label}: source note is empty`);
    categoryCounts.set(
      card.category,
      (categoryCounts.get(card.category) ?? 0) + 1,
    );
  }
  if (cards.length < 500)
    errors.push(`expected at least 500 cards, found ${cards.length}`);
  if (publishedCount < (options.minimumPublished ?? 0))
    errors.push(
      `expected at least ${options.minimumPublished} published cards, found ${publishedCount}`,
    );
  const expectedCounts = new Map([
    ["Everyday life", 80],
    ["Entertainment", 70],
    ["Relationships", 50],
    ["Food and culture", 50],
    ["Sports", 50],
    ["Education and science", 50],
    ["Technology", 50],
    ["Places and travel", 50],
    ["Religion and general knowledge", 50],
  ]);
  for (const [category, expected] of expectedCounts)
    if ((categoryCounts.get(category) ?? 0) !== expected)
      errors.push(`${category}: expected ${expected} cards`);
  return errors;
}
