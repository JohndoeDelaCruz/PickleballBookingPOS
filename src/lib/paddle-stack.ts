export const paddleStackPath = "/staff/paddle-stack";
const playerBoardPrefix = "/paddle-stack/";
export const playerBoardPath = (session: string) => `${playerBoardPrefix}${session}`;
export const isPlayerBoardPath = (path: string) => path.startsWith(playerBoardPrefix);
export const playerRankingsPath = (session: string) => `${playerBoardPath(session)}?view=rankings`;
export const playerQueuePath = (session: string) => `${playerBoardPath(session)}?view=queue`;
export const playerFinalResultsPath = (session: string) => `${playerBoardPath(session)}/results`;
export const playerResultProfilePath = (session: string, player: string) => `${playerFinalResultsPath(session)}/players/${player}`;
export const paddleStackDisplayPath = (session: string) => `${playerBoardPath(session)}/display`;
export const isPaddleStackDisplayPath = (path: string) => isPlayerBoardPath(path) && path.endsWith("/display");

export type StackSession = {
  id: string | null;
  play_date: string;
  start_hour: number;
  end_hour: number;
  closed_at: string | null;
};

export const stackSkillLabels = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
} as const;

export type StackSkill = keyof typeof stackSkillLabels;
export type StackPlayer = { id: string; name: string; skill_level?: StackSkill };

export type StackPlayerStats = {
  series_points: number;
  last_match: {
    points_for: number;
    points_against: number;
    opponents: string[];
  };
};

export type StackRankings = {
  minimum_games: number;
  players: {
    id: string;
    name: string;
    rank: number | null;
    played: number;
    wins: number;
    losses: number;
    draws: number;
    points_for: number;
    points_against: number;
  }[];
};

export type SessionResult = Pick<StackSession, "play_date" | "start_hour" | "end_hour"> & { session_id: string };

export type SessionHistoryItem = SessionResult & {
  match_count: number;
  player_count: number;
  attended: boolean;
};

export type SessionHistory = { sessions: SessionHistoryItem[]; has_more: boolean };

export type MonthlyLeaderboard = {
  month: string;
  current_month: string;
  first_month: string;
  minimum_matches: number;
  minimum_sessions: number;
  players: {
    position: number;
    place: number | null;
    name: string;
    sessions: number;
    played: number;
    wins: number;
    losses: number;
    draws: number;
    point_difference: number;
    is_you: boolean;
    avatar_data?: string | null;
    leader_photo: string | null;
  }[];
};

export type SessionChampion = {
  player_id: string;
  kudos: number;
  given: boolean;
  can_give: boolean;
};

export type StackFinalResults = SessionResult & {
  finalized_at: string;
  rankings: StackRankings;
  champions: SessionChampion[];
  player_avatars?: Record<string, string>;
  profile_player_ids?: string[];
  matches?: (MatchScore & { court_name: string })[];
};

export type PlayerRecognition = {
  latest_session: SessionResult | null;
  titles: (SessionResult & { kudos_received?: number })[];
  total_kudos?: number;
};

export type StackGame = {
  id: string;
  revision: number;
  finished_at: string | null;
  team_a: number;
  team_b: number;
  can_undo: boolean;
  players: [string, string, string, string];
};

export type MatchScore = Pick<StackGame, "id" | "team_a" | "team_b" | "players">;

export type CurrentMatch = {
  session_id: string;
  court_name: string;
  game: MatchScore;
};

export type PlayerQueueStatus = Pick<StackSession, "play_date" | "start_hour" | "end_hour"> & {
  session_id: string;
  status: "opening" | "waiting" | "next" | "playing" | "resting" | "ending";
  court_name: string | null;
  position: number | null;
};

export type PlayerOpenPlay = { matches: CurrentMatch[]; queue: PlayerQueueStatus[] };

export type StackCourt = {
  id: number;
  name: string;
  active: boolean;
  has_scorekeeper: boolean;
  game: StackGame | null;
};

export type StackBoard = {
  id: string;
  play_date: string;
  start_hour: number;
  end_hour: number;
  capacity: number | null;
  status: "check_in" | "playing" | "ending" | "closed";
  score_court: number | null;
  checked_in: number;
  reopen_closed_at?: string;
  opening_shuffle_pending?: boolean;
  next_players?: string[];
  player_stats?: Record<string, StackPlayerStats>;
  rankings?: StackRankings;
  waiting: StackPlayer[];
  resting: StackPlayer[];
  courts: StackCourt[];
  results: (StackGame & { court_name: string })[];
};

export type ScoreAction = "point_a" | "point_b" | "undo" | "finish" | "cancel";

export function stackError(error: unknown, fallback: string) {
  const message = (error as { message?: string } | null)?.message;
  return message?.startsWith("Paddle Stack: ")
    ? message.slice("Paddle Stack: ".length)
    : fallback;
}
