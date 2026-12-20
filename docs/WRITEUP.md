# Secret Santa, Sorted: submission writeup

**Repo:** https://github.com/renaissancenath/secret-santa-sorted
**Live app:** _add your amplifyapp.com link_
**Demo video:** _add your YouTube link_

## The problem

Friends who used to live in one hostel or office now live in five cities, but they still want a Christmas Secret Santa. Running it over a group chat goes wrong in three predictable ways. A random name picker doesn't know that two people are a couple and shouldn't draw each other. Whoever runs the draw sees every match, so the organiser gets no surprise. And when someone drops out a week before Christmas, the organiser has to either redraw for everyone, ruining shopping that's already done, or open the full list and patch it by hand.

## What we built

Secret Santa, Sorted is a web app for one winter moment: the organiser setting up the exchange, and everyone else finding out who they're buying for.

- The organiser creates an exchange with a budget per gift, a currency and the day gifts are opened, and shares a 6-letter invite code.
- Friends sign in, join, and write a private wishlist plus where their gift should go. Only the person who draws them can read it.
- The organiser marks off-limits pairs (couples, flatmates, last year's pair) and draws names. Each person taps a present to unwrap their match: name, city, budget, wishlist and delivery note.
- When someone drops out, the organiser marks it and the server repairs the draw. Only the fewest possible people get a "you have a new match" note, everyone else keeps theirs, and nobody, the organiser included, ever sees who has whom.
- Givers can mark "I've sent the gift", and the receiver sees that their gift is on its way without learning who sent it.

### The hard part

A Secret Santa draw is a perfect matching in a bipartite graph of givers and receivers, with self-pairs and excluded pairs removed. We use Kuhn's augmenting-path algorithm on a randomly shuffled graph, so the draw is unpredictable but always valid. Because the algorithm is exact, when it fails we know no valid draw exists, and the people visited by the failed search form a Hall's-theorem witness: a group of k people who can only give to k − 1 people between them. The organiser sees those names instead of "something went wrong".

For a late dropout, the giver who lost their receiver is spliced onto the dropout's receiver when that's allowed (one person changes). When it isn't, a breadth-first search finds the shortest augmenting path through the existing matching, so only the people on that path change, which is the minimum possible. A full redraw happens only when no repair exists. All of this runs inside the Lambda, against data only the Lambda can read.

The engine is covered by 16 unit tests, including 100 randomised runs that draw 12 people with three couples and then drop four of them one by one, checking validity and minimal change after every step.

## Where AWS fits

The whole backend is defined in TypeScript with AWS Amplify Gen 2 and deployed with AWS CDK.

- **AWS Amplify Hosting** builds the backend and the React app from the GitHub repo on every push and serves the site.
- **Amazon Cognito** handles sign-up, email verification and sign-in. Each person's Cognito user id is who they are in every exchange.
- **Amazon API Gateway** exposes a REST API where every route sits behind a Cognito user pool authorizer, so the server always knows who is asking and never trusts an id sent by the browser.
- **AWS Lambda** (Node.js 22) runs the draw engine and the privacy rules: what each person may see, who can draw, who can remove whom, and the dropout repair.
- **Amazon DynamoDB** stores everything in one on-demand table (groups, members, wishlists, exclusions, assignments, invite codes). Assignments are only ever read by the Lambda's IAM role.

It fits in the AWS Free Tier for groups of friends: on-demand DynamoDB, a few Lambda invocations per person, and Cognito's free monthly active users.

## AI tools used

Claude Code (Claude Opus 5.5) as a pair programmer for the draw engine, the Amplify backend, the React UI, the tests and these docs.
