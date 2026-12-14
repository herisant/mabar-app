import { Timestamp } from 'firebase/firestore';

export type SkillLevel = 'pemula' | 'menengah' | 'lanjutan';
export type MembershipType = 'member' | 'tamu';
export type SplitMode = 'equal_split' | 'fixed_rate' | 'court_plus_shuttle';
export type SessionStatus = 'terjadwal' | 'berlangsung' | 'selesai' | 'arsip';
export type AttendanceStatus = 'terdaftar' | 'hadir' | 'waitlist' | 'batal';
export type PaymentStatus = 'belum_bayar' | 'sebagian' | 'lunas' | 'tidak_ditagih';
export type PaymentMethod = 'belum' | 'qris' | 'transfer' | 'tunai' | 'deposit';
export type TransactionType = 'iuran_sesi' | 'topup_deposit' | 'potong_deposit' | 'pengeluaran_kas';

export const BLUEPRINT_LIMITS = {
  CLUB_NAME_MIN: 2,
  CLUB_NAME_MAX: 80,
  VENUE_MIN: 2,
  VENUE_MAX: 120,
  BANK_NAME_MAX: 60,
  ACCOUNT_NUMBER_MAX: 40,
  ACCOUNT_HOLDER_MAX: 80,
  MEMBER_NAME_MIN: 2,
  MEMBER_NAME_MAX: 80,
  PHONE_MAX: 24,
  NOTES_MAX: 240,
  SESSION_TITLE_MIN: 2,
  SESSION_TITLE_MAX: 100,
  COURT_LABEL_MIN: 1,
  COURT_LABEL_MAX: 60,
  MAX_PLAYERS_MIN: 2,
  MAX_PLAYERS_MAX: 64,
  SHUTTLE_COUNT_MAX: 500,
  GAMES_PLAYED_MAX: 50,
  TX_DESC_MIN: 1,
  TX_DESC_MAX: 160,
  PHONE_PATTERN: /^[0-9+\-\s]*$/,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  TIME_PATTERN: /^\d{2}:\d{2}$/,
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
} as const;

export interface ClubData {
  id: string;
  ownerId: string;
  name: string;
  defaultVenue: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  defaultCourtFee: number;
  defaultShuttlePrice: number;
  defaultMemberRate: number;
  defaultGuestRate: number;
  kasBalance: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MemberData {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  skillLevel: SkillLevel;
  membershipType: MembershipType;
  depositBalance: number;
  totalSessions: number;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SessionData {
  id: string;
  ownerId: string;
  title: string;
  venue: string;
  courtLabel: string;
  dateStr: string;
  startTime: string;
  endTime: string;
  maxPlayers: number;
  splitMode: SplitMode;
  courtFee: number;
  shuttlePrice: number;
  shuttleCount: number;
  extraFee: number;
  memberRate: number;
  guestRate: number;
  confirmedCount: number;
  paidCount: number;
  totalBilled: number;
  totalCollected: number;
  status: SessionStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ParticipantData {
  id: string;
  ownerId: string;
  sessionId: string;
  memberId: string;
  name: string;
  phone: string;
  skillLevel: SkillLevel;
  membershipType: MembershipType;
  attendanceStatus: AttendanceStatus;
  gamesPlayed: number;
  feeDue: number;
  feePaid: number;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  paidAtStr: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TransactionData {
  id: string;
  ownerId: string;
  sessionId: string;
  memberId: string;
  participantName: string;
  type: TransactionType;
  method: Exclude<PaymentMethod, 'belum'>;
  amount: number;
  description: string;
  dateStr: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type ActiveNav = 'sessions' | 'members' | 'ledger' | 'settings';
