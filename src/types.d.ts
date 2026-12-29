export type FeedAction = 'like' | 'save' | 'follow' | 'comment';
export type Action = FeedAction | 'unfollow';
export type Provider = 'rules' | 'browser' | 'apple' | 'codex' | 'claude';
export type Settings = Record<FeedAction, boolean> & Record<`${Action}Cap`, number> & {
  provider: Provider;
  interests: string;
  limit: number;
  aiLimit: number;
  totalCap: number;
  gap: number;
  extra: number;
  from: string;
  until: string;
  weekdays: number[];
  skipLikes: number;
  commentDays: number;
  includeAuthors: string;
  excludeAuthors: string;
  includeWords: string;
  excludeWords: string;
  wholeWords: boolean;
  matchAll: boolean;
  days: number;
  unique: boolean;
};

export type Post = Record<FeedAction, boolean> & {
  id: string;
  author: string;
  caption: string;
  description: string;
  published: string;
  likes: number | null;
};
export interface Decision {
  reason: string;
  like: boolean;
  follow: boolean;
  comment: string;
}
export interface Attempt {
  key: string;
  action: Action;
  time: number;
  id?: string;
  author?: string;
  comment?: string;
  confirmed?: boolean;
}
export interface ReviewItem {
  post: Post;
  decision: Decision;
  suggestions: FeedAction[];
  checked: FeedAction[];
  draft: string;
}
export interface Selection {
  post: Post;
  decision: Decision;
  actions: FeedAction[];
}
export type Options = Settings & { live: boolean; queue?: Selection[]; expires?: number };
export type Status = (message: string) => void;
export type Report = (post: Post, reason: string, comment?: string, suggestions?: FeedAction[],
  decision?: Decision) => (outcome: string, skipped?: string) => void;

export type ListKind = 'followers' | 'following';
export type Counts = Record<ListKind, number>;
export type Relationship = 'follow' | 'unfollow';
export type Group = Relationship | 'mutual';
export type Groups = Record<Group, { author: string; reason: string }[]>;
export interface CleanupSelection {
  action: Relationship;
  names: string[];
}
export interface FeedInfo {
  owner: string;
  cleanup?: false;
  sources: string[];
  loaded: number;
  readable: number;
  counts: Record<FeedAction, number>;
}
export interface ProfileInfo {
  owner: string;
  cleanup: true;
  counts: Counts | null;
  unavailable?: string;
}
export interface Viewer {
  id: string | null;
  username: string | null;
  hasCookie: boolean;
}
export type AccountInfo = (FeedInfo | ProfileInfo) & { viewer: Viewer; liveReady: boolean };
export type FeedTarget = { post: Post; action: FeedAction; comment: string; skipLikes: number; expires?: number };
export type ProfileTarget = Counts & { author: string; action: Relationship; kind: ListKind; expires: number };
export type Target = FeedTarget | ProfileTarget;
export type PageError = {
  error: string;
  noClick?: boolean;
  identityError?: boolean;
  waitingForProfile?: boolean;
  restrictedOwner?: string;
};
type Located = { post: Post; stale?: false } | { post?: never; stale: true } | { post?: never; stale?: false; waiting: true; moved: boolean };
export interface Commands {
  account: [undefined, AccountInfo];
  next: [{ seen: string[] }, Located];
  locate: [{ post: Post; checking?: boolean }, Located];
  open: [{ kind: ListKind }, { count: number }];
  read: [{ kind: ListKind }, { moved?: boolean } & ({ names: string[]; counts: Counts } | { waiting: true; names?: never; counts?: never })];
  close: [{ kind: ListKind }, { closed: true }];
  closed: [{ kind: ListKind }, { closed: boolean }];
  draft: [FeedTarget, { ready: true }];
  click: [Target, { clicked: true }];
  confirm: [ProfileTarget, { clicked: true }];
  prompt: [ProfileTarget, { ready: boolean }];
  verify: [Target, { confirmed: boolean }];
}
export type Command = keyof Commands;
export type Step = Exclude<Command, 'account'>;
export type PageRequest = { viewer?: Viewer } & ({ command: 'account'; owner?: string } | {
  [K in Step]: { command: K; owner: string } & Commands[K][0]
}[Step]);
export type PageResult = PageError | Commands[Command][1];
export interface Call {
  (command: 'account'): Promise<AccountInfo>;
  <K extends Step>(command: K, args: Commands[K][0] & { owner: string }): Promise<Commands[K][1]>;
}
export type Connection = AccountInfo & { tabId: number; documentId: string; call: Call; held: boolean };
