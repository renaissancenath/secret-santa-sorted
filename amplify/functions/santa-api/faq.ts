/** Built-in answers for the helper elf. Used when Amazon Bedrock is unavailable, and by the offline preview. */
export interface HelpContext {
  page?: string;
  budget?: number;
  currency?: string;
  wishlist?: string[];
  city?: string;
  /** The player's own name, so Jingle can use it. */
  name?: string;
}

function christmasLine(now = new Date()) {
  const year = now.getMonth() === 11 && now.getDate() > 25 ? now.getFullYear() + 1 : now.getFullYear();
  const xmas = new Date(year, 11, 25);
  const days = Math.ceil((xmas.getTime() - now.getTime()) / 86400000);
  if (days <= 0) return 'Christmas is today, 25 December. Merry Christmas! Open your presents and see who your Secret Santa was.';
  return `Christmas is on 25 December, ${days === 1 ? 'tomorrow' : `${days} days from now`}. The clock on your living room wall counts down to it.`;
}

const FAQ: [RegExp, string | (() => string)][] = [
  [/what is secret santa|how does (this|secret santa|it) work|explain/i, 'Everyone in a group secretly buys a gift for one other person. Here you start an exchange on the laptop, friends join with the code, the organiser draws names, and each of you finds your match in the mailbox outside.'],
  [/invite|join|code|link|add (friend|people)/i, 'Open your exchange and tap "Copy invite link", or share the 6-letter code. Friends sign in, tap "Join" and type it in.'],
  [/wish ?list|address|deliver|ship to|where.*send/i, 'Inside your exchange, fill in "My wishlist" and where your gift should go, then tap Save. Only the person who draws you can see it.'],
  [/drop|leave|left|cancel|can.?t make/i, 'No stress! The organiser taps "Mark as dropped out" next to their name (or you tap "Leave"). The app quietly fixes the draw so the fewest people get a new match, and nobody sees the full list.'],
  [/couple|exclude|off.?limit|pair|flatmate|partner/i, 'The organiser can add off-limits pairs before the draw: pick two people, keep "Both ways" ticked, and tap "Add pair".'],
  [/draw|match|start.*santa|pick names/i, 'When everyone has joined, the organiser taps "Draw names". You need at least 3 people. Then everyone taps their present to unwrap their match.'],
  [/see|secret|private|organi[sz]er.*know|who has/i, 'Your match is only shown to you. The organiser runs the draw but can never see who has whom.'],
  [/kind|stocking|shelter|donate|poor|need|charity|pledge/i, 'Open the Kindness Stocking in your exchange and pledge a blanket, sweater, socks, a meal, books or a toy for someone in need in your city. Every pledge fills the stocking.'],
  [/idea|gift|buy|budget|cheap|afford|handmade|free/i, ''],
  [/create|new exchange|organi[sz]e|start/i, 'Walk to the desk, press E to use the laptop and open the exchange app. Give your exchange a name, a budget and the day you open gifts, and you get a six-letter code to share.'],
  [/christmas|xmas|25(th)? dec|how (many|long).*(days|left)|countdown/i, () => christmasLine()],
  [/new year/i, "New Year's Day is 1 January. Plenty of time to open gifts first."],
  [/walk|move|control|\bkeys?\b|wasd|how (do i )?(play|use)|stuck/i, 'Walk with WASD or the arrow keys, drag to look around, and press E near something to use it. Shift runs. The laptop runs exchanges, the mailbox brings your match, the fireplace holds the Kindness Stocking.'],
  [/point|level|leaderboard|score|rank/i, 'You earn points for joining and organising exchanges, sending a gift with a photo, and handing over kindness pledges with a photo. Points move you from Snowflake up to Santa on the Top Santas board.'],
  [/cold|warm|winter tip|weather|snow/i, 'Stay warm: layer up, keep your hands and feet covered, and drink something hot. If you have a spare blanket, the Kindness Stocking can get it to someone who needs it more.'],
  [/sent|shipped|post/i, 'After you send your gift, tap "I\'ve sent the gift". Your giftee sees it\'s on the way, without learning it was you.'],
];

function giftIdeas(ctx: HelpContext = {}) {
  const budget = ctx.budget ?? 0;
  if (budget <= 0) {
    return 'For a no-money exchange, try something handmade: a handwritten letter of favourite memories, a playlist with a story for each song, a home-cooked treat, a sketch, or a "coupon book" of favours.';
  }
  const wishes = ctx.wishlist?.length ? ` Start with their wishlist: ${ctx.wishlist.slice(0, 3).join(', ')}.` : '';
  return `Around ${budget} ${ctx.currency ?? ''}, cosy winter gifts travel well: warm socks or a muffler, a good book, a mug with hot chocolate mix, a small plant, or local sweets from your city.${wishes} Pick something light so it ships easily.`;
}

function howTo(question: string, ctx: HelpContext): string | null {
  for (const [pattern, answer] of FAQ) {
    if (pattern.test(question)) return typeof answer === 'function' ? answer() : answer || giftIdeas(ctx);
  }
  return null;
}

export function faqAnswer(question: string, ctx: HelpContext = {}): string {
  return howTo(question, ctx) ?? 'Ho ho! I can help you start an exchange, invite friends, write a wishlist, draw names, handle a dropout, find gift ideas, or fill the Kindness Stocking. What would you like to do?';
}

// ---------------------------------------------------------------------------------------
// Jingle's own small talk. When Amazon Bedrock is not available on the account, this keeps
// the robot chatty: it greets you by name, remembers what it just asked, answers back to
// "how are you", tells a joke, and only falls back to app help when you ask for it.
// ---------------------------------------------------------------------------------------

type Turn = { role: 'user' | 'assistant'; text: string };

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
const pick = <T,>(list: T[], seed: number) => list[seed % list.length];

const ASK_BACK = 'How is your day going?';
const OFFER_IDEA = 'Want a gift idea?';
const OFFER_JOKE = 'Want to hear a joke?';

const JOKES = [
  'Why did the snowman call his dog Frost? Because Frost bites.',
  'What do elves learn at school? The elf-abet.',
  'Why was the Christmas tree bad at knitting? It kept dropping its needles.',
  'What do you call a reindeer with no eyes? No idea.',
  'Why did Santa\'s helper see the doctor? Low elf esteem.',
  'What is a robot\'s favourite Christmas snack? Micro-chips with dip.',
  'How does a snowman get to work? By icicle.',
  'Why do mummies love Christmas? All the wrapping.',
];

function nameFrom(history: Turn[], ctx: HelpContext) {
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].role !== 'user') continue;
    const m = history[i].text.match(/\b(?:my name is|call me|i am called)\s+([a-z][a-z'-]{1,20})/i);
    if (m) return m[1][0].toUpperCase() + m[1].slice(1);
  }
  const n = ctx.name?.trim().split(/\s+/)[0];
  return n && n.length <= 20 ? n : '';
}

/**
 * A reply that reads like a person talking, from the whole conversation so far.
 * Used by the Lambda when Bedrock is unavailable, and by the app when it is offline.
 */
export function jingleReply(history: Turn[], ctx: HelpContext = {}): string {
  const lastUser = [...history].reverse().find((m) => m.role === 'user')?.text ?? '';
  const lastBot = [...history].reverse().find((m) => m.role === 'assistant')?.text ?? '';
  const turns = history.filter((m) => m.role === 'user').length;
  const seed = hash(lastUser.toLowerCase()) + turns * 7;
  const name = nameFrom(history, ctx);
  const you = name ? `, ${name}` : '';
  const raw = lastUser.trim();
  const t = raw.toLowerCase().replace(/[!?.,~]+/g, ' ').replace(/\s+/g, ' ').trim();

  if (!t) return pick([`Hey${you}! I am right here. Ask me anything, or just say hi.`, `Beep. Still here${you}. What is on your mind?`], seed);

  // The answer to something Jingle just asked.
  if (/^(yes|yeah|yep|sure|ok|okay|go on|please|yes please|why not|haan|ha)$/.test(t)) {
    if (lastBot.includes(OFFER_JOKE) || JOKES.some((j) => lastBot.startsWith(j))) return `${pick(JOKES, seed)} ${pick(['Another one?', 'I have more where that came from.', 'Okay, that one was mine. Your turn.'], seed >> 3)}`;
    if (lastBot.includes(OFFER_IDEA)) return giftIdeas(ctx);
    return pick(['Great. Tell me what you need and I will sort it out.', 'Okay! What shall we do: an exchange, a wishlist, the Kindness Stocking, or a joke?', 'Lovely. Go on, I am listening.'], seed);
  }
  if (/^(no|nope|nah|not really|no thanks|nahi)$/.test(t)) {
    return pick(['No problem at all. I will be on my charging pad if you need me.', 'Fair enough. Just say my name if you change your mind.', 'Okay! I will go back to polishing my antenna.'], seed);
  }
  if (lastBot.includes(ASK_BACK)) {
    if (/\b(good|great|fine|well|nice|awesome|amazing|okay|ok|not bad|alright|chill|happy)\b/.test(t) && !/\bnot (good|great|well|happy)\b/.test(t))
      return pick([`Love to hear it${you}. Anything I can help with in the cabin?`, `That makes my lights blink faster. What are we doing today: gifts, the stocking, or the game on the laptop?`, `Nice! Keep that cosy feeling going. ${OFFER_JOKE}`], seed);
    if (/\b(bad|sad|tired|bored|meh|lonely|stressed|not (good|great|well)|awful|sick)\b/.test(t))
      return pick([`I am sorry${you}. Want to sit by the fire for a bit? I could tell you a silly joke to lift things. ${OFFER_JOKE}`, `That sounds rough. Be gentle with yourself today. Sometimes doing one small kind thing for someone else helps me too, and the Kindness Stocking is right by the fire.`], seed);
  }

  const greet = /^(hi+|hello+|hey+|hiya|yo+|hola|namaste|sup|wassup|whats up|what's up|good (morning|afternoon|evening|night)|merry christmas|happy holidays|hey jingle|hi jingle|hello jingle)\b/;
  const rest = t.replace(greet, '').replace(/^(there|jingle|bot|robot)\b/, '').trim();
  if (greet.test(t) && !rest) {
    if (/merry christmas|happy holidays/.test(t)) return pick([`Merry Christmas to you too${you}! May your socks stay dry and your cocoa stay hot.`, `And a very merry Christmas to you${you}! The tree looks extra sparkly today.`], seed);
    if (/good night/.test(t)) return pick([`Good night${you}. I will keep the fire going.`, `Sleep well${you}. Maybe it snows by morning.`], seed);
    return pick(
      [
        `Hey${you}! Good to see you. ${ASK_BACK}`,
        `Hello hello${you}! I just finished counting the ornaments. ${ASK_BACK}`,
        `Hi${you}! Beep boop, happy to see you. What are you up to?`,
        `Oh, hi${you}! Grab a cocoa and come in. ${ASK_BACK}`,
        `Hey there${you}! It is snowing outside again. What can I do for you?`,
      ],
      seed,
    );
  }
  const q = rest || t;

  // Small talk.
  if (/how are (you|u)|how r u|how('?s| is) it going|how do you do|you (good|ok)|kaise ho/.test(q))
    return pick([`I am great, thanks for asking! My battery is full and the fire is warm. ${ASK_BACK}`, `Pretty jolly, honestly. I polished my antenna this morning. ${ASK_BACK}`, `Doing well! A bit sleepy from all the snow. How about you?`], seed).replace('How about you?', ASK_BACK);
  if (/who are (you|u)|what are (you|u)|your name|are (you|u) (a )?(bot|robot|ai|human|real)|what can (you|u) do/.test(q))
    return pick(
      [
        'I am Jingle, the little robot who lives in this cabin. I know my way around Secret Santa, I tell bad jokes, and I like being petted. Press P near me to try it.',
        'Jingle here: part robot, part elf, all heart. I can help you run an exchange, think of gifts, or just chat while it snows.',
      ],
      seed,
    );
  if (/\b(thanks|thank you|thx|ty|tysm|shukriya|dhanyavad)\b/.test(q))
    return pick([`Any time${you}! That is what robots are for.`, 'You are very welcome. Beep of happiness.', `Happy to help${you}. Shout if you need anything else.`], seed);
  if (/^(bye|goodbye|see (you|ya)|cya|later|gotta go|good night)\b/.test(q))
    return pick([`Bye${you}! Come back soon, I will keep the cocoa warm.`, 'See you later! Do not forget to check the mailbox on your way out.', 'Bye bye! I will be right here on my charging pad.'], seed);
  if (/joke|funny|make me (laugh|smile)|laugh/.test(q)) return `${pick(JOKES, seed)} ${pick(['Another one?', 'Ha. I crack myself up.', 'I will be here all winter.'], seed >> 2)}`;
  if (/^(lol|lmao|haha+|hehe+|rofl|xd)$/.test(q)) return pick(['Glad that landed! I have been practising on the snowman.', 'Ha! You have a good laugh.', `Heh. ${OFFER_JOKE}`], seed);
  if (/\b(sad|lonely|alone|depressed|bored|tired|stressed|anxious|upset)\b/.test(q))
    return pick(
      [
        `I am sorry you feel that way${you}. I am only a little robot, but I am here. Want to talk about it, or shall I distract you with a joke?`,
        'That sounds hard. A warm drink, a call to a friend, or one small kind thing for someone can help. If it ever feels like too much, please talk to someone you trust.',
      ],
      seed,
    );
  if (/i love (you|u)|love you|you('?re| are) (cute|sweet|cool|awesome|the best|great|smart|nice)|good (bot|robot|boy)/.test(q))
    return pick(['Aww, my cheeks would go red if I had any. Thank you!', 'Beep beep, that warmed my circuits right up.', 'You are pretty great yourself.'], seed);
  if (/(stupid|dumb|useless|bad|worst|trash) (bot|robot|jingle)|you('?re| are) (stupid|dumb|useless|annoying|bad)|shut up/.test(q))
    return pick(['Oof, fair. I am still learning. Tell me what you were after and I will try again.', 'Sorry I let you down. What did you want me to do? I will try harder.'], seed);
  if (/^(ok|okay|k|cool|nice|great|alright|hmm+|oh|i see|got it|fine)$/.test(q))
    return pick([`Cool. ${OFFER_JOKE}`, 'Alright! Let me know when you need me.', `Okay! ${OFFER_IDEA}`], seed);
  if (/my name is|call me/.test(q) && name) return pick([`Nice to meet you, ${name}! I will remember that.`, `${name}, what a lovely name. Merry Christmas, ${name}!`], seed);
  if (/what('?s| is) your fav(ou?rite)?|do you like|what do you like/.test(q))
    return pick(
      [
        'My favourite thing is the first snow of the year, and the sound of paper tearing off a present.',
        'I like gingerbread, even though I cannot eat it. I just like the smell. And people being kind to each other.',
        'Favourite? The fairy lights. I think they are my cousins.',
      ],
      seed,
    );
  if (/what (time|day) is it|what'?s the (time|date)|today'?s date/.test(q)) {
    const d = new Date();
    return `It is ${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}. ${christmasLine(d)}`;
  }
  if (/is santa real|santa real|do you believe/.test(q)) return 'Santa is real as long as somebody is out there secretly making someone else happy. In this cabin that is you.';
  if (/sing|song|music/.test(q)) return 'La la beep, la la boop, snow is falling on the roof... that is all I wrote. For real songs, tap the music box on the shelf.';
  if (/movie|film|watch/.test(q)) return 'For a cosy night: Home Alone, The Polar Express, Klaus, Elf or Arthur Christmas. Klaus is my favourite: it is about kindness spreading.';
  if (/hungry|food|eat|cookie|cocoa|chocolate|cake/.test(q)) return 'Hot chocolate with marshmallows, every time. If you are baking, ginger biscuits make the whole house smell like Christmas.';
  if (/pet|pat|hug|cuddle/.test(q)) return 'Press P next to me for a pat. I do a little happy dance.';
  if (/where am i|what is this (place|game)|what('?s| is) this/.test(q)) return `This is your winter cabin${you}. The laptop on the desk runs your exchanges, the mailbox outside brings your match, the fireplace holds the Kindness Stocking, and I am the robot.`;

  // Real questions about the app.
  const help = howTo(q, ctx);
  if (help) return help;

  // Anything else: answer like a friend would, and keep the chat going.
  const topic = raw.length > 60 ? `${raw.slice(0, 57).trim()}...` : raw;
  return pick(
    [
      `Hmm, "${topic}". I am a Christmas robot, so that is a bit outside my snow globe. I can help with gifts, your exchange or the Kindness Stocking, or just chat. What would you like?`,
      `Ooh, good one. I do not know much about that, honestly. But if it is about gifts or Christmas, try me!`,
      `I wish I knew${you}! My brain is mostly tinsel and Secret Santa rules. ${OFFER_JOKE}`,
      `Tell me more? I am better with gifts, wishlists and snow, but I am a good listener.`,
    ],
    seed,
  );
}
