/**
 * "Jingle", the in-app helper elf. Answers how-to questions and suggests gift ideas
 * within the budget, using Amazon Bedrock (Amazon Nova) through the Converse API.
 * If Bedrock is not reachable, it falls back to built-in answers so help always works.
 */
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { faqAnswer, jingleReply, type HelpContext } from './faq';

export { faqAnswer, jingleReply };

export interface HelpRequest {
  messages: { role: 'user' | 'assistant'; text: string }[];
  context?: HelpContext;
}

const SYSTEM = `You are Jingle, a small, cheerful robot who lives in the player's 3D winter cabin in the web app "Secret Santa, Sorted".
Talk like a warm, funny friend, not like a help page: answer greetings and small talk naturally, ask a question back now and then, use the player's name if you know it, and remember what was said earlier in the chat.
Keep replies to 1-4 short sentences. Never use emoji. Use plain words, no markdown headings.
What the app does and how to use it:
- The app is a 3D log cabin: walk with WASD or arrows, drag to look, press E to use things. The laptop on the desk runs exchanges, the mailbox outside brings your match, the fireplace holds the Kindness Stocking.
- Start an exchange: on the laptop open the exchange app, give it a name, a budget per gift (0 means handmade gifts only), and the day gifts are opened. You get a 6-letter invite code and a link to share.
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
  if (!messages.length) return { reply: jingleReply([], req.context ?? {}), source: 'faq' };

  const ctx = req.context ?? {};
  const contextLine = [
    ctx.name && `The player's name is ${String(ctx.name).slice(0, 40)}.`,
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
  return { reply: jingleReply(messages, ctx), source: 'faq' };
}
