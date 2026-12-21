<div align="center">

# Secret Santa, Sorted

**A cozy 3D Christmas game that runs your Secret Santa for friends in different cities.**

[![CI](https://github.com/renaissancenath/secret-santa-sorted/actions/workflows/ci.yml/badge.svg)](https://github.com/renaissancenath/secret-santa-sorted/actions/workflows/ci.yml)
![AWS Amplify](https://img.shields.io/badge/AWS-Amplify-FF9900?logo=awsamplify&logoColor=white)
![Amazon Cognito](https://img.shields.io/badge/Amazon-Cognito-DD344C?logo=amazonaws&logoColor=white)
![AWS Lambda](https://img.shields.io/badge/AWS-Lambda-FF9900?logo=awslambda&logoColor=white)
![Amazon DynamoDB](https://img.shields.io/badge/Amazon-DynamoDB-4053D6?logo=amazondynamodb&logoColor=white)
![Amazon S3](https://img.shields.io/badge/Amazon-S3-569A31?logo=amazons3&logoColor=white)
![Amazon Bedrock](https://img.shields.io/badge/Amazon-Bedrock-01A88D?logo=amazonaws&logoColor=white)
![three.js](https://img.shields.io/badge/three.js-3D-000000?logo=threedotjs&logoColor=white)

**Play it live: [main.d2yazgetshc7fu.amplifyapp.com](https://main.d2yazgetshc7fu.amplifyapp.com)** · **Watch the demo: [youtu.be/roM3gi0zPgQ](https://youtu.be/roM3gi0zPgQ)**

Hosted on AWS Amplify in the Mumbai region (ap-south-1). Built for WeMakeDevs x AWS **Winter Hacks**, December 2026.

![Inside the cabin](docs/screenshots/home.png)

</div>

## Why we built it

Our hostel friends live in five cities now, but we still do Secret Santa every December. Over a group chat it always breaks the same way:

- Two people who are a couple draw each other.
- Whoever runs the draw sees every match, so the organiser gets no surprise.
- Someone drops out a week before Christmas and everyone has to redraw.

So we made a little home you walk around in, and it quietly handles all of that for you.

## Take a look

| Click the present to begin | Your cabin from outside |
| :---: | :---: |
| ![](docs/screenshots/intro.png) | ![](docs/screenshots/cabin.png) |
| **SantaOS on the laptop** | **Ask anything in the Sleigh Browser** |
| ![](docs/screenshots/desktop.png) | ![](docs/screenshots/laptop.png) |
| **The real window, cars going by** | **Countdown to Christmas morning** |
| ![](docs/screenshots/window.png) | ![](docs/screenshots/sofa.png) |
| **Your match arrives in the mailbox** | **Top Santas** |
| ![](docs/screenshots/mailbox.png) | ![](docs/screenshots/leaderboard.png) |

## What you can do

- **Walk around your own log cabin** with WASD, the arrow keys or a touch joystick. Press E to use things.
- **Start an exchange on the laptop.** Set a budget (or zero, for handmade gifts), pick the day, share a six-letter code.
- **Write a letter to Santa.** Your wishlist and address are seen only by whoever draws you. Not even the organiser can read them.
- **Mark off-limits pairs and draw.** Couples, flatmates, last year's pair: they never get each other.
- **Get your match by mail.** Walk out the front door to the mailbox, open the letter, unwrap the present.
- **Send your gift with a photo.** Your friend sees the parcel photo without finding out it was you.
- **Drop out late without drama.** The fewest possible people get a new match, and nobody ever sees the list.
- **Do some good, together with everyone who plays.** One worldwide Kindness Stocking over the fireplace: hand a blanket or a meal to a shelter, add the photo, and it shows up for every player with your city. Each handover is also posted on the Good Deeds wall on the laptop, so the two always match. Tap any photo to see it full size. Nothing goes up without a photo, and you can like, comment, report or delete. The "Done for me" tab shows what others did for you.
- **See every gift on one wall.** Gifts sent with a photo from every exchange appear on a worldwide gift wall. The sender stays "A Secret Santa" until reveal day.
- **Climb the world rankings.** Top Santas, the kindest players and the warmest cities, across everyone who plays.
- **Chat with Jingle,** the little robot floating around your home. He runs on Amazon Bedrock, makes small talk and bad jokes when Bedrock isn't available, and likes being petted.

## Who it's for

Friends, cousins, hostel batches and office teams who are spread across cities and still want a Secret Santa in December. Anyone who has signed up can play it in a browser, on a laptop or a phone. The kindness side is there because winter is hard for a lot of people: a gift exchange is a good excuse to also drop a blanket at a shelter.

## The clever bit

A Secret Santa draw is a perfect matching in a graph of givers and receivers. We use Kuhn's algorithm, so if no valid draw exists we can tell you exactly who is boxed in. When someone drops out, a shortest augmenting path changes the fewest matches possible. All of it runs in one Lambda, and the matches never leave the server.

Code: [`draw.ts`](amplify/functions/santa-api/draw.ts). Tests: [`tests/`](tests).

## Privacy rules in Cedar

Who can read a wishlist isn't a scattered set of `if` statements. It's four short [Cedar](https://www.cedarpolicy.com) policies in [`policies.ts`](amplify/functions/santa-api/policies.ts), deployed to Amazon Verified Permissions. You can read your own letter, your Secret Santa can read it after the draw, someone who dropped out can't read anyone's, and the full list of who drew whom opens on exchange day. There is no rule for the organiser, so running the draw gives you no peek. The Lambda asks Verified Permissions before it hands out a letter, and treats any error as a no. The tests run the same policy text through the Cedar engine locally.

## How it runs on AWS

```mermaid
flowchart LR
  U[Browser] --> H[AWS Amplify Hosting]
  U --> C[Amazon Cognito]
  U --> G[Amazon API Gateway]
  G --> L[AWS Lambda<br/>draw engine]
  L --> D[(Amazon DynamoDB)]
  L --> B[Amazon Bedrock<br/>Jingle]
  L --> V[Amazon Verified Permissions<br/>Cedar policies]
  U --> S[(Amazon S3<br/>gift photos)]
```

| Service | What it does here |
| --- | --- |
| AWS Amplify | Builds and hosts the app from GitHub on every push (CI/CD) |
| Amazon Cognito | Sign-up and sign-in with email |
| Amazon API Gateway | The API, with every exchange route behind a Cognito check |
| AWS Lambda | The draw, dropout repair and privacy rules |
| Amazon DynamoDB | Exchanges, wishlists, matches, profiles and points |
| Amazon S3 | Gift photos and good-deed photos |
| Amazon Bedrock | Jingle the robot helper (Amazon Nova Lite), with built-in answers when Bedrock isn't available on the account |
| Amazon Verified Permissions | Cedar policies decide who may read a letter to Santa or see the full list of matches |

GitHub Actions also typechecks, tests and builds every push.

## Tech stack

| Layer | What we used |
| --- | --- |
| Frontend | React 19, TypeScript, Vite |
| 3D world | three.js, with CSS3DRenderer for the real screens inside the cabin (laptop, mailbox, mirror, notice board) |
| Look and sound | Hand-written CSS, Fraunces and Bricolage Grotesque fonts, Web Audio chimes, a looping Christmas playlist |
| Hosting and CI/CD | AWS Amplify Gen 2, deploying from GitHub on every push |
| Infrastructure as code | AWS CDK, inside `amplify/backend.ts` |
| Auth | Amazon Cognito (email sign-up and sign-in) |
| API | Amazon API Gateway (REST) with a Cognito authorizer |
| Compute | AWS Lambda on Node.js 22: the draw engine, dropout repair, points, likes and comments |
| Database | Amazon DynamoDB, single-table design |
| Files | Amazon S3 for gift, handover and good-deed photos |
| Permissions | Cedar policies on Amazon Verified Permissions |
| AI helper | Amazon Bedrock (Amazon Nova Lite), with built-in replies as a fallback |
| Tests | Vitest (43 tests), with the Cedar engine (cedar-wasm) running the same policies locally |
| CI | GitHub Actions: typecheck, tests and build |

## Run it yourself

**Live:** https://main.d2yazgetshc7fu.amplifyapp.com. Sign up with your email, start an exchange on the laptop and share the code with a friend.

**Your own copy on AWS:** in the Amplify console choose *Create new app*, then *GitHub*, pick this repo and `main`, let it create a service role, and click *Save and deploy*. Amplify builds the backend (Cognito, API Gateway, Lambda, DynamoDB, S3) and the site in one go. For Jingle's AI answers, enable Amazon Nova Lite in the Bedrock console.

**Locally:**

```bash
npm install
npx ampx sandbox   # your own backend
npm run dev
npm test           # 43 tests
```

## How it came together

Everything was built during Winter Hacks, from the draw engine and its tests on the first commit to the 3D cabin, the social features and the Cedar policies. The [commit history](https://github.com/renaissancenath/secret-santa-sorted/commits/main) shows each step, and every push to `main` was deployed by Amplify.

## Credits

- Music: eight Christmas tracks from Pixabay ([Pixabay Content License](https://pixabay.com/service/license-summary/)) by mickeyscat, leberch, tatamusic, gr0za, vibehorn, soulfuljamtracks, nra-lab and starostin.
- Fonts: Fraunces and Bricolage Grotesque (SIL Open Font License).
- Libraries: three.js, React, Vite (MIT); AWS Amplify and AWS SDK (Apache 2.0).
- The 3D world, icons and sounds were made for this project.

MIT License
