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
 *   GROUP#<id>        POST#<ts>#<id>      Gift Wall post (gift sent, optional photo)
 *   GROUP#<id>        THANKS#<ts>#<id>    a thank-you note from one member to another
 *   DEEDS             DEED#<ts>#<id>      Good Deeds wall post, shared by every player
 *   USER#<userId>     PROFILE             name, city, avatar
 *   BOARD             USER#<userId>       leaderboard stats (points, exchanges, gifts, pledges)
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
  UpdateCommand,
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
  openedAt?: string;
  proofKey?: string;
  /** Points for sending this gift have been given (only once). */
  awarded?: boolean;
}

export type Avatar = Record<string, string>;

export interface Profile {
  userId: string;
  name: string;
  city: string;
  avatar: Avatar;
  createdAt: string;
}

export interface Stats {
  userId: string;
  name: string;
  city: string;
  avatar: Avatar;
  points: number;
  exchanges: number;
  organised: number;
  gifts: number;
  pledges: number;
}

export type StatDelta = Partial<Pick<Stats, 'points' | 'exchanges' | 'organised' | 'gifts' | 'pledges'>>;

/** Cheers, comments and reports, shared by deeds, pledges and thank-you notes. */
export interface Comment {
  id: string;
  userId: string;
  name: string;
  text: string;
  createdAt: string;
  reportedBy?: string[];
}

export interface Social {
  cheeredBy?: string[];
  reportedBy?: string[];
  comments?: Comment[];
}

export interface Thanks extends Social {
  id: string;
  fromId: string;
  fromName: string;
  fromCity: string;
  toId: string;
  toName: string;
  text: string;
  createdAt: string;
}

export interface Deed {
  id: string;
  userId: string;
  name: string;
  city: string;
  avatar?: unknown;
  kind: 'deed' | 'memory';
  text: string;
  photoKey?: string;
  cheeredBy: string[];
  reportedBy?: string[];
  comments?: Comment[];
  createdAt: string;
  /** Set when the post was made by a handover in the Kindness Stocking. */
  pledgeId?: string;
}

export interface Post extends Social {
  id: string;
  /** Set on the worldwide gift wall's copy, so reveal day can be checked per exchange. */
  groupId?: string;
  giverId: string;
  giverName: string;
  giverCity: string;
  receiverId: string;
  receiverName: string;
  receiverCity: string;
  photoKey?: string;
  caption: string;
  createdAt: string;
}

export interface Pledge {
  id: string;
  userId: string;
  name: string;
  city: string;
  item: string;
  qty: number;
  createdAt: string;
  /** Photo of the handover. A pledge only counts in the stocking once it has one. */
  proofKey?: string;
  deliveredAt?: string;
  cheeredBy?: string[];
  reportedBy?: string[];
  comments?: Comment[];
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
  getProfile(userId: string): Promise<Profile | undefined>;
  putProfile(profile: Profile): Promise<void>;
  addStats(who: { userId: string; name: string; city: string; avatar: Avatar }, delta: StatDelta): Promise<void>;
  listStats(): Promise<Stats[]>;
  listPosts(groupId: string): Promise<Post[]>;
  putPost(groupId: string, post: Post): Promise<void>;
  deletePost(groupId: string, createdAt: string, id: string): Promise<void>;
  listDeeds(): Promise<Deed[]>;
  getDeed(createdAt: string, id: string): Promise<Deed | undefined>;
  putDeed(deed: Deed): Promise<void>;
  deleteDeed(createdAt: string, id: string): Promise<void>;
  deletePledge(groupId: string, createdAt: string, id: string): Promise<void>;
  listThanks(groupId: string): Promise<Thanks[]>;
  putThanks(groupId: string, t: Thanks): Promise<void>;
  deleteThanks(groupId: string, createdAt: string, id: string): Promise<void>;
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
  getProfile(userId: string) {
    return this.get<Profile>(`USER#${userId}`, 'PROFILE');
  }
  putProfile(profile: Profile) {
    return this.put(`USER#${profile.userId}`, 'PROFILE', profile);
  }
  async addStats(who: { userId: string; name: string; city: string; avatar: Avatar }, delta: StatDelta) {
    const fields = ['points', 'exchanges', 'organised', 'gifts', 'pledges'] as const;
    const values: Record<string, unknown> = { ':n': who.name, ':c': who.city, ':a': who.avatar, ':u': who.userId };
    const adds: string[] = [];
    for (const f of fields) {
      values[`:${f}`] = delta[f] ?? 0;
      adds.push(`${f} :${f}`);
    }
    await this.doc.send(
      new UpdateCommand({
        TableName: this.table,
        Key: { PK: 'BOARD', SK: `USER#${who.userId}` },
        UpdateExpression: `SET #n = :n, city = :c, avatar = :a, userId = :u ADD ${adds.join(', ')}`,
        ExpressionAttributeNames: { '#n': 'name' },
        ExpressionAttributeValues: values,
      }),
    );
  }
  listStats() {
    return this.query<Stats>('BOARD', 'USER#');
  }
  listPosts(groupId: string) {
    return this.query<Post>(gpk(groupId), 'POST#');
  }
  putPost(groupId: string, post: Post) {
    return this.put(gpk(groupId), `POST#${post.createdAt}#${post.id}`, post);
  }
  listDeeds() {
    return this.query<Deed>('DEEDS', 'DEED#');
  }
  getDeed(createdAt: string, id: string) {
    return this.get<Deed>('DEEDS', `DEED#${createdAt}#${id}`);
  }
  putDeed(d: Deed) {
    return this.put('DEEDS', `DEED#${d.createdAt}#${d.id}`, d);
  }
  private async del(PK: string, SK: string) {
    await this.doc.send(new DeleteCommand({ TableName: this.table, Key: { PK, SK } }));
  }
  deletePost(groupId: string, createdAt: string, id: string) {
    return this.del(gpk(groupId), `POST#${createdAt}#${id}`);
  }
  deleteDeed(createdAt: string, id: string) {
    return this.del('DEEDS', `DEED#${createdAt}#${id}`);
  }
  deletePledge(groupId: string, createdAt: string, id: string) {
    return this.del(gpk(groupId), `PLEDGE#${createdAt}#${id}`);
  }
  listThanks(groupId: string) {
    return this.query<Thanks>(gpk(groupId), 'THANKS#');
  }
  putThanks(groupId: string, t: Thanks) {
    return this.put(gpk(groupId), `THANKS#${t.createdAt}#${t.id}`, t);
  }
  deleteThanks(groupId: string, createdAt: string, id: string) {
    return this.del(gpk(groupId), `THANKS#${createdAt}#${id}`);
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
  profiles = new Map<string, Profile>();
  stats = new Map<string, Stats>();
  posts = new Map<string, Map<string, Post>>();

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
  async listPledges(gid: string) { return [...this.bucket(this.pledges, gid).values()].map((p) => this.clone(p)); }
  async putPledge(gid: string, p: Pledge) { this.bucket(this.pledges, gid).set(p.id, this.clone(p)); }
  async getProfile(uid: string) { return this.clone(this.profiles.get(uid)); }
  async putProfile(p: Profile) { this.profiles.set(p.userId, this.clone(p)); }
  async addStats(who: { userId: string; name: string; city: string; avatar: Avatar }, d: StatDelta) {
    const cur = this.stats.get(who.userId) ?? { userId: who.userId, name: '', city: '', avatar: {}, points: 0, exchanges: 0, organised: 0, gifts: 0, pledges: 0 };
    this.stats.set(who.userId, {
      ...cur, name: who.name, city: who.city, avatar: { ...who.avatar },
      points: cur.points + (d.points ?? 0), exchanges: cur.exchanges + (d.exchanges ?? 0), organised: cur.organised + (d.organised ?? 0),
      gifts: cur.gifts + (d.gifts ?? 0), pledges: cur.pledges + (d.pledges ?? 0),
    });
  }
  async listStats() { return [...this.stats.values()].map((s) => this.clone(s)); }
  async listPosts(gid: string) { return [...this.bucket(this.posts, gid).values()].map((p) => ({ ...p })); }
  async putPost(gid: string, p: Post) { this.bucket(this.posts, gid).set(p.id, { ...p }); }
  deeds = new Map<string, Deed>();
  async listDeeds() { return [...this.deeds.values()].map((d) => this.clone(d)); }
  async getDeed(_c: string, id: string) { return this.clone(this.deeds.get(id)); }
  async putDeed(d: Deed) { this.deeds.set(d.id, this.clone(d)); }
  async deleteDeed(_c: string, id: string) { this.deeds.delete(id); }
  async deletePost(gid: string, _c: string, id: string) { this.bucket(this.posts, gid).delete(id); }
  async deletePledge(gid: string, _c: string, id: string) { this.bucket(this.pledges, gid).delete(id); }
  thanks = new Map<string, Map<string, Thanks>>();
  async listThanks(gid: string) { return [...this.bucket(this.thanks, gid).values()].map((t) => this.clone(t)); }
  async putThanks(gid: string, t: Thanks) { this.bucket(this.thanks, gid).set(t.id, this.clone(t)); }
  async deleteThanks(gid: string, _c: string, id: string) { this.bucket(this.thanks, gid).delete(id); }
}
