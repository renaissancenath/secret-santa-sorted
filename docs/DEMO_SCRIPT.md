# Demo video script (target 2:45, hard limit 3:00)

**Before recording**
- Deploy on Amplify and have 4 accounts ready. Gmail "plus" addresses each count as a new Cognito user (for example you+arjun@gmail.com) and all land in your inbox.
- Use one normal window as the organiser (Riya, Pune) and an incognito window per friend, or sign out and in between scenes.
- Pre-create the exchange and have 3 friends already joined with wishlists, so the recording only shows the interesting parts. Keep one friend (Kabir) to join on camera.
- Open these AWS console tabs: Amplify app overview, Cognito user pool → Users, Lambda → santa-api, DynamoDB → Explore items on the Santa table, API Gateway → secret-santa-sorted → Authorizers.

| Time | Screen | Say |
| --- | --- | --- |
| 0:00–0:15 | Sign-in page with snow | "My hostel friends live in five cities now, but we still do Secret Santa every December. Over WhatsApp it breaks three ways: couples draw each other, the organiser sees every match, and when someone drops out we have to redraw. This is Secret Santa, Sorted." |
| 0:15–0:35 | Organiser: create exchange, ₹800 budget, Dec 25, copy invite link | "I start an exchange, set an ₹800 budget and the day we open gifts, and share a six-letter code." |
| 0:35–0:50 | Friend window: join with code, add wishlist and delivery address | "Kabir joins from Mumbai and writes a wishlist and where to send his gift. That's private. Only whoever draws him will see it." |
| 0:50–1:15 | Organiser: add Arjun ⇄ Meera, then (optional) add too many exclusions and click Draw to show the named error, remove one, Draw | "Arjun and Meera are a couple, so they're off-limits. If I make the rules impossible, it tells me exactly who's boxed in. Fixed. Draw. Five people matched, and even I can't see who has whom." |
| 1:15–1:40 | Meera's window: tap the present, reveal, wishlist, address, "I've sent the gift" | "Each person unwraps their own match: name, city, budget, wishlist and address." |
| 1:40–2:05 | Organiser: mark Kabir dropped out → green banner. Switch to the affected friend → "You have a new match!" | "It's the 20th and Kabir can't make it. One click. The server finds the smallest fix: here only one person gets a new match, everyone else keeps their shopping, and nobody saw the list." |
| 2:05–2:40 | AWS console: Amplify app (build + URL) → Cognito users → API Gateway Cognito authorizer → Lambda santa-api code → DynamoDB items showing ASSIGN# rows | "It runs on AWS. Amplify builds and hosts it straight from GitHub. Cognito signs everyone in. API Gateway checks every request against Cognito. One Lambda runs the matching: Kuhn's algorithm for the draw, and a shortest augmenting path for dropouts so the fewest people change. DynamoDB stores it all in one table, and the assignment rows are only readable by the Lambda." |
| 2:40–2:55 | Terminal: `npm test` passing, or back to the app | "Sixteen tests cover the draw and repair, including a hundred random draws with dropouts. Secret Santa, Sorted: a fair draw, real surprises, and no drama when plans change." |

**Checks before uploading:** under 3:00, AWS console clearly visible, upload to YouTube as public or unlisted, and open the link in a signed-out browser.
