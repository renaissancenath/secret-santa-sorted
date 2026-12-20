/**
 * "Jingle", the in-app helper elf. Answers how-to questions and suggests gift ideas
 * within the budget, using Amazon Bedrock (Amazon Nova) through the Converse API.
 * If Bedrock is not reachable, it falls back to built-in answers so help always works.
 */
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';

export interface HelpRequest {
  messages: { role: 'user' | 'assistant'; text: string }[];
  context?: { page?: string; budget?: number; currency?: string; wishlist?: string[]; city?: string };
}

const SYSTEM = `You are Jingle, a cheerful helper elf inside the web app "Secret Santa, Sorted".
Answer in 1-4 short sentences, warm and simple, at most one emoji. Use plain words, no markdown headings.
What the app does and how to use it:
- Start an exchange: on the home page pick "Start", give it a name, a budget per gift (0 means handmade gifts only), and the day gifts are opened. You get a 6-letter invite code and a link to share.
- Join: friends sign in with email, tap "Join", and type the code (or open the invite link).
- Wishlist: inside an exchange, write up to 15 wishes and where your gift should be sent. Only the person who draws you can see it. Not even the organiser.
- Off-limits pairs: the organiser can stop couples or flatmates from drawing each other, one way or both ways.
- Draw: the organiser taps "Draw names". Everyone gets one person, never themselves or an off-limits pair. If the rules make it impossible, the app names the people who are boxed in so the organiser can remove a pair.
- Unwrap: tap the present to see who you are buying for, their city, wishlist and address.
- Dropouts: if someone leaves after the draw, the organiser taps "Mark as dropped out" (or the person taps "Leave"). The app fixes the draw so the fewest people get a new match. Those people see "You have a new match". Nobody ever sees the full list.
- "I've sent the gift" tells your giftee their gift is on the way without saying who sent it.
- Kindness Stocking: each exchange can collect pledges of winter essentials (blankets, sweaters, socks, meals, books, toys) for a shelter or someone in need in each person's city. The stocking fills up as people pledge.
- Joining closes after the draw. The organiser cannot leave their own exchange.
Gift ideas: always respect the budget and currency given. For a budget of 0, suggest handmade or gift-of-time ideas. Suggest thoughtful, affordable ideas, and gifts that can be shipped to another city.
If asked something unrelated, gently bring it back to Secret Santa, winter, or kindness. Never ask for passwords or payment details.`;

const client = new BedrockRuntimeClient({});

function modelId(): string {
  if (process.env.BEDROCK_MODEL_ID) return process.env.BEDROCK_MODEL_ID;
  const region = process.env.AWS_REGION ?? 'us-east-1';
  const prefix = region.startsWith('eu') ? 'eu' : region.startsWith('ap') ? 'apac' : 'us';
  return `${prefix}.amazon.nova-lite-v1:0`;
}

export async function answerHelp(req: HelpRequest): Promise<{ reply: string; source: 'bedrock' | 'faq' }> {
  const messages = (Array.isArray(req?.messages) ? req.messages : [])
    .filter((m) => m && typeof m.text === 'string' && m.text.trim())
    .slice(-8)
    .map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', text: m.text.slice(0, 600) }) as const);
  // Converse needs the conversation to start with a user turn.
  while (messages.length && messages[0].role !== 'user') messages.shift();
  if (!messages.length) return { reply: faqAnswer(''), source: 'faq' };

  const ctx = req.context ?? {};
  const contextLine = [
    ctx.page && `The user is on the ${ctx.page} screen.`,
    typeof ctx.budget === 'number' && `Gift budget: ${ctx.budget} ${ctx.currency ?? ''}.`,
    ctx.city && `Their giftee lives in ${String(ctx.city).slice(0, 60)}.`,
    Array.isArray(ctx.wishlist) && ctx.wishlist.length && `Giftee's wishlist: ${ctx.wishlist.slice(0, 15).join('; ').slice(0, 800)}.`,
  ]
    .filter(Boolean)
    .join(' ');

  try {
    const out = await client.send(
      new ConverseCommand({
        modelId: modelId(),
        system: [{ text: SYSTEM + (contextLine ? `\nContext: ${contextLine}` : '') }],
        messages: messages.map((m) => ({ role: m.role, content: [{ text: m.text }] })),
        inferenceConfig: { maxTokens: 300, temperature: 0.6 },
      }),
    );
    const text = out.output?.message?.content?.map((c) => c.text ?? '').join('').trim();
    if (text) return { reply: text, source: 'bedrock' };
  } catch (err) {
    console.warn('Bedrock unavailable, using built-in answers', (err as Error).name);
  }
  return { reply: faqAnswer(messages[messages.length - 1].text, ctx), source: 'faq' };
}

const FAQ: [RegExp, string][] = [
  [/invite|join|code|link|add (friend|people)/i, 'Open your exchange and tap "Copy invite link", or share the 6-letter code. Friends sign in, tap "Join" and type it in. 💌'],
  [/wish ?list|address|deliver|ship to|where.*send/i, 'Inside your exchange, fill in "My wishlist" and where your gift should go, then tap Save. Only the person who draws you can see it.'],
  [/drop|leave|left|cancel|can.?t make/i, 'No stress! The organiser taps "Mark as dropped out" next to their name (or you tap "Leave"). The app quietly fixes the draw so the fewest people get a new match, and nobody sees the full list.'],
  [/couple|exclude|off.?limit|pair|flatmate|partner/i, 'The organiser can add off-limits pairs before the draw: pick two people, keep "Both ways" ticked, and tap "Add pair".'],
  [/draw|match|start.*santa|pick names/i, 'When everyone has joined, the organiser taps "Draw names". You need at least 3 people. Then everyone taps their present to unwrap their match. 🎁'],
  [/see|secret|private|organi[sz]er.*know|who has/i, 'Your match is only shown to you. The organiser runs the draw but can never see who has whom.'],
  [/kind|stocking|shelter|donate|poor|need|charity|pledge/i, 'Open the Kindness Stocking in your exchange and pledge a blanket, sweater, socks, a meal, books or a toy for someone in need in your city. Every pledge fills the stocking. 🧦'],
  [/idea|gift|buy|budget|cheap|afford|handmade|free/i, ''],
  [/create|new exchange|organi[sz]e|start/i, 'On the home page tap "Start", give your exchange a name, a budget and the day you open gifts. You get an invite code to share. 🎄'],
  [/sent|shipped|post/i, 'After you send your gift, tap "I\'ve sent the gift". Your giftee sees it\'s on the way, without learning it was you.'],
];

function giftIdeas(ctx: HelpRequest['context'] = {}) {
  const budget = ctx.budget ?? 0;
  if (budget <= 0) {
    return 'For a no-money exchange, try something handmade: a handwritten letter of favourite memories, a playlist with a story for each song, a home-cooked treat, a sketch, or a "coupon book" of favours. ✂️';
  }
  const wishes = ctx.wishlist?.length ? ` Start with their wishlist: ${ctx.wishlist.slice(0, 3).join(', ')}.` : '';
  return `Around ${budget} ${ctx.currency ?? ''}, cosy winter gifts travel well: warm socks or a muffler, a good book, a mug with hot chocolate mix, a small plant, or local sweets from your city.${wishes} Pick something light so it ships easily. 🧣`;
}

export function faqAnswer(question: string, ctx: HelpRequest['context'] = {}): string {
  for (const [pattern, answer] of FAQ) {
    if (pattern.test(question)) return answer || giftIdeas(ctx);
  }
  return 'Ho ho! I can help you start an exchange, invite friends, write a wishlist, draw names, handle a dropout, find gift ideas, or fill the Kindness Stocking. What would you like to do?';
}
