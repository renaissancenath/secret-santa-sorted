/**
 * Who may read what, written in Cedar.
 *
 * These statements are deployed to an Amazon Verified Permissions policy store
 * (see amplify/backend.ts), and the Lambda asks that store before it hands out a
 * wishlist or the full list of matches. The tests run the same text through the
 * Cedar engine locally, so the rules and the tests can't drift apart.
 *
 * Note what is missing: there is no rule for the organiser. Running the draw
 * gives you no extra right to read anyone's letter or see who has whom.
 */
export const CEDAR_POLICIES: { id: string; description: string; statement: string }[] = [
  {
    id: 'OwnWishlist',
    description: 'You can always read your own letter to Santa.',
    statement: `permit (
  principal,
  action == Action::"readWishlist",
  resource
) when { resource.owner == principal };`,
  },
  {
    id: 'SantaReadsWishlist',
    description: 'Your Secret Santa can read your letter once names are drawn.',
    statement: `permit (
  principal,
  action == Action::"readWishlist",
  resource
) when { context.drawn && resource has santa && resource.santa == principal };`,
  },
  {
    id: 'DroppedOutCannotRead',
    description: "Someone who left the exchange can't read anyone's letter, even one they drew before leaving.",
    statement: `forbid (
  principal,
  action == Action::"readWishlist",
  resource
) when { !context.callerActive && resource.owner != principal };`,
  },
  {
    id: 'RevealDay',
    description: 'On exchange day every member can see the whole list of who drew whom.',
    statement: `permit (
  principal,
  action == Action::"viewAllMatches",
  resource
) when { context.isMember && context.revealDay };`,
  },
];

export interface WishlistCheck {
  caller: string;
  owner: string;
  /** The user who drew the owner, if names have been drawn. */
  santa?: string;
  groupId: string;
  drawn: boolean;
  callerActive: boolean;
}

export interface MatchesCheck {
  caller: string;
  groupId: string;
  isMember: boolean;
  revealDay: boolean;
}

export interface Authorizer {
  canReadWishlist(check: WishlistCheck): Promise<boolean>;
  canViewAllMatches(check: MatchesCheck): Promise<boolean>;
}

/** The Cedar request for each check, shared by the AWS and local authorizers. */
export function wishlistRequest(c: WishlistCheck) {
  const resource = { type: 'Wishlist', id: `${c.groupId}/${c.owner}` };
  const attrs: Record<string, unknown> = { owner: { __entity: { type: 'User', id: c.owner } } };
  if (c.santa) attrs.santa = { __entity: { type: 'User', id: c.santa } };
  return {
    principal: { type: 'User', id: c.caller },
    action: { type: 'Action', id: 'readWishlist' },
    resource,
    context: { drawn: c.drawn, callerActive: c.callerActive },
    entities: [{ uid: resource, attrs, parents: [] as unknown[] }],
  };
}

export function matchesRequest(c: MatchesCheck) {
  return {
    principal: { type: 'User', id: c.caller },
    action: { type: 'Action', id: 'viewAllMatches' },
    resource: { type: 'Exchange', id: c.groupId },
    context: { isMember: c.isMember, revealDay: c.revealDay },
    entities: [] as { uid: { type: string; id: string }; attrs: Record<string, unknown>; parents: unknown[] }[],
  };
}
