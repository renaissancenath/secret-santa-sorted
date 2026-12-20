/** The places in your home you can walk to and use. */
export type Spot = 'wardrobe' | 'board' | 'fireplace' | 'tree' | 'desk' | 'door' | 'mailbox' | 'robot' | 'music';

export const SPOT_LABEL: Record<Spot, string> = {
  wardrobe: 'Wardrobe',
  board: 'Notice board',
  fireplace: 'Kindness Stocking',
  tree: 'My exchanges',
  desk: 'Laptop',
  door: 'Go outside',
  mailbox: 'Mailbox',
  robot: 'Jingle',
  music: 'Music box',
};
