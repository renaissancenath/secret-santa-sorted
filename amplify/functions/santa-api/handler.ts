/**
 * One Lambda behind API Gateway (REST, Cognito user pool authorizer).
 * API Gateway has already verified the caller's Cognito token; we read their user id
 * (the `sub` claim) from the request context and never trust ids sent in the body.
 */
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { HttpError, SantaService, type User } from './service';
import { DynamoStore } from './store';
import { answerHelp } from './help';
import { VerifiedPermissionsAuthorizer } from './authz';

const service = new SantaService(
  new DynamoStore(process.env.SANTA_TABLE_NAME!),
  undefined,
  new VerifiedPermissionsAuthorizer(process.env.SANTA_POLICY_STORE_ID!),
);

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
};

const json = (statusCode: number, body: unknown): APIGatewayProxyResult => ({
  statusCode,
  headers,
  body: JSON.stringify(body),
});

type Route = (user: User, params: string[], body: any) => Promise<unknown>;

const routes: Array<[string, RegExp, Route]> = [
  ['GET', /^\/groups$/, (u) => service.listMyGroups(u)],
  ['GET', /^\/home$/, (u) => service.home(u)],
  ['GET', /^\/deeds$/, (u) => service.listDeeds(u)],
  ['POST', /^\/deeds$/, (u, _p, b) => service.postDeed(u, b)],
  ['POST', /^\/deeds\/cheer$/, (u, _p, b) => service.cheerDeed(u, b)],
  ['POST', /^\/deeds\/report$/, (u, _p, b) => service.reportDeed(u, b)],
  ['POST', /^\/deeds\/act$/, (u, _p, b) => service.deedAct(u, b)],
  ['GET', /^\/kindness$/, (u) => service.worldKindness(u)],
  ['POST', /^\/kindness$/, (u, _p, b) => service.worldPledge(u, b)],
  ['POST', /^\/kindness\/act$/, (u, _p, b) => service.worldKindnessAct(u, b)],
  ['GET', /^\/giftwall$/, (u) => service.worldGiftWall(u)],
  ['POST', /^\/giftwall\/act$/, (u, _p, b) => service.worldGiftAct(u, b)],
  ['GET', /^\/me$/, (u) => service.getMe(u)],
  ['PUT', /^\/me$/, (u, _p, b) => service.saveMe(u, b)],
  ['GET', /^\/leaderboard$/, (u) => service.leaderboard(u)],
  ['POST', /^\/groups\/([\w-]+)\/opened$/, (u, [id]) => service.markOpened(u, id)],
  ['POST', /^\/groups$/, (u, _p, b) => service.createGroup(u, b)],
  ['POST', /^\/join$/, (u, _p, b) => service.joinGroup(u, b)],
  ['GET', /^\/groups\/([\w-]+)$/, (u, [id]) => service.getGroupView(u, id)],
  ['PUT', /^\/groups\/([\w-]+)\/me$/, (u, [id], b) => service.updateMe(u, id, b)],
  ['POST', /^\/groups\/([\w-]+)\/exclusions$/, (u, [id], b) => service.addExclusion(u, id, b)],
  ['POST', /^\/groups\/([\w-]+)\/exclusions\/remove$/, (u, [id], b) => service.removeExclusion(u, id, b)],
  ['POST', /^\/groups\/([\w-]+)\/draw$/, (u, [id]) => service.runDraw(u, id)],
  ['POST', /^\/groups\/([\w-]+)\/dropout$/, (u, [id], b) => service.dropOut(u, id, b)],
  ['POST', /^\/groups\/([\w-]+)\/shipped$/, (u, [id], b) => service.markShipped(u, id, b)],
  ['PUT', /^\/groups\/([\w-]+)\/kindness$/, (u, [id], b) => service.setKindness(u, id, b)],
  ['POST', /^\/groups\/([\w-]+)\/pledges$/, (u, [id], b) => service.pledge(u, id, b)],
  ['POST', /^\/groups\/([\w-]+)\/kindness\/act$/, (u, [id], b) => service.kindnessAct(u, id, b)],
  ['POST', /^\/groups\/([\w-]+)\/thanks$/, (u, [id], b) => service.sendThanks(u, id, b)],
  ['POST', /^\/groups\/([\w-]+)\/posts\/act$/, (u, [id], b) => service.postAct(u, id, b)],
  ['POST', /^\/groups\/([\w-]+)\/pledges\/([\w-]+)\/delivered$/, (u, [id, pid], b) => service.deliverPledge(u, id, pid, b)],
];

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  if (event.httpMethod === 'OPTIONS') return json(204, {});

  // The helper elf works before sign-in too (public, throttled route).
  if (event.httpMethod === 'POST' && /\/help\/?$/.test(event.path || '')) {
    try {
      return json(200, await answerHelp(event.body ? JSON.parse(event.body) : {}));
    } catch {
      return json(400, { message: 'Body must be JSON.' });
    }
  }
  const claims = event.requestContext?.authorizer?.claims as Record<string, string> | undefined;
  if (!claims?.sub) return json(401, { message: 'Sign in first.' });
  const user: User = { id: claims.sub, email: claims.email };

  // Strip the stage or base path, e.g. "/dev/groups" -> "/groups"
  const path = (event.path || '/').replace(/\/+$/, '').replace(/^\/(dev|prod)(?=\/)/, '') || '/';
  let body: unknown = {};
  try {
    body = event.body ? JSON.parse(event.body) : {};
  } catch {
    return json(400, { message: 'Body must be JSON.' });
  }

  for (const [method, pattern, route] of routes) {
    const match = path.match(pattern);
    if (match && method === event.httpMethod) {
      try {
        return json(200, await route(user, match.slice(1), body));
      } catch (err) {
        if (err instanceof HttpError) return json(err.status, { message: err.message });
        console.error(err);
        return json(500, { message: 'Something went wrong.' });
      }
    }
  }
  return json(404, { message: `No route for ${event.httpMethod} ${path}` });
};
