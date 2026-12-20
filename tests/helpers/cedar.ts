import { createRequire } from 'node:module';
import { CEDAR_POLICIES, matchesRequest, wishlistRequest, type Authorizer } from '../../amplify/functions/santa-api/policies';

const cedar = createRequire(import.meta.url)('@cedar-policy/cedar-wasm/nodejs');
const staticPolicies = Object.fromEntries(CEDAR_POLICIES.map((p) => [p.id, p.statement]));

function decide(req: ReturnType<typeof wishlistRequest> | ReturnType<typeof matchesRequest>): boolean {
  const answer = cedar.isAuthorized({ ...req, policies: { staticPolicies } });
  if (answer.type !== 'success') throw new Error(JSON.stringify(answer.errors));
  if (answer.response.diagnostics.errors.length) throw new Error(JSON.stringify(answer.response.diagnostics.errors));
  return answer.response.decision === 'allow';
}

/** Runs the real Cedar policies locally, the same text that goes to Verified Permissions. */
export const localCedar: Authorizer = {
  canReadWishlist: async (c) => decide(wishlistRequest(c)),
  canViewAllMatches: async (c) => decide(matchesRequest(c)),
};
