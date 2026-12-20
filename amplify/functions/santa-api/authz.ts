/**
 * Asks Amazon Verified Permissions (Cedar) whether a request is allowed.
 * Any error counts as a deny: if the policy store can't be reached, nobody reads
 * a wishlist they shouldn't.
 */
import { IsAuthorizedCommand, VerifiedPermissionsClient, type AttributeValue } from '@aws-sdk/client-verifiedpermissions';
import { matchesRequest, wishlistRequest, type Authorizer, type MatchesCheck, type WishlistCheck } from './policies';

type Req = ReturnType<typeof wishlistRequest> | ReturnType<typeof matchesRequest>;

function toAttr(v: unknown): AttributeValue {
  if (typeof v === 'boolean') return { boolean: v };
  if (typeof v === 'string') return { string: v };
  if (typeof v === 'number') return { long: v };
  const ent = (v as { __entity?: { type: string; id: string } }).__entity;
  if (ent) return { entityIdentifier: { entityType: ent.type, entityId: ent.id } };
  throw new Error('Unsupported Cedar value');
}

const toMap = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, toAttr(v)]));

export class VerifiedPermissionsAuthorizer implements Authorizer {
  private client = new VerifiedPermissionsClient({});
  constructor(private policyStoreId: string) {}

  private async ask(r: Req): Promise<boolean> {
    try {
      const out = await this.client.send(
        new IsAuthorizedCommand({
          policyStoreId: this.policyStoreId,
          principal: { entityType: r.principal.type, entityId: r.principal.id },
          action: { actionType: r.action.type, actionId: r.action.id },
          resource: { entityType: r.resource.type, entityId: r.resource.id },
          context: { contextMap: toMap(r.context) },
          entities: {
            entityList: r.entities.map((e) => ({
              identifier: { entityType: e.uid.type, entityId: e.uid.id },
              attributes: toMap(e.attrs),
            })),
          },
        }),
      );
      return out.decision === 'ALLOW';
    } catch (err) {
      console.error('Verified Permissions check failed, denying', err);
      return false;
    }
  }

  canReadWishlist(c: WishlistCheck) {
    return this.ask(wishlistRequest(c));
  }
  canViewAllMatches(c: MatchesCheck) {
    return this.ask(matchesRequest(c));
  }
}
