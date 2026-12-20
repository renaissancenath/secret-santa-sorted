/** Built-in answers for the helper elf. Used when Amazon Bedrock is unavailable, and by the offline preview. */
export interface HelpContext {
  page?: string;
  budget?: number;
  currency?: string;
  wishlist?: string[];
  city?: string;
}

const FAQ: [RegExp, string][] = [
  [/invite|join|code|link|add (friend|people)/i, 'Open your exchange and tap "Copy invite link", or share the 6-letter code. Friends sign in, tap "Join" and type it in.'],
  [/wish ?list|address|deliver|ship to|where.*send/i, 'Inside your exchange, fill in "My wishlist" and where your gift should go, then tap Save. Only the person who draws you can see it.'],
  [/drop|leave|left|cancel|can.?t make/i, 'No stress! The organiser taps "Mark as dropped out" next to their name (or you tap "Leave"). The app quietly fixes the draw so the fewest people get a new match, and nobody sees the full list.'],
  [/couple|exclude|off.?limit|pair|flatmate|partner/i, 'The organiser can add off-limits pairs before the draw: pick two people, keep "Both ways" ticked, and tap "Add pair".'],
  [/draw|match|start.*santa|pick names/i, 'When everyone has joined, the organiser taps "Draw names". You need at least 3 people. Then everyone taps their present to unwrap their match.'],
  [/see|secret|private|organi[sz]er.*know|who has/i, 'Your match is only shown to you. The organiser runs the draw but can never see who has whom.'],
  [/kind|stocking|shelter|donate|poor|need|charity|pledge/i, 'Open the Kindness Stocking in your exchange and pledge a blanket, sweater, socks, a meal, books or a toy for someone in need in your city. Every pledge fills the stocking.'],
  [/idea|gift|buy|budget|cheap|afford|handmade|free/i, ''],
  [/create|new exchange|organi[sz]e|start/i, 'On the home page tap "Start", give your exchange a name, a budget and the day you open gifts. You get an invite code to share.'],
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

export function faqAnswer(question: string, ctx: HelpContext = {}): string {
  for (const [pattern, answer] of FAQ) {
    if (pattern.test(question)) return answer || giftIdeas(ctx);
  }
  return 'Ho ho! I can help you start an exchange, invite friends, write a wishlist, draw names, handle a dropout, find gift ideas, or fill the Kindness Stocking. What would you like to do?';
}
