---
title: Opening, middlegame, endgame: the three acts of a chess game
description: What each stage of a chess game is for, how to tell when one turns into the next, and the ideas that win in each, with openings and puzzles to try on a board.
published: 2026-12-22
---

Every chess game tells a story in three acts. In the **opening**, both sides get their pieces out. In the **middlegame**, they fight. In the **endgame**, the board empties and every move counts.

No bell rings between the acts, and plenty of games end before the last one. But knowing which act you're in tells you what to care about, and that's half of finding a good move.

## Act one: the opening

The opening has three jobs, and strong players finish them in roughly the first ten to fifteen moves:

1. **Claim the centre.** Pawns and pieces on e4, d4, e5 and d5, or aimed at them, have the most room to move and the most say over the board.
2. **Develop your pieces.** Get the knights and bishops off the back rank, ideally each to a good square in one move.
3. **Get your king safe.** Castle, usually on the kingside, so the king hides behind its pawns and your rooks can join the game.

```board
moves: e4 e5 Nf3 Nc6 Bc4 Bc5
highlight: d4 e4 d5 e5
caption: The Italian Game after three moves each. Both sides have a pawn in the centre and two pieces out, and White can already castle next move.
```

A few rules of thumb follow from those jobs. Don't move the same piece twice without a reason, because every tempo spent re-moving a piece is one not spent developing another. Don't bring the queen out early, where it gets chased around by minor pieces. And don't grab pawns while your king is still in the centre.

You don't need to memorise long lines to play a good opening. Knowing *why* the moves are played matters far more. Here are six classic openings to step through in Study, each a different take on the same three jobs:

| Opening | First moves | The idea |
| --- | --- | --- |
| [Italian Game](study:opening:C50:italian-game-giuoco-piano) | 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 | Quick development, bishops aimed at the f7 and f2 squares |
| [Ruy López](study:opening:C60:ruy-lopez) | 1.e4 e5 2.Nf3 Nc6 3.Bb5 | Slow pressure on the knight that defends e5 |
| [Queen's Gambit Declined](study:opening:D30:queen-s-gambit-declined) | 1.d4 d5 2.c4 e6 | Black holds the centre with pawns instead of taking on c4 |
| [Sicilian Defence](study:opening:B20:sicilian-defense) | 1.e4 c5 | Black fights for d4 from the side, for an unbalanced game |
| [French Defence](study:opening:C00:french-defense) | 1.e4 e6 | Black prepares …d5 and accepts a little less space for a solid position |
| [Caro-Kann Defence](study:opening:B10:caro-kann-defense) | 1.e4 c6 | Like the French, but keeping the light-squared bishop free |

The opening is over when your pieces are out, your king is safe and your rooks can see each other. That's when you need a plan.

## Act two: the middlegame

The middlegame is where most games are won and lost. There are no fixed moves to learn here. Instead there are two things to keep in mind: **plans** and **tactics**.

**Plans come from the pawns.** The pawn structure the opening leaves behind tells you where to play. Pawns pointing towards one side of the board usually mean your attack belongs there. A weak, isolated pawn is a target for your pieces. An open file is a highway for your rooks.

**Tactics decide the game.** A tactic is a short, forcing sequence that wins material or gives checkmate. Most of them are built from a handful of patterns:

- **The fork:** one piece attacks two targets at once, and only one can be saved. Knights are the best at it.
- **The discovered attack:** one piece moves out of the way, uncovering an attack by the piece behind it.
- **The back-rank mate:** a king trapped behind its own pawns gets mated by a rook or queen on the back rank.

```board
fen: 1rr3k1/4ppbp/3p1np1/1b1N4/P2BP3/5P2/P2R2PP/R5K1 w - - 0 22
mark: g8 c8
arrow: d5-e7
caption: White to move. Nxe7+ checks the king on g8 and attacks the rook on c8 at the same time. The king has to move, and the rook falls.
```

Each of these patterns is a puzzle in Study. Try to find the move before stepping through the answer:

- [A knight fork](study:puzzle:00BNd): the diagram above, right after Black's Bxb5.
- [A discovered attack](study:puzzle:00E29): a bishop takes on h7 with check, and the queen behind it is suddenly free to strike.
- [A back-rank mate](study:puzzle:00aBq): a queen sacrifice opens the door for a rook.

A good habit for every middlegame move: before you decide, look at every **check, capture and threat**, both yours and your opponent's. It takes a few seconds and catches most tactics, in both directions.

## Act three: the endgame

When most of the pieces have been traded, the game changes character. Three things matter more than anything else.

**The king becomes a fighter.** In the opening and middlegame the king hides. In the endgame there's little left to attack it, so it marches up the board to help its pawns and attack the opponent's.

**Passed pawns are gold.** A passed pawn has no enemy pawns ahead of it, on its own file or the files next to it, so only pieces can stop it from becoming a queen. In an endgame, one passed pawn can outweigh a whole piece.

**Every tempo counts.** With so few pieces, one move can be the difference between a win and a draw. Sometimes the side to move is the side that loses, because every move makes its position worse. That's called *zugzwang*.

```board
fen: 4k3/8/4K3/4P3/8/8/8/8 w - - 0 1
mark: e6
caption: With its king on the sixth rank in front of its pawn, White wins whoever is to move. The king escorts the pawn to e8.
```

Try these endgame puzzles in Study:

- [Zugzwang with kings and pawns](study:puzzle:0R7Yt): the right king move forces the other king to give way.
- [A passed pawn runs](study:puzzle:02SpU): Black's pawn, two steps from queening, gets there before White can stop it.
- [A rook delivers mate](study:puzzle:02xnk): even with few pieces left, a king on an open board can still be caught.

Rook endgames are the most common kind in real games, so they're well worth learning. An old joke says that all rook endgames are drawn, and it's true that the defending side often has more resources than it seems.

## How the acts connect

The stages aren't separate games. Each one sets up the next:

- **The opening decides the middlegame.** The pawn structure you choose in the first ten moves decides which plans make sense twenty moves later.
- **The middlegame decides the endgame.** When you're ahead, trading pieces brings you closer to an endgame you can win. When you're behind, keeping pieces on gives you more chances to complicate things.
- **The endgame shapes everything before it.** Knowing which endgames win tells you which trades to make long before you get there.

That's why the best players study all three acts, not just the first.

## Practising each act

Study is organised the same way: one tab for [openings](/study/?c=opening), one for [middlegames](/study/?c=middlegame) and one for [endgames](/study/?c=endgame), with hundreds of positions in each. Pick one opening you like, solve a few middlegame puzzles each day, and learn one endgame at a time.

In VoltChess, cartridges change how the pieces move, so memorised opening lines matter less. But the three jobs of the opening, the patterns of the middlegame and the power of the king in the endgame still decide most games. Plug in a cartridge or two and see how the acts play out.
