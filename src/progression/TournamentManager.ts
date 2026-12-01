import type { AIDifficulty, TournamentMatchSlot, TournamentState } from '../core/types';

const TOURNAMENT_CONTENDERS: Array<{ name: string; difficulty: AIDifficulty }> = [
  { name: 'Liam Mercer', difficulty: 'beginner' },
  { name: 'Elena Vance', difficulty: 'intermediate' },
  { name: 'Marco Bellini', difficulty: 'intermediate' },
  { name: 'Kenji Sato', difficulty: 'advanced' },
  { name: 'Nadia Volkov', difficulty: 'advanced' },
  { name: 'Henrik Lindqvist', difficulty: 'advanced' },
  { name: 'Sora Takahashi', difficulty: 'expert' },
];

export function createTournament(playerName: string): TournamentState {
  const matches: TournamentMatchSlot[] = [
    // Round 0: Quarterfinals
    {
      id: 'qf_0',
      round: 0,
      playerA: playerName,
      playerB: TOURNAMENT_CONTENDERS[0].name,
      difficultyB: 'beginner',
      winner: null,
      isPlayerMatch: true,
    },
    {
      id: 'qf_1',
      round: 0,
      playerA: TOURNAMENT_CONTENDERS[1].name,
      playerB: TOURNAMENT_CONTENDERS[2].name,
      difficultyB: 'intermediate',
      winner: null,
      isPlayerMatch: false,
    },
    {
      id: 'qf_2',
      round: 0,
      playerA: TOURNAMENT_CONTENDERS[3].name,
      playerB: TOURNAMENT_CONTENDERS[4].name,
      difficultyB: 'advanced',
      winner: null,
      isPlayerMatch: false,
    },
    {
      id: 'qf_3',
      round: 0,
      playerA: TOURNAMENT_CONTENDERS[5].name,
      playerB: TOURNAMENT_CONTENDERS[6].name,
      difficultyB: 'expert',
      winner: null,
      isPlayerMatch: false,
    },
    // Round 1: Semifinals
    {
      id: 'sf_0',
      round: 1,
      playerA: 'TBD',
      playerB: 'TBD',
      difficultyB: 'intermediate',
      winner: null,
      isPlayerMatch: true,
    },
    {
      id: 'sf_1',
      round: 1,
      playerA: 'TBD',
      playerB: 'TBD',
      difficultyB: 'expert',
      winner: null,
      isPlayerMatch: false,
    },
    // Round 2: Championship Final
    {
      id: 'final',
      round: 2,
      playerA: 'TBD',
      playerB: 'TBD',
      difficultyB: 'expert',
      winner: null,
      isPlayerMatch: true,
    },
  ];

  return {
    active: true,
    name: 'Grand Masters Open',
    entryFee: 150,
    grandPrize: 1200,
    currentRound: 0,
    eliminated: false,
    champion: false,
    matches,
  };
}

export function getActivePlayerTournamentMatch(
  tournament: TournamentState
): TournamentMatchSlot | null {
  if (!tournament.active || tournament.eliminated || tournament.champion) return null;
  return (
    tournament.matches.find(
      (m) => m.round === tournament.currentRound && m.isPlayerMatch && m.winner === null
    ) ?? null
  );
}

export function recordTournamentPlayerResult(
  tournament: TournamentState,
  playerWon: boolean
): TournamentState {
  const next: TournamentState = {
    ...tournament,
    matches: tournament.matches.map((m) => ({ ...m })),
  };

  const active = next.matches.find(
    (m) => m.round === next.currentRound && m.isPlayerMatch
  );
  if (!active) return next;

  active.winner = playerWon ? active.playerA : active.playerB;

  if (!playerWon) {
    next.eliminated = true;
    next.active = false;
    return next;
  }

  // Advance AI bracket matches for current round
  if (next.currentRound === 0) {
    const qf1 = next.matches.find((m) => m.id === 'qf_1')!;
    const qf2 = next.matches.find((m) => m.id === 'qf_2')!;
    const qf3 = next.matches.find((m) => m.id === 'qf_3')!;
    qf1.winner = qf1.playerB; // Marco Bellini
    qf2.winner = qf2.playerA; // Kenji Sato
    qf3.winner = qf3.playerB; // Sora Takahashi

    const sf0 = next.matches.find((m) => m.id === 'sf_0')!;
    const sf1 = next.matches.find((m) => m.id === 'sf_1')!;
    sf0.playerA = active.playerA;
    sf0.playerB = qf1.winner;
    sf0.difficultyB = 'intermediate';
    sf1.playerA = qf2.winner;
    sf1.playerB = qf3.winner;

    next.currentRound = 1;
  } else if (next.currentRound === 1) {
    const sf1 = next.matches.find((m) => m.id === 'sf_1')!;
    sf1.winner = sf1.playerB; // Grandmaster Sora reaches the final

    const final = next.matches.find((m) => m.id === 'final')!;
    final.playerA = active.playerA;
    final.playerB = sf1.winner;
    final.difficultyB = 'expert';

    next.currentRound = 2;
  } else {
    next.champion = true;
    next.active = false;
  }

  return next;
}
