import { Chess } from "chess.js";
import type { Color, Outcome, PieceSymbol } from "./chess";

/** What a bot can talk about. */
export type Moment = "hello" | "took" | "lost" | "check" | "checked" | "won" | "beaten" | "draw";

/** What a bot likes, from -1 to 1. It only matters between moves that seem about as good. */
interface Taste {
  /** Taking pieces. */
  take?: number;
  check?: number;
  castle?: number;
  /** Moving towards the other side. */
  forward?: number;
  /** Moving this piece. */
  p?: number;
  n?: number;
  b?: number;
  r?: number;
  q?: number;
  k?: number;
}

export interface Personality {
  /** The way they play, in a word or two. */
  style: string;
  /** Stronger bots show their style only in their openings, so they keep their rating. */
  taste: Taste;
  /** Openings they like, from the first move. They choose the moves of their own side. */
  openings: string[];
  says: Record<Moment, string[]>;
}

export const PERSONALITIES: Record<string, Personality> = {
  pip: {
    style: "Curious",
    taste: { n: 0.8, p: 0.4, castle: -0.5 },
    openings: ["a4", "h4", "Nc3"],
    says: {
      hello: ["Hi! The horse moves in an L, right?", "My first game today! And ever this week!"],
      took: ["Wait, I can just take that?", "Ooh, I got one!"],
      lost: ["Hey, I was using that!", "Oh. I didn't see that."],
      check: ["Check! I think. Is that check?"],
      checked: ["Uh oh. My king is in trouble."],
      won: ["I won? I WON!"],
      beaten: ["Good game! Can we go again?"],
      draw: ["Nobody won? Is that allowed?"],
    },
  },
  tilly: {
    style: "Queen lover",
    taste: { q: 1, check: 0.5, castle: -0.3 },
    openings: ["e4 e5 Qh5", "e4 c5 Qf3", "e4 e5 Nf3 Qf6", "d4 d5 Nc3 Qd6"],
    says: {
      hello: ["My queen can't wait to come out!", "Hi! Let's make this a pretty one."],
      took: ["Mine now, thank you!", "That one was asking for it."],
      lost: ["Nooo, I liked that one!", "Rude! But fair."],
      check: ["Knock knock, your majesty!"],
      checked: ["Eek! Run, king, run!"],
      won: ["The queen always gets her way!"],
      beaten: ["You win! My queen needs a nap."],
      draw: ["A tie! We both get cake."],
    },
  },
  bruno: {
    style: "Hungry",
    taste: { take: 0.5, k: 0.8, castle: -1 },
    openings: ["e4 d5 exd5", "e4 e5 d4 exd4", "d4 d5 c4 dxc4"],
    says: {
      hello: ["Ha! Sit down, let's play!", "Good to see you! I'm hungry today."],
      took: ["Delicious!", "Ha! Come to Bruno."],
      lost: ["Ouch! That one hurt.", "Ha, good one! I'll get it back."],
      check: ["Check! Ha!"],
      checked: ["Easy, easy! That's my king."],
      won: ["What a game! Next one's on me."],
      beaten: ["Ha! You got me. Well played!"],
      draw: ["A draw? Then we both eat!"],
    },
  },
  nia: {
    style: "Cheerful",
    taste: { castle: 0.8, n: 0.3, b: 0.3 },
    openings: ["e4 e5 Nf3 Nc6 Bc4", "e4 e5 Nf3 Nc6", "d4 d5 Nf3 Nf6"],
    says: {
      hello: ["Hi there! Good luck, have fun!", "Yay, a game! I've been practicing."],
      took: ["Sorry! Well, not that sorry.", "Practice pays off!"],
      lost: ["Oh no! Nicely spotted.", "Okay, that was a good move."],
      check: ["Check! Hehe."],
      checked: ["Whoa! Let me fix that."],
      won: ["That was so much fun! Again?"],
      beaten: ["You played great! I learned something."],
      draw: ["A draw! We're a good match."],
    },
  },
  oscar: {
    style: "Trickster",
    taste: { check: 0.8, n: 0.5, forward: 0.3 },
    openings: ["e4 e5 Nf3 Nc6 Bc4 Nd4", "e4 e5 f4", "d4 e5", "e4 e5 Bc4 Bc5 Qh5"],
    says: {
      hello: ["I read half a book on traps. Careful.", "Do you like surprises? I do."],
      took: ["And that was chapter two.", "You walked right into it!"],
      lost: ["That wasn't in the book.", "Hm. The trap works better on paper."],
      check: ["Check. Now it gets interesting."],
      checked: ["A trick of your own? I approve."],
      won: ["The trap closes! Good game."],
      beaten: ["You saw through everything. Bravo."],
      draw: ["Even my tricks couldn't decide this one."],
    },
  },
  lena: {
    style: "Relaxed",
    taste: { b: 0.6, castle: 0.6, take: -0.3 },
    openings: ["d4 d5 Bf4", "d4 Nf6 Bf4", "e4 e6 d4 d5", "d4 d5 c4 e6"],
    says: {
      hello: ["Take your time, there's no rush.", "Perfect weather for a quiet game."],
      took: ["I'll just take that.", "No hard feelings."],
      lost: ["Ah well. It happens.", "That's all right, I have more."],
      check: ["Check, by the way."],
      checked: ["Hm, a little breeze around my king."],
      won: ["That was nice. Same time next weekend?"],
      beaten: ["Lovely game. You earned it."],
      draw: ["A draw feels just right."],
    },
  },
  marco: {
    style: "Aggressive",
    taste: { forward: 0.8, check: 0.6, take: 0.3, p: 0.3 },
    openings: ["e4 e5 f4", "e4 c5 d4", "e4 c5 Nf3 d6", "d4 f5"],
    says: {
      hello: ["Headphones on. Let's go fast.", "I only know one direction: forward."],
      took: ["Drop the beat!", "Too slow!"],
      lost: ["Whatever, I'm still attacking.", "Okay, okay. You want to play like that?"],
      check: ["Check! Feel the pressure?"],
      checked: ["Hey, attacking is my job!"],
      won: ["And that's the last track. Good game!"],
      beaten: ["Respect. Rematch, louder this time."],
      draw: ["A draw? That needs a remix."],
    },
  },
  ines: {
    style: "Studious",
    taste: { castle: 0.7, n: 0.3, b: 0.3, q: -0.4 },
    openings: ["e4 e5 Nf3 Nc6 Bb5", "d4 d5 c4", "e4 c6 d4 d5", "d4 Nf6 c4 e6 Nc3 Bb4"],
    says: {
      hello: ["I have my notebook ready. You?", "Let's see what we learn today."],
      took: ["Noted: one piece ahead.", "That follows from the position."],
      lost: ["Let me write that down.", "I should have counted again."],
      check: ["Check. Please show your work."],
      checked: ["Interesting. One moment, please."],
      won: ["Good game. Shall we go over it together?"],
      beaten: ["Excellent. I'll study this one tonight."],
      draw: ["A balanced result. I can accept that."],
    },
  },
  felix: {
    style: "Easygoing",
    taste: {},
    openings: ["Nf3 d5 g3", "Nf3 Nf6 g3", "e4 d6 d4 Nf6", "d4 g6 c4 Bg7"],
    says: {
      hello: ["Yo! Ready when you are.", "Cap's on backwards. It's serious."],
      took: ["Yoink.", "Thanks, I'll hold on to that."],
      lost: ["Aw, man.", "Yeah, I left that there. My bad."],
      check: ["Check, buddy."],
      checked: ["Whoa, chill!"],
      won: ["Nice one! You had me worried."],
      beaten: ["Dude, that was clean."],
      draw: ["Tie game. Snacks?"],
    },
  },
  yuki: {
    style: "Patient",
    taste: {},
    openings: ["c4 e5 g3", "c4 Nf6 g3", "e4 e6 d4 d5", "d4 Nf6 c4 e6 g3"],
    says: {
      hello: ["Let us enjoy a good game.", "A calm mind finds the best move."],
      took: ["The flower opened at the right time.", "Patience brings its reward."],
      lost: ["Even petals fall.", "Well seen."],
      check: ["Check. Breathe, then answer."],
      checked: ["A sudden wind. I will bend."],
      won: ["Thank you for the game. You made me think."],
      beaten: ["Beautifully played. Thank you."],
      draw: ["Balance. What could be better?"],
    },
  },
  amara: {
    style: "Confident",
    taste: {},
    openings: ["e4 c5 Nf3 d6 d4", "e4 c5 Nf3 Nc6 d4", "e4 c5", "d4 Nf6 c4 g6"],
    says: {
      hello: ["I hope you brought your best moves.", "Ready? I always am."],
      took: ["I knew that was mine.", "You won't be needing that."],
      lost: ["Enjoy it while it lasts.", "Fine. I can afford it."],
      check: ["Check. Your move, if you have one."],
      checked: ["Bold. I like it."],
      won: ["As expected. You did make it interesting."],
      beaten: ["Not many people do that. Impressive."],
      draw: ["A draw? Let's settle this later."],
    },
  },
  viktor: {
    style: "Cold",
    taste: {},
    openings: ["d4 d5 c4 e6 Nc3", "d4 Nf6 c4 e6 Nf3", "e4 c6 d4 d5", "d4 d5 c4 c6"],
    says: {
      hello: ["Sit. We begin.", "I don't talk much. Play."],
      took: ["A mistake.", "Predictable."],
      lost: ["Hm.", "A small price."],
      check: ["Check."],
      checked: ["You think this worries me?"],
      won: ["It was over ten moves ago."],
      beaten: ["You have my respect. It is rare."],
      draw: ["Acceptable. Barely."],
    },
  },
  sofia: {
    style: "Artistic",
    taste: {},
    openings: ["Nf3 d5 c4", "Nf3 Nf6 c4", "e4 e5 Nf3 Nc6 Bb5 a6", "d4 Nf6 c4 e6 Nf3 b6"],
    says: {
      hello: ["An empty canvas. Shall we paint?", "Every game is a small painting."],
      took: ["A bold brushstroke.", "The picture needed that."],
      lost: ["You smudged my composition!", "Hm, less is more, I suppose."],
      check: ["Check. Look at those lines!"],
      checked: ["Dramatic! I love it."],
      won: ["Finished. I might frame this one."],
      beaten: ["That was a masterpiece. Yours, sadly."],
      draw: ["Symmetry. How elegant."],
    },
  },
  idris: {
    style: "Wise",
    taste: {},
    openings: ["d4 Nf6 c4 g6 Nc3 Bg7", "e4 e5 Nf3 Nc6 d4", "e4 e6 d4 d5 Nc3 Bb4", "c4 c5 Nf3"],
    says: {
      hello: ["Welcome, traveler. Sit by the board.", "Every game is a road. Let us walk it."],
      took: ["The desert takes what is left behind.", "You looked away for a moment."],
      lost: ["A loss today can be a lesson tomorrow.", "You have sharp eyes."],
      check: ["Check. The storm has found your king."],
      checked: ["The wind turns. I have seen it before."],
      won: ["You walked far. Next time, further."],
      beaten: ["Today the student teaches. Well done."],
      draw: ["Two roads, one place. Good."],
    },
  },
  greta: {
    style: "Practical",
    taste: {},
    openings: ["e4 e5 Nf3 Nf6", "d4 d5 Nf3 Nf6 c4 e6", "e4 c6 d4 d5 e5", "d4 d5 c4 e6 cxd5"],
    says: {
      hello: ["Boots on. Let's get to work.", "Good game first, tea after."],
      took: ["Waste not, want not.", "I'll put that to good use."],
      lost: ["Hm. I'll mend that.", "Fair enough. Back to work."],
      check: ["Check. Mind your step."],
      checked: ["A bit of weather. Nothing new."],
      won: ["A good day's work. Thank you."],
      beaten: ["Well built, from start to finish."],
      draw: ["Honest work on both sides."],
    },
  },
  ravi: {
    style: "Sharp",
    taste: {},
    openings: [
      "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6",
      "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6",
      "e4 e5 Nf3 Nc6 Bb5 Nf6",
    ],
    says: {
      hello: ["I've got ten ideas already. You?", "Fair warning: I love complications."],
      took: ["Calculated that five moves ago.", "One line closed, three more open."],
      lost: ["Good. Now it gets sharp.", "You found it! Nice."],
      check: ["Check! How deep did you look?"],
      checked: ["Ooh, I didn't rule that out."],
      won: ["What a fight! Look at move twenty again."],
      beaten: ["You out-calculated me. Wow."],
      draw: ["All that fire, and nobody burned."],
    },
  },
  helena: {
    style: "Elegant",
    taste: {},
    openings: ["d4 Nf6 c4 e6 g3 d5 Bg2", "Nf3 d5 g3 Nf6 Bg2", "d4 d5 c4 e6 Nc3 Be7", "e4 e5 Nf3 Nc6 Bb5 a6 Ba4"],
    says: {
      hello: ["Good evening. Shall we?", "I do enjoy a well-mannered opponent."],
      took: ["How generous of you.", "I'll have that, thank you."],
      lost: ["Touché.", "One should never be careless."],
      check: ["Check, my dear opponent."],
      checked: ["How forward of you."],
      won: ["A pleasure. You were charming company."],
      beaten: ["Exquisite. I shall remember this."],
      draw: ["A graceful ending for us both."],
    },
  },
  magnar: {
    style: "Relentless",
    taste: {},
    openings: ["e4 e5 Nf3 Nc6 Bc4 Bc5 c3", "d4 Nf6 c4 e6 Nc3 Bb4 e3", "e4 c5 Nf3 e6 d4", "d4 d5 c4 c6 Nf3 Nf6"],
    says: {
      hello: ["The north sends its greetings.", "A long winter. A good time for battle."],
      took: ["Another shield broken!", "To the victor, the spoils."],
      lost: ["A scratch!", "You strike well. Strike again."],
      check: ["Check! Hear the horns!"],
      checked: ["Ha! You come to my gates?"],
      won: ["A worthy battle. They will sing of it."],
      beaten: ["I fall with honor. Raise your cup!"],
      draw: ["Both armies stand. So be it."],
    },
  },
  atlas: {
    style: "Calculating",
    taste: {},
    openings: ["d4 Nf6 c4 e6 Nf3 d5", "e4 e5 Nf3 Nc6 Bb5 Nf6 O-O", "c4 e5 Nc3 Nf6", "e4 c5 Nf3 d6 Bb5"],
    says: {
      hello: ["I've considered your first move already.", "Interesting. You chose me."],
      took: ["The numbers favored it.", "As the calculation suggested."],
      lost: ["An acceptable trade. Probably.", "Curious. Let me recalculate."],
      check: ["Check. You have few good answers."],
      checked: ["Accounted for."],
      won: ["The result matches my estimate."],
      beaten: ["That was outside my predictions. Fascinating."],
      draw: ["Equal. Statistically quite likely."],
    },
  },
  stockfish: {
    style: "Merciless",
    taste: {},
    // Full strength needs no favorites.
    openings: [],
    says: {
      hello: ["Evaluation: 0.0. Enjoy it while it lasts.", "I see everything. Begin."],
      took: ["Evaluation improved.", "Material acquired."],
      lost: ["Included in the plan.", "You may keep it."],
      check: ["Check. Depth: thirty. Yours?"],
      checked: ["Threat level: negligible."],
      won: ["Mate was inevitable. Thank you for the data."],
      beaten: ["Impossible. Running diagnostics."],
      draw: ["0.0. You may be proud of that."],
    },
  },
};

const pick = <T>(choices: T[], random: () => number): T | undefined =>
  choices[Math.floor(random() * choices.length)];

/** The next move of an opening that the bot likes, as it is written, if the game is still in one. */
export function openingMove(bot: string, moves: string[], random = Math.random) {
  const followed = (PERSONALITIES[bot]?.openings ?? [])
    .map((opening) => opening.split(" "))
    .filter((line) => line.length > moves.length && moves.every((san, at) => san === line[at]));
  return pick(followed, random)?.[moves.length] ?? null;
}

/** How much the bot likes each move that is possible now, by how engines write the move. */
export function likings(bot: string, moves: string[]) {
  const taste = PERSONALITIES[bot]?.taste ?? {};
  const liked = new Map<string, number>();
  if (!Object.keys(taste).length) return liked;
  const chess = new Chess();
  for (const san of moves) chess.move(san);
  for (const move of chess.moves({ verbose: true })) {
    const ahead = (Number(move.to[1]) - Number(move.from[1])) * (move.color === "w" ? 1 : -1);
    liked.set(
      move.lan,
      (taste[move.piece] ?? 0) +
        (move.captured ? (taste.take ?? 0) : 0) +
        (/[+#]$/.test(move.san) ? (taste.check ?? 0) : 0) +
        (move.isKingsideCastle() || move.isQueensideCastle() ? (taste.castle ?? 0) : 0) +
        Math.sign(ahead) * (taste.forward ?? 0),
    );
  }
  return liked;
}

/** What a move gives a bot to talk about, if anything. */
export function momentOf(
  bot: Color,
  move: { color: Color; captured?: PieceSymbol; check: boolean; outcome: Outcome | null },
): Moment | null {
  if (move.outcome) return endingOf(bot, move.outcome);
  const own = move.color === bot;
  if (move.check) return own ? "check" : "checked";
  // Pawns come and go.
  if (!move.captured || move.captured === "p") return null;
  return own ? "took" : "lost";
}

export function endingOf(bot: Color, { result }: Outcome): Moment {
  if (result === "1/2-1/2") return "draw";
  return (result === "1-0") === (bot === "w") ? "won" : "beaten";
}

/** What the bot says, without repeating what it said last. */
export function lineFor(bot: string, moment: Moment, last: string | null, random = Math.random) {
  const lines = PERSONALITIES[bot]?.says[moment] ?? [];
  const fresh = lines.filter((line) => line !== last);
  return pick(fresh.length ? fresh : lines, random) ?? null;
}
