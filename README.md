# Secret Santa, Sorted

**Run a Christmas gift exchange for friends who live in different cities.** Set a budget, let everyone keep a private wishlist, and tell each person who they drew. When someone drops out after the draw, the app repairs the matches without revealing them to anybody.

Built for the WeMakeDevs × AWS **Winter Hacks** (December 2026), on **AWS Amplify, Amazon Cognito, Amazon API Gateway, AWS Lambda, Amazon DynamoDB, Amazon S3 and Amazon Bedrock**.

It plays like a small cozy game. A wrapped present rattles in the snow until you click it; the lid flies off, light pours out and you land inside your own first-person 3D log cabin built with three.js. Walk with WASD, the arrow keys or a touch joystick, drag to look around, and press E (or tap) to use things. Nothing pops up over the game: every screen lives inside the world.

- **The laptop on the writing desk** runs "SantaOS", a little desktop with app icons, windows, a taskbar and a start menu: start or join an exchange, write your letter to Santa, run the draw, Top Santas, the Good Deeds wall, a Sleigh Catch mini game and the **Sleigh Browser**, whose search engine answers questions with Amazon Bedrock.
- **The window is real.** Through it you see the back street: shops, a church, cars driving past and snow falling.
- **The mailbox is outside**, past the front door. The cabin has a snowy roof with icicles, a smoking chimney and glowing windows, under a night sky with stars, a moon, northern lights and mountains. Shops, street lamps and cars line the street. Letters (your match, a gift on its way, reveal day) come out of it as real paper, and a bell rings when new mail arrives.
- **Jingle, a little robot**, floats around your home. Talk to it for help with anything (it answers with Amazon Bedrock), or give it a pat and watch the hearts.
- **A live countdown to Christmas** hangs under the wall clock, and little things react when you click them: the clock, the teddy, the snow globe, the snowman.
- **A music box** on the side table plays the Christmas music. **The wardrobe** mirror dresses your avatar. **The fireplace** holds the Kindness Stocking.

![Inside your cottage: Christmas tree, fireplace with stockings, Merry Christmas bunting, the robot Jingle and the laptop on the desk](docs/screenshots/home.png)

| SantaOS on the laptop | The Sleigh Browser, answered by Bedrock |
| --- | --- |
| ![](docs/screenshots/desktop.png) | ![](docs/screenshots/laptop.png) |
| **The cabin from outside** | **The mailbox and the street** |
| ![](docs/screenshots/cabin.png) | ![](docs/screenshots/outside.png) |
| **Through the window: the back street** | **Countdown to Christmas** |
| ![](docs/screenshots/window.png) | ![](docs/screenshots/sofa.png) |
| **A letter from the mailbox** | **Top Santas** |
| ![](docs/screenshots/mailbox.png) | ![](docs/screenshots/leaderboard.png) |
| **Jingle the robot helper** | **Click the present to begin** |
| ![](docs/screenshots/jingle.png) | ![](docs/screenshots/intro.png) |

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
- **Your own cozy home, in 3D.** Sign in and you're back in your cottage, exactly as you left it: your name, city, outfit, points and exchanges are saved to your account.
  - **Mailbox:** new matches, "your match changed" notices, "a gift is on its way" and reveal-day letters arrive here, with a red flag and a badge when there's something unread.
  - **Writing desk:** your letter to Santa (wishlist and delivery note) and, for organisers, off-limits pairs, the draw and dropouts.
  - **Wardrobe:** hats, jumpers, scarves, hair and colours for your avatar.
  - **Christmas tree:** a present for every exchange you're in. **Fireplace:** the Kindness Stocking. **Front door:** join with an invite code.
- **Photo proof of sending.** When you send your gift, snap or pick a photo of the parcel. It's compressed in the browser and uploaded to **Amazon S3**; your giftee sees the photo in their mailbox, still without learning who sent it.
- **Gift wall.** Every sent gift becomes a polaroid on the exchange's wall, signed "A Secret Santa" until the exchange day.
- **Reveal day.** On the exchange date, the mailbox delivers one more letter: who your Secret Santa was.
- **Good Deeds wall.** One wall for everyone, everywhere: post a good deed you did this Christmas or a happy winter memory. **Every post needs a photo**, each person can post 3 times a day, and anyone can report a fake post; 3 reports take it down. Others cheer it. Photos go to Amazon S3.
- **Sleigh Catch.** A tiny game on the laptop: catch the presents, dodge the coal.
- **Top Santas leaderboard and levels.** Points for joining (10), organising (15), sending a gift (25), adding photo proof (10), kindness handovers proved with a photo (3 per item plus 10 for the photo), good deeds (15) and memories (5). Climb from Snowflake to Elf, Head Elf, Reindeer Pilot and Santa.
- **Jingle, the helper elf.** A chat window on every page, including before sign-in. It explains how to use the app and suggests gift ideas that fit the budget, the giftee's city and their wishlist. It runs on **Amazon Bedrock** (Amazon Nova Lite through the Converse API) and falls back to built-in answers if Bedrock is unavailable, so help never breaks.
- **Kindness Stocking, with proof.** Each exchange can hang a stocking for people who need warmth this winter: friends promise blankets, sweaters, socks, hot meals, books or toys for a shelter or family in their own city. A promise earns nothing; **only a handover with a photo fills the stocking and gives points**, and you can hold at most 3 open promises at a time, so nobody can spam it.
- **A zero budget is allowed.** Pick "Handmade" and the whole exchange is about letters, playlists, sketches and home cooking, so nobody is left out because of money.

## Design

The look is Christmas post: a midnight sky, cream paper, cranberry ink and gold foil, because this is an exchange between cities.

- An opening scene in three.js: a wrapped present in the snow that rattles until you click it, then the lid flies off, gold light and sparkles burst out, the camera dives in and the title zooms up ("It's *time*.").
- A **three.js** winter valley behind every page: snowy hills, pine trees, floating presents, ornaments and 3,000 snowflakes. On the landing page the camera glides down into the valley and the snow and presents get livelier as you scroll.
- **Background music:** eight royalty-free Christmas tracks play as a shuffled playlist that loops forever. It never plays until you tap. The unwrap chime and sleigh bells are synthesised with the Web Audio API.
- Friends appear as city postmarks, exchanges as gift tags, the invite code as a stamp, and your match arrives as a "Dear Santa" letter after you unwrap a present.
- Every icon is drawn by hand in SVG for this project. Motion respects "reduce motion" settings.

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
  U -->|gift photos, Cognito identity| S[(Amazon S3<br/>proofs/)]
  U -->|POST /help, no sign-in, throttled| G
  L -->|Converse API| B[Amazon Bedrock<br/>Amazon Nova Lite]
```

All of it is defined in TypeScript with **Amplify Gen 2** (`amplify/`), which deploys with AWS CDK under the hood:

| Piece | File | AWS service |
| --- | --- | --- |
| Sign-in with email | `amplify/auth/resource.ts` | Amazon Cognito |
| API, routes, authorizer, CORS | `amplify/backend.ts` | Amazon API Gateway (REST) |
| Business logic + draw engine | `amplify/functions/santa-api/` | AWS Lambda (Node.js 22) |
| Jingle helper | `amplify/functions/santa-api/help.ts` | Amazon Bedrock (Amazon Nova Lite) |
| Groups, members, wishlists, exclusions, assignments, profiles, points, gift wall | `amplify/backend.ts`, `store.ts` | Amazon DynamoDB (on-demand) |
| Gift photo proofs and good-deed photos | `amplify/storage/resource.ts` | Amazon S3 (signed-in users only) |
| Front end build + hosting | `amplify.yml`, `src/` | AWS Amplify Hosting |

DynamoDB single-table layout:

| PK | SK | Holds |
| --- | --- | --- |
| `GROUP#<id>` | `META` | name, budget, currency, date, organiser, invite code, status |
| `GROUP#<id>` | `MEMBER#<userId>` | name, city, wishlist, delivery note, active/dropped |
| `GROUP#<id>` | `EXCL#<giver>#<receiver>` | one-way exclusion |
| `GROUP#<id>` | `ASSIGN#<giver>` | receiver, changedAt, shippedAt (Lambda-only) |
| `GROUP#<id>` | `PLEDGE#<time>#<id>` | Kindness Stocking pledge |
| `GROUP#<id>` | `POST#<time>#<id>` | gift wall polaroid (photo key, caption) |
| `USER#<userId>` | `GROUP#<id>` | "my exchanges" list |
| `USER#<userId>` | `PROFILE` | name, city, avatar outfit |
| `DEEDS` | `DEED#<time>#<id>` | good deed or memory (text, photo key, cheers) |
| `BOARD` | `USER#<userId>` | points, exchanges, gifts sent, pledges (leaderboard) |
| `INVITE#<code>` | `META` | invite code → group |

## Run it

### Deploy to AWS (about 10 minutes)

1. In the AWS console, open **AWS Amplify → Create new app → GitHub**, authorise, and pick this repository and the `main` branch.
2. Amplify reads `amplify.yml`, deploys the backend (Cognito, API Gateway, Lambda, DynamoDB, S3) and then builds and hosts the React app. Keep the defaults and click **Save and deploy**.
3. Open the `*.amplifyapp.com` link, create an account with your email, and start an exchange.
4. Optional: Jingle uses Amazon Nova Lite on Amazon Bedrock. If your account has not used Bedrock before, open the Bedrock console once and make sure Amazon Nova models are available in your region. Without it, Jingle still answers with its built-in help.

Everything fits in the AWS Free Tier for a group of friends.

### Develop locally against your own AWS sandbox

```bash
npm install
npx ampx sandbox      # deploys a personal backend and writes amplify_outputs.json
npm run dev           # in a second terminal
```

### Tests

```bash
npm test
```

22 tests: valid draws with couples and one-way exclusions, impossible draws with a Hall witness, splice and reroute repairs that change the fewest people, 100 randomised draw-and-drop-four runs, the full service flow including the organiser never seeing matches, Kindness Stocking pledges, Jingle's built-in answers, saved profiles and avatars, points, mailbox letters, the gift wall, reveal day and photo-key validation, and the Good Deeds wall (photo required, cheers counted once).

## Built with

React + Vite, three.js, SVG and CSS animation, the Web Audio API, AWS Amplify Gen 2, AWS CDK, AWS SDK for JavaScript v3, Amplify UI, Vitest.

## Credits and licences

- three.js (MIT), React (MIT), Vite (MIT), AWS Amplify libraries and AWS SDK (Apache 2.0).
- Fonts: Fraunces and Bricolage Grotesque, both SIL Open Font License, self-hosted through Fontsource.
- Background music (`public/music/`), from Pixabay under the [Pixabay Content License](https://pixabay.com/service/license-summary/) (free to use, no attribution required; credited here anyway): "Jazz Christmas Theme" by mickeyscat, "Christmas" by leberch, "Christmas" by tatamusic, "Christmas" by gr0za, "Christmas" by vibehorn, "Christmas Melody" by soulfuljamtracks, "Christmas" by nra-lab, "Christmas" by starostin. Re-encoded at 96 kbps for the web.
- Sound effects (unwrap chime, sleigh bells) are synthesised in code in `src/audio/music.ts`.
- Icons, illustrations and the 3D scene were made for this project.

## License

MIT
