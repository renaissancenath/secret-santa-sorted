/**
 * Storage for Secret Santa, Sorted. One DynamoDB table, single-table design:
 *
 *   PK                SK                  item
 *   GROUP#<id>        META                group: name, budget, currency, date, organiser, invite code, status
 *   GROUP#<id>        MEMBER#<userId>     member: name, city, wishlist, delivery note, active/dropped
 *   GROUP#<id>        EXCL#<giver>#<rcv>  one-way exclusion
 *   GROUP#<id>        ASSIGN#<giver>      who this giver buys for (only ever read by the Lambda)
 *   USER#<userId>     GROUP#<id>          "my groups" index
 *   GROUP#<id>        PLEDGE#<ts>#<id>    Kindness Stocking pledge
 *   INVITE#<code>     META                invite code -> group id
 *
 * Only the Lambda role can read the table, so assignments never leave AWS except
 * to the one person they belong to.
 */
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  BatchWriteCommand,
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} from '@aws-sdk/lib-dynamodb';

export interface Group {
  id: string;
  name: string;
  budget: number;
  currency: string;
  exchangeDate: string;
  organizerId: string;
  inviteCode: string;
  status: 'open' | 'drawn';
  drawnAt?: string;
  /** Kindness Stocking: what the group is collecting for, and how many items they hope to give. */
  kindness?: { cause: string; goal: number };
  createdAt: string;
}

export interface Member {
  userId: string;
  name: string;
  city: string;
  wishlist: string[];
  deliveryNote: string;
  status: 'active' | 'dropped';
  joinedAt: string;
}

export interface ExclusionItem {
  giver: string;
  receiver: string;
}

export interface AssignmentItem {
  giver: string;
  receiver: string;
  /** Set when the match was changed by a dropout repair, so the giver sees a heads-up. */
  changedAt?: string;
  shippedAt?: string;
}

export interface Pledge {
  id: string;
  userId: string;
  name: string;
  city: string;
  item: string;
  qty: number;
  createdAt: string;
}

export interface UserGroupRef {
  groupId: string;
  name: string;
}

export interface Store {
  getGroup(id: string): Promise<Group | undefined>;
  putGroup(group: Group): Promise<void>;
  getMember(groupId: string, userId: string): Promise<Member | undefined>;
  putMember(groupId: string, member: Member): Promise<void>;
  listMembers(groupId: string): Promise<Member[]>;
  listExclusions(groupId: string): Promise<ExclusionItem[]>;
  putExclusion(groupId: string, e: ExclusionItem): Promise<void>;
  deleteExclusion(groupId: string, e: ExclusionItem): Promise<void>;
  listAssignments(groupId: string): Promise<AssignmentItem[]>;
  putAssignments(groupId: string, items: AssignmentItem[]): Promise<void>;
  deleteAssignment(groupId: string, giver: string): Promise<void>;
  getInvite(code: string): Promise<string | undefined>;
  putInvite(code: string, groupId: string): Promise<void>;
  listUserGroups(userId: string): Promise<UserGroupRef[]>;
  putUserGroup(userId: string, ref: UserGroupRef): Promise<void>;
  listPledges(groupId: string): Promise<Pledge[]>;
  putPledge(groupId: string, pledge: Pledge): Promise<void>;
}

const gpk = (id: string) => `GROUP#${id}`;

export class DynamoStore implements Store {
  private doc: DynamoDBDocumentClient;

  constructor(private table: string, client = new DynamoDBClient({})) {
    this.doc = DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });
  }

  private async get<T>(PK: string, SK: string): Promise<T | undefined> {
    const out = await this.doc.send(new GetCommand({ TableName: this.table, Key: { PK, SK } }));
    return out.Item as T | undefined;
  }

  private async put(PK: string, SK: string, data: object): Promise<void> {
    await this.doc.send(new PutCommand({ TableName: this.table, Item: { PK, SK, ...data } }));
  }

  private async query<T>(PK: string, prefix: string): Promise<T[]> {
    const items: T[] = [];
    let ExclusiveStartKey: Record<string, unknown> | undefined;
    do {
      const out = await this.doc.send(
        new QueryCommand({
          TableName: this.table,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
          ExpressionAttributeValues: { ':pk': PK, ':sk': prefix },
          ExclusiveStartKey,
        }),
      );
      items.push(...((out.Items ?? []) as T[]));
      ExclusiveStartKey = out.LastEvaluatedKey;
    } while (ExclusiveStartKey);
    return items;
  }

  getGroup(id: string) {
    return this.get<Group>(gpk(id), 'META');
  }
  putGroup(group: Group) {
    return this.put(gpk(group.id), 'META', group);
  }
  getMember(groupId: string, userId: string) {
    return this.get<Member>(gpk(groupId), `MEMBER#${userId}`);
  }
  putMember(groupId: string, member: Member) {
    return this.put(gpk(groupId), `MEMBER#${member.userId}`, member);
  }
  listMembers(groupId: string) {
    return this.query<Member>(gpk(groupId), 'MEMBER#');
  }
  listExclusions(groupId: string) {
    return this.query<ExclusionItem>(gpk(groupId), 'EXCL#');
  }
  putExclusion(groupId: string, e: ExclusionItem) {
    return this.put(gpk(groupId), `EXCL#${e.giver}#${e.receiver}`, e);
  }
  async deleteExclusion(groupId: string, e: ExclusionItem) {
    await this.doc.send(
      new DeleteCommand({ TableName: this.table, Key: { PK: gpk(groupId), SK: `EXCL#${e.giver}#${e.receiver}` } }),
    );
  }
  listAssignments(groupId: string) {
    return this.query<AssignmentItem>(gpk(groupId), 'ASSIGN#');
  }
  async putAssignments(groupId: string, items: AssignmentItem[]) {
    for (let i = 0; i < items.length; i += 25) {
      await this.doc.send(
        new BatchWriteCommand({
          RequestItems: {
            [this.table]: items.slice(i, i + 25).map((a) => ({
              PutRequest: { Item: { PK: gpk(groupId), SK: `ASSIGN#${a.giver}`, ...a } },
            })),
          },
        }),
      );
    }
  }
  async deleteAssignment(groupId: string, giver: string) {
    await this.doc.send(
      new DeleteCommand({ TableName: this.table, Key: { PK: gpk(groupId), SK: `ASSIGN#${giver}` } }),
    );
  }
  async getInvite(code: string) {
    return (await this.get<{ groupId: string }>(`INVITE#${code}`, 'META'))?.groupId;
  }
  putInvite(code: string, groupId: string) {
    return this.put(`INVITE#${code}`, 'META', { groupId });
  }
  listUserGroups(userId: string) {
    return this.query<UserGroupRef>(`USER#${userId}`, 'GROUP#');
  }
  putUserGroup(userId: string, ref: UserGroupRef) {
    return this.put(`USER#${userId}`, `GROUP#${ref.groupId}`, ref);
  }
  listPledges(groupId: string) {
    return this.query<Pledge>(gpk(groupId), 'PLEDGE#');
  }
  putPledge(groupId: string, pledge: Pledge) {
    return this.put(gpk(groupId), `PLEDGE#${pledge.createdAt}#${pledge.id}`, pledge);
  }
}

/** In-memory store with the same behaviour, used by the tests. */
export class MemoryStore implements Store {
  groups = new Map<string, Group>();
  members = new Map<string, Map<string, Member>>();
  exclusions = new Map<string, Map<string, ExclusionItem>>();
  assignments = new Map<string, Map<string, AssignmentItem>>();
  invites = new Map<string, string>();
  userGroups = new Map<string, Map<string, UserGroupRef>>();
  pledges = new Map<string, Map<string, Pledge>>();

  private bucket<T>(m: Map<string, Map<string, T>>, k: string) {
    if (!m.has(k)) m.set(k, new Map());
    return m.get(k)!;
  }
  private clone<T>(v: T): T {
    return v === undefined ? v : structuredClone(v);
  }

  async getGroup(id: string) { return this.clone(this.groups.get(id)); }
  async putGroup(g: Group) { this.groups.set(g.id, this.clone(g)); }
  async getMember(gid: string, uid: string) { return this.clone(this.bucket(this.members, gid).get(uid)); }
  async putMember(gid: string, m: Member) { this.bucket(this.members, gid).set(m.userId, this.clone(m)); }
  async listMembers(gid: string) { return [...this.bucket(this.members, gid).values()].map((m) => this.clone(m)); }
  async listExclusions(gid: string) { return [...this.bucket(this.exclusions, gid).values()]; }
  async putExclusion(gid: string, e: ExclusionItem) { this.bucket(this.exclusions, gid).set(`${e.giver}#${e.receiver}`, { ...e }); }
  async deleteExclusion(gid: string, e: ExclusionItem) { this.bucket(this.exclusions, gid).delete(`${e.giver}#${e.receiver}`); }
  async listAssignments(gid: string) { return [...this.bucket(this.assignments, gid).values()].map((a) => ({ ...a })); }
  async putAssignments(gid: string, items: AssignmentItem[]) { for (const a of items) this.bucket(this.assignments, gid).set(a.giver, { ...a }); }
  async deleteAssignment(gid: string, giver: string) { this.bucket(this.assignments, gid).delete(giver); }
  async getInvite(code: string) { return this.invites.get(code); }
  async putInvite(code: string, gid: string) { this.invites.set(code, gid); }
  async listUserGroups(uid: string) { return [...this.bucket(this.userGroups, uid).values()]; }
  async putUserGroup(uid: string, ref: UserGroupRef) { this.bucket(this.userGroups, uid).set(ref.groupId, { ...ref }); }
  async listPledges(gid: string) { return [...this.bucket(this.pledges, gid).values()].map((p) => ({ ...p })); }
  async putPledge(gid: string, p: Pledge) { this.bucket(this.pledges, gid).set(p.id, { ...p }); }
}
