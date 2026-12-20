# Demo video script (target 2:50, hard limit 3:00)

**Before recording**
- Deploy on Amplify and check Jingle answers on the live site.
- Have accounts ready. Gmail "plus" addresses each count as a new user (you+arjun@gmail.com) and all land in your inbox. Use one normal window for the organiser (Riya) and incognito windows for friends.
- Pre-create the exchange with 4 friends joined, avatars dressed and wishlists written, so you only record the interesting parts. Keep one more friend to join on camera.
- The music starts when you open the present; click the music box in the room to turn it off or on. Keep it quiet under your voice.
- Open these AWS console tabs: Amplify app, Cognito user pool → Users, API Gateway → secret-santa-sorted → Authorizers, Lambda → santa-api, DynamoDB → Explore items, S3 → the santaProofs bucket, Bedrock → Model catalog (Amazon Nova Lite).

| Time | Screen | Say |
| --- | --- | --- |
| 0:00–0:12 | The present rattles in the snow. Click it: the lid flies off, light pours out, the title zooms in, music starts. | "My hostel friends live in five cities, but we still do Secret Santa every December. Over chat it breaks: couples draw each other, the organiser sees every match, and dropouts mean redrawing. This is Secret Santa, Sorted." |
| 0:12–0:30 | Sign in, you're standing in the 3D log cabin: MERRY CHRISTMAS bunting, tree, fire, Jingle floating by. Walk with WASD, press P near Jingle to pet him (hearts), click the clock to show the Christmas countdown, glance out of the window at cars passing. | "Instead of menus you get a little cottage you actually walk around, and it remembers you. Every exchange you're in puts a present under the tree." |
| 0:30–0:45 | Walk to the desk and open the laptop (E). SantaOS desktop: click Santa Desk, "Start a new exchange": ₹500, show Handmade and the Kindness Stocking, create. Copy the invite stamp. | "Sit at the desk to start an exchange. Pick a budget, or zero for handmade gifts so nobody's left out. Share one code." |
| 0:45–0:55 | Friend window: Front door, join with the code, write the letter to Santa. | "Friends come in through the front door and write a letter to Santa. Only whoever draws them can read it." |
| 0:55–1:10 | Organiser at the desk: add Arjun ⇄ Meera, Draw. | "Arjun and Meera are a couple, so they're kept apart. Draw. Everyone matched, and even I can't see who has whom." |
| 1:10–1:30 | Friend window: a bell rings. Walk out the front door onto the snowy street (cars, shops) to the mailbox (flag up), press E. Open the letter, unwrap the present, chime and confetti. "Ask Jingle for ideas". | "Mail's here. Unwrap, and that's who I'm buying for. Stuck? Tap Jingle, the robot, who runs on Amazon Bedrock and suggests gifts within the budget." |
| 1:30–1:45 | Mailbox → "Send a gift": attach a photo of the parcel, send. Points toast. Notice board → Gift wall polaroid, then Top Santas. | "Sent it? Snap a photo as proof. It goes to Amazon S3, my giftee sees it, still without knowing it's me, and it lands on the gift wall. Points move me up the Top Santas board." |
| 1:45–1:57 | Organiser: "Can't make it" on Kabir. Friend window: mailbox letter "Your match changed". | "Kabir drops out. Only one person gets a new match, and nobody saw the list." |
| 1:57–2:05 | Fireplace: promise 2 blankets, then "Add handover photo". Laptop → Good Deeds: a post with a photo. | "At the fireplace, promise blankets for your city. It only counts once you add a photo of the handover, so nobody can fake it. On the Good Deeds wall every post needs a photo too." |
| 2:05–2:45 | AWS console: Amplify app (from GitHub) → Cognito users → API Gateway authorizer → Lambda santa-api (draw.ts) → DynamoDB items (ASSIGN#, PROFILE, BOARD, POST#) → S3 bucket proofs/ → Bedrock Nova Lite. | "Amplify builds and hosts it from GitHub. Cognito signs everyone in and API Gateway checks every request. One Lambda runs the matching: Kuhn's algorithm for the draw, and a shortest augmenting path so a dropout changes the fewest matches. DynamoDB holds exchanges, profiles and the leaderboard, S3 holds the gift photos, and Jingle runs on Bedrock." |
| 2:45–2:55 | Walk outside: the cabin, smoking chimney, northern lights, snow falling. | "Secret Santa, Sorted. A fair draw, real surprises, and a little warmth for someone who needs it." |

**Checks before uploading:** under 3:00, AWS console clearly visible, upload to YouTube as public or unlisted, open the link in a signed-out browser.
