/** The wardrobe: every option an avatar can wear. Shared by the Lambda (validation) and the web app. */
export const AVATAR_OPTIONS = {
  skin: ['#f6d5b8', '#e8b48f', '#c68a5f', '#8d5a3b', '#5c3a24'],
  hair: ['short', 'bob', 'long', 'curly', 'bun', 'bald'],
  hairColor: ['#2b1d14', '#5a3825', '#a5652e', '#d9b26f', '#9a9a9a', '#b3122e'],
  top: ['sweater', 'reindeer', 'stripes', 'hoodie'],
  topColor: ['#b3122e', '#1f5c45', '#284e8f', '#d9a441', '#efe5cf'],
  hat: ['none', 'beanie', 'santa', 'earmuffs', 'antlers'],
  scarf: ['none', '#b3122e', '#1f5c45', '#d9a441', '#284e8f'],
} as const;

export type AvatarKey = keyof typeof AVATAR_OPTIONS;
export type AvatarLook = { [K in AvatarKey]: string };

export const DEFAULT_AVATAR: AvatarLook = {
  skin: AVATAR_OPTIONS.skin[1],
  hair: 'short',
  hairColor: AVATAR_OPTIONS.hairColor[0],
  top: 'sweater',
  topColor: AVATAR_OPTIONS.topColor[0],
  hat: 'beanie',
  scarf: AVATAR_OPTIONS.scarf[2],
};

export function cleanAvatar(input: unknown): AvatarLook {
  const out = { ...DEFAULT_AVATAR };
  if (input && typeof input === 'object') {
    for (const key of Object.keys(AVATAR_OPTIONS) as AvatarKey[]) {
      const v = (input as Record<string, unknown>)[key];
      if (typeof v === 'string' && (AVATAR_OPTIONS[key] as readonly string[]).includes(v)) out[key] = v;
    }
  }
  return out;
}

/** Levels on the leaderboard. */
export const LEVELS = [
  { min: 0, title: 'Snowflake' },
  { min: 30, title: 'Elf' },
  { min: 80, title: 'Head Elf' },
  { min: 160, title: 'Reindeer Pilot' },
  { min: 300, title: 'Santa' },
];

export const levelFor = (points: number) => [...LEVELS].reverse().find((l) => points >= l.min)!.title;

export const POINTS = { join: 10, organise: 15, sent: 25, photo: 10, pledgeItem: 3, deed: 15, memory: 5 };
