# Demo video script (target 2:50, hard limit 3:00)

**Before recording**
- Deploy on Amplify and check Jingle answers on the live site.
- Have accounts ready. Gmail "plus" addresses each count as a new user (you+arjun@gmail.com) and all land in your inbox. Use one normal window for the organiser (Riya) and incognito windows for friends.
- Pre-create the exchange with 4 friends joined and wishlists written, so you only record the interesting parts. Keep one more friend to join on camera.
- Turn the music on with the button in the bottom-left; it makes the video feel festive. Keep it quiet under your voice.
- Open these AWS console tabs: Amplify app, Cognito user pool → Users, API Gateway → secret-santa-sorted → Authorizers, Lambda → santa-api, DynamoDB → Explore items, Bedrock → Model catalog (Amazon Nova Lite).

| Time | Screen | Say |
| --- | --- | --- |
| 0:00–0:15 | Intro curtain: "It's time." Click "Come in, with music". Scroll the landing slowly so the valley and snow come alive. | "My hostel friends now live in five cities, but we still do Secret Santa every December. Over chat it breaks three ways: couples draw each other, the organiser sees every match, and a dropout means redrawing. This is Secret Santa, Sorted." |
| 0:15–0:30 | Landing: the five ornaments, then the postcard where one arrow moves. | "Five steps. And the tricky bit: when someone drops out, one arrow moves and nobody sees the list." |
| 0:30–0:45 | Signed in: "Start an exchange", pick ₹500, show the Handmade option and the Kindness Stocking toggle, create, copy the invite stamp. | "Pick a budget, or zero for handmade gifts so nobody's left out. Hang a Kindness Stocking for a shelter. Share one code." |
| 0:45–1:00 | Friend window: join with the code, write the letter to Santa and an address. | "Friends join and write a letter to Santa. Only whoever draws them can read it." |
| 1:00–1:20 | Organiser: add Arjun ⇄ Meera, Draw. | "Arjun and Meera are a couple, so they're kept apart. Draw. Everyone matched, and even I can't see who has whom." |
| 1:20–1:40 | Friend window: tap the present, confetti and chime, the Dear Santa letter. Click "Ask Jingle for ideas". | "Unwrap. Here's who I'm buying for, their wishlist and where to send it. Stuck on an idea? Jingle, our helper elf on Amazon Bedrock, suggests gifts within the budget." |
| 1:40–1:55 | Organiser: "Can't make it" on Kabir, green notice. Friend window: "Plans changed. You have a new match." | "Kabir can't make it. One tap. Only one person gets a new match, and nobody saw the list." |
| 1:55–2:05 | Kindness Stocking: pledge 2 blankets, stocking fills. | "And everyone can pledge blankets, meals or books for people in their own city." |
| 2:05–2:45 | AWS console: Amplify app (deployed from GitHub) → Cognito users → API Gateway Cognito authorizer → Lambda santa-api code (draw.ts) → DynamoDB items with ASSIGN# and PLEDGE# rows → Bedrock Nova Lite. | "Amplify builds and hosts it from GitHub. Cognito signs everyone in, and API Gateway checks every request against it. One Lambda runs the matching: Kuhn's algorithm for the draw, and a shortest augmenting path so a dropout changes the fewest matches. DynamoDB stores it all in one table, and only the Lambda can read the assignments. Jingle runs on Amazon Bedrock with Nova Lite." |
| 2:45–2:55 | Back to the app with snow and music. | "Secret Santa, Sorted. A fair draw, real surprises, and a little warmth for someone who needs it." |

**Checks before uploading:** under 3:00, AWS console clearly visible, upload to YouTube as public or unlisted, open the link in a signed-out browser.
