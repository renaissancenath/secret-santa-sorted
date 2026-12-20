/** Built-in answers for the helper elf. Used when Amazon Bedrock is unavailable, and by the offline preview. */
export interface HelpContext {
  page?: string;
  budget?: number;
  currency?: string;
  wishlist?: string[];
  city?: string;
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

export function faqAnswer(question: string, ctx: HelpContext = {}): string {
  for (const [pattern, answer] of FAQ) {
    if (pattern.test(question)) return typeof answer === 'function' ? answer() : answer || giftIdeas(ctx);
  }
  return 'Ho ho! I can help you start an exchange, invite friends, write a wishlist, draw names, handle a dropout, find gift ideas, or fill the Kindness Stocking. What would you like to do?';
}
