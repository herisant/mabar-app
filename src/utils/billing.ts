import {
  AttendanceStatus,
  ClubData,
  ParticipantData,
  PaymentStatus,
  SessionData,
  SkillLevel,
  SplitMode,
} from '../types';

export function formatIDR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export function roundUpThousand(amount: number): number {
  if (amount <= 0) return 0;
  return Math.ceil(amount / 1000) * 1000;
}

export function isBillableAttendance(status: AttendanceStatus): boolean {
  return status === 'terdaftar' || status === 'hadir';
}

export function derivePaymentStatus(
  attendanceStatus: AttendanceStatus,
  feeDue: number,
  feePaid: number
): PaymentStatus {
  if (!isBillableAttendance(attendanceStatus)) {
    return 'tidak_ditagih';
  }
  if (feeDue === 0) {
    return 'lunas';
  }
  if (feePaid >= feeDue) {
    return 'lunas';
  }
  if (feePaid > 0) {
    return 'sebagian';
  }
  return 'belum_bayar';
}

export interface ComputedParticipantBilling {
  participantId: string;
  feeDue: number;
  paymentStatus: PaymentStatus;
}

export interface SessionBillingSummary {
  totalShuttleCost: number;
  totalSessionCost: number;
  billableCount: number;
  confirmedCount: number;
  paidCount: number;
  totalBilled: number;
  totalCollected: number;
  outstandingAmount: number;
  surplusOrDeficit: number;
  perPlayerEstimate: number;
  participantUpdates: ComputedParticipantBilling[];
}

export function calculateSessionBilling(
  session: Pick<
    SessionData,
    'splitMode' | 'courtFee' | 'shuttlePrice' | 'shuttleCount' | 'extraFee' | 'memberRate' | 'guestRate'
  >,
  participants: ParticipantData[]
): SessionBillingSummary {
  const totalShuttleCost = Math.max(0, session.shuttleCount) * Math.max(0, session.shuttlePrice);
  const totalSessionCost = Math.max(0, session.courtFee) + totalShuttleCost + Math.max(0, session.extraFee);

  const billable = participants.filter((p) => isBillableAttendance(p.attendanceStatus));
  const billableCount = billable.length;

  const totalGames = billable.reduce((acc, p) => acc + Math.max(0, p.gamesPlayed || 0), 0);

  const participantUpdates: ComputedParticipantBilling[] = participants.map((p) => {
    if (!isBillableAttendance(p.attendanceStatus)) {
      return {
        participantId: p.id,
        feeDue: 0,
        paymentStatus: 'tidak_ditagih',
      };
    }

    let due = 0;
    if (session.splitMode === 'equal_split') {
      due = billableCount > 0 ? roundUpThousand(totalSessionCost / billableCount) : 0;
    } else if (session.splitMode === 'fixed_rate') {
      due = p.membershipType === 'member' ? Math.max(0, session.memberRate) : Math.max(0, session.guestRate);
    } else {
      // court_plus_shuttle: court + extra split evenly, shuttle cost split proportionally by gamesPlayed (or evenly if totalGames == 0)
      const baseCourtPerPerson =
        billableCount > 0 ? (Math.max(0, session.courtFee) + Math.max(0, session.extraFee)) / billableCount : 0;
      const shuttleShare =
        totalGames > 0
          ? (totalShuttleCost * Math.max(0, p.gamesPlayed || 0)) / totalGames
          : billableCount > 0
            ? totalShuttleCost / billableCount
            : 0;
      due = roundUpThousand(baseCourtPerPerson + shuttleShare);
    }

    return {
      participantId: p.id,
      feeDue: due,
      paymentStatus: derivePaymentStatus(p.attendanceStatus, due, p.feePaid),
    };
  });

  const updateMap = new Map(participantUpdates.map((u) => [u.participantId, u]));

  let totalBilled = 0;
  let totalCollected = 0;
  let paidCount = 0;

  for (const p of participants) {
    const computed = updateMap.get(p.id);
    const due = computed ? computed.feeDue : p.feeDue;
    const status = computed ? computed.paymentStatus : p.paymentStatus;
    if (isBillableAttendance(p.attendanceStatus)) {
      totalBilled += due;
      totalCollected += Math.max(0, p.feePaid);
      if (status === 'lunas') {
        paidCount += 1;
      }
    }
  }

  const perPlayerEstimate =
    session.splitMode === 'fixed_rate'
      ? session.memberRate
      : billableCount > 0
        ? roundUpThousand(totalSessionCost / billableCount)
        : 0;

  return {
    totalShuttleCost,
    totalSessionCost,
    billableCount,
    confirmedCount: billableCount,
    paidCount,
    totalBilled,
    totalCollected,
    outstandingAmount: Math.max(0, totalBilled - totalCollected),
    surplusOrDeficit: totalBilled - totalSessionCost,
    perPlayerEstimate,
    participantUpdates,
  };
}

export function splitModeLabel(mode: SplitMode): string {
  switch (mode) {
    case 'equal_split':
      return 'Bagi Rata Otomatis';
    case 'fixed_rate':
      return 'Tarif Tetap Member / Tamu';
    case 'court_plus_shuttle':
      return 'Lapangan Rata + Kok Per Main';
  }
}

export function skillLabel(skill: SkillLevel): string {
  switch (skill) {
    case 'pemula':
      return 'Pemula';
    case 'menengah':
      return 'Menengah';
    case 'lanjutan':
      return 'Lanjutan';
  }
}

export function buildWhatsAppSessionSummary(
  session: SessionData,
  participants: ParticipantData[],
  club: ClubData | null
): string {
  const active = participants.filter((p) => isBillableAttendance(p.attendanceStatus));
  const waitlist = participants.filter((p) => p.attendanceStatus === 'waitlist');
  const summary = calculateSessionBilling(session, participants);

  const lines: string[] = [
    `*${session.title}*`,
    `Jadwal: ${formatShortDate(session.dateStr)} (${session.startTime} - ${session.endTime})`,
    `Lokasi: ${session.venue} - ${session.courtLabel}`,
    `Kuota: ${active.length}/${session.maxPlayers} pemain`,
    '',
    `*Rincian Biaya Sesi:*`,
    `- Sewa Lapangan: ${formatIDR(session.courtFee)}`,
    `- Kok (${session.shuttleCount} pcs x ${formatIDR(session.shuttlePrice)}): ${formatIDR(summary.totalShuttleCost)}`,
  ];

  if (session.extraFee > 0) {
    lines.push(`- Biaya Tambahan: ${formatIDR(session.extraFee)}`);
  }

  lines.push(`- Total Biaya: ${formatIDR(summary.totalSessionCost)}`);
  lines.push(`- Skema: ${splitModeLabel(session.splitMode)}`);
  lines.push('');
  lines.push('*Daftar Peserta & Status Iuran:*');

  active.forEach((p, idx) => {
    const statusText =
      p.paymentStatus === 'lunas'
        ? `LUNAS (${p.paymentMethod.toUpperCase()})`
        : p.paymentStatus === 'sebagian'
          ? `Kurang ${formatIDR(Math.max(0, p.feeDue - p.feePaid))}`
          : `Belum bayar (${formatIDR(p.feeDue)})`;
    lines.push(`${idx + 1}. ${p.name} - ${formatIDR(p.feeDue)} [${statusText}]`);
  });

  if (waitlist.length > 0) {
    lines.push('');
    lines.push('*Waitlist:*');
    waitlist.forEach((w, idx) => {
      lines.push(`${idx + 1}. ${w.name}`);
    });
  }

  if (club && (club.bankName || club.accountNumber)) {
    lines.push('');
    lines.push('*Pembayaran Iuran:*');
    lines.push(`${club.bankName} ${club.accountNumber}${club.accountHolder ? ` a.n. ${club.accountHolder}` : ''}`);
  }

  return lines.join('\n');
}

export function buildWhatsAppPersonalBill(
  session: SessionData,
  participant: ParticipantData,
  club: ClubData | null
): string {
  const remaining = Math.max(0, participant.feeDue - participant.feePaid);
  const paymentInfo =
    club && (club.bankName || club.accountNumber)
      ? `\nTransfer ke: ${club.bankName} ${club.accountNumber}${club.accountHolder ? ` a.n. ${club.accountHolder}` : ''}`
      : '';

  return [
    `Halo ${participant.name}, berikut tagihan iuran mabar *${session.title}* (${formatShortDate(session.dateStr)}):`,
    `- Total Iuran: ${formatIDR(participant.feeDue)}`,
    `- Sudah Dibayar: ${formatIDR(participant.feePaid)}`,
    `- Sisa Tagihan: *${formatIDR(remaining)}*`,
    paymentInfo,
    `Terima kasih!`,
  ]
    .filter(Boolean)
    .join('\n');
}

export interface DoublesMatch {
  courtIndex: number;
  teamA: [ParticipantData, ParticipantData];
  teamB: [ParticipantData, ParticipantData];
}

export function generateDoublePairings(
  participants: ParticipantData[],
  courtCount: number
): { matches: DoublesMatch[]; bench: ParticipantData[] } {
  const pool = [...participants].filter(
    (p) => p.attendanceStatus === 'hadir' || p.attendanceStatus === 'terdaftar'
  );

  // Shuffle within mild skill sorting for balanced pairings
  const skillRank: Record<SkillLevel, number> = {
    pemula: 1,
    menengah: 2,
    lanjutan: 3,
  };

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  // Prefer players with fewer gamesPlayed first so rotation stays fair
  pool.sort((a, b) => a.gamesPlayed - b.gamesPlayed);

  const maxMatches = Math.min(Math.max(1, courtCount), Math.floor(pool.length / 4));
  const matches: DoublesMatch[] = [];

  for (let c = 0; c < maxMatches; c++) {
    const four = pool.slice(c * 4, c * 4 + 4);
    // Balance teams by pairing highest+lowest vs middle+middle
    four.sort((a, b) => skillRank[b.skillLevel] - skillRank[a.skillLevel]);
    matches.push({
      courtIndex: c + 1,
      teamA: [four[0], four[3]],
      teamB: [four[1], four[2]],
    });
  }

  const bench = pool.slice(maxMatches * 4);
  return { matches, bench };
}
