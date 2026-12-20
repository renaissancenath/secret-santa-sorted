# 🎁 Secret Santa, Sorted

**Run a Christmas gift exchange for friends who live in different cities.** Set a budget, let everyone keep a private wishlist, and tell each person who they drew. When someone drops out after the draw, the app repairs the matches without revealing them to anybody.

Built for the WeMakeDevs × AWS **Winter Hacks** (December 2026), on **AWS Amplify, Amazon Cognito, Amazon API Gateway, AWS Lambda and Amazon DynamoDB**.

| Sign in | Organiser view | Your match | After a dropout |
| --- | --- | --- | --- |
| ![](docs/screenshots/sign-in.png) | ![](docs/screenshots/organiser.png) | ![](docs/screenshots/reveal.png) | ![](docs/screenshots/dropout.png) |

## Who it's for

Riya's hostel friends scattered after college: Pune, Delhi, Bengaluru, Mumbai, Kolkata. Every December someone volunteers to run Secret Santa over WhatsApp, and it goes wrong in the same three ways:

1. **The draw.** Paper slips don't work across cities, and random name pickers don't know that Arjun and Meera are a couple and shouldn't draw each other.
2. **The secret.** Whoever runs the draw knows every match, so the organiser gets no surprise.
3. **The dropout.** Someone pulls out on the 20th. Redrawing ruins everyone's shopping; fixing it by hand means the organiser has to look at the whole list.

## What it does

- **Start an exchange** with a name, a budget per gift (any currency) and the day gifts are opened. Share a 6-letter invite code or link.
- **Private wishlists and delivery notes.** Only the person who draws you can see them. Nobody else, including the organiser.
- **Off-limits pairs.** The organiser marks couples, flatmates or last year's pair, one-way or both ways.
- **A fair, valid draw.** Everyone gets exactly one person, never themselves and never an off-limits pair. Mutual pairs (A↔B) are avoided where possible. If the exclusions make a draw impossible, the app says exactly which people are boxed in.
- **Unwrap to reveal.** Each person taps a present to see who they're buying for, the budget, their city, wishlist and where to send it.
- **Late dropout, handled quietly.** The organiser (or the person leaving) marks a dropout. The server fixes the draw so **the fewest possible people get a new match**, everyone else keeps theirs, and only the affected people see "you have a new match".
- **"I've sent the gift".** Your giftee gets a "your gift is on its way" note, without learning who sent it.

## The hard part: the draw engine

`amplify/functions/santa-api/draw.ts`, tested in `tests/draw.test.ts`.

A Secret Santa draw is a **perfect matching** in a bipartite graph (givers → receivers) with the self-edges and excluded edges removed.

- **Draw:** Kuhn's augmenting-path algorithm on a randomly shuffled graph. It is exact: if it finds no perfect matching, none exists. In that case the set of givers the failed search visited is a **Hall's theorem witness**: *k* people who between them may only give to *k − 1* people. That's what the organiser sees ("These 3 people can only give to 2 people between them"), instead of a vague "try again". Up to 50 random matchings are tried to find one with no mutual pairs.
- **Dropout repair:** when person *D* leaves, *D*'s giver *G* loses a receiver and *D*'s receiver *R* loses a giver.
  1. **Splice:** if *G → R* is allowed, *G* now buys for *R*. One person changes.
  2. **Reroute:** otherwise, a breadth-first search for the **shortest augmenting path** from *G* to *R* through the current matching. Only the givers on that path change, which is the minimum any valid fix can achieve.
  3. **Redraw** only if no fix exists at all, and then everyone is told.
- **Privacy by construction:** assignments live only in DynamoDB and are read only by the Lambda. API responses to the organiser contain counts ("1 person has a new match"), never pairs.

## Architecture

```mermaid
flowchart LR
  U[Friends' browsers] -->|React app| H[AWS Amplify Hosting]
  U -->|sign up / sign in| C[Amazon Cognito user pool]
  U -->|REST + Cognito ID token| G[Amazon API Gateway<br/>Cognito authorizer]
  G --> L[AWS Lambda<br/>santa-api: draw engine + privacy rules]
  L --> D[(Amazon DynamoDB<br/>single table)]
```

All of it is defined in TypeScript with **Amplify Gen 2** (`amplify/`), which deploys with AWS CDK under the hood:

| Piece | File | AWS service |
| --- | --- | --- |
| Sign-in with email | `amplify/auth/resource.ts` | Amazon Cognito |
| API, routes, authorizer, CORS | `amplify/backend.ts` | Amazon API Gateway (REST) |
| Business logic + draw engine | `amplify/functions/santa-api/` | AWS Lambda (Node.js 22) |
| Groups, members, wishlists, exclusions, assignments | `amplify/backend.ts`, `store.ts` | Amazon DynamoDB (on-demand) |
| Front end build + hosting | `amplify.yml`, `src/` | AWS Amplify Hosting |

DynamoDB single-table layout:

| PK | SK | Holds |
| --- | --- | --- |
| `GROUP#<id>` | `META` | name, budget, currency, date, organiser, invite code, status |
| `GROUP#<id>` | `MEMBER#<userId>` | name, city, wishlist, delivery note, active/dropped |
| `GROUP#<id>` | `EXCL#<giver>#<receiver>` | one-way exclusion |
| `GROUP#<id>` | `ASSIGN#<giver>` | receiver, changedAt, shippedAt (Lambda-only) |
| `USER#<userId>` | `GROUP#<id>` | "my exchanges" list |
| `INVITE#<code>` | `META` | invite code → group |

## Run it

### Deploy to AWS (about 10 minutes)

1. In the AWS console, open **AWS Amplify → Create new app → GitHub**, authorise, and pick this repository and the `main` branch.
2. Amplify reads `amplify.yml`, deploys the backend (Cognito, API Gateway, Lambda, DynamoDB) and then builds and hosts the React app. Keep the defaults and click **Save and deploy**.
3. Open the `*.amplifyapp.com` link, create an account with your email, and start an exchange.

Everything fits in the AWS Free Tier for a group of friends.

### Develop locally against your own AWS sandbox

```bash
npm install
npx ampx sandbox      # deploys a personal backend and writes amplify_outputs.json
npm run dev           # in a second terminal
```

### Preview with no AWS account

```bash
npm install
npm run dev:mock
```

This runs the real Lambda logic (`SantaService` and the draw engine) in the browser with an in-memory store and five pretend friends you can switch between.

### Tests

```bash
npm test
```

16 tests: valid draws with couples and one-way exclusions, impossible draws with a Hall witness, splice and reroute repairs that change the fewest people, 100 randomised draw-and-drop-four runs, and the full service flow including the organiser never seeing matches.

## Built with

React + Vite, AWS Amplify Gen 2, AWS CDK, AWS SDK for JavaScript v3, Amplify UI, Vitest. AI tools used: Claude Code (Claude Opus 5.5) for pair-programming the draw engine, backend, UI and docs.

## License

MIT
