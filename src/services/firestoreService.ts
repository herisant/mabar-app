import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AttendanceStatus,
  BLUEPRINT_LIMITS,
  ClubData,
  MemberData,
  MembershipType,
  ParticipantData,
  PaymentMethod,
  SessionData,
  SessionStatus,
  SkillLevel,
  SplitMode,
  TransactionData,
} from '../types';
import { calculateSessionBilling, derivePaymentStatus } from '../utils/billing';

function sanitizeStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function sanitizePhone(val: string): string {
  return val.replace(/[^0-9+\-\s]/g, '').trim().slice(0, BLUEPRINT_LIMITS.PHONE_MAX);
}

function todayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

// --- Club ---

export function subscribeClub(
  uid: string,
  onData: (club: ClubData | null) => void
): () => void {
  const path = `clubs/${uid}`;
  const ref = doc(db, 'clubs', uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ id: snap.id, ...(snap.data() as Omit<ClubData, 'id'>) });
    },
    (error) => handleFirestoreError(error, OperationType.GET, path)
  );
}

export async function ensureDefaultClub(uid: string, displayName?: string | null): Promise<void> {
  const path = `clubs/${uid}`;
  const ref = doc(db, 'clubs', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) return;
    const baseName = displayName ? `PB ${displayName.split(' ')[0]}` : 'PB Mabar Rutin';
    await setDoc(ref, {
      ownerId: uid,
      name: sanitizeStr(baseName, BLUEPRINT_LIMITS.CLUB_NAME_MAX),
      defaultVenue: 'GOR Bulutangkis Utama',
      bankName: 'BCA',
      accountNumber: '',
      accountHolder: sanitizeStr(displayName || 'Host Mabar', BLUEPRINT_LIMITS.ACCOUNT_HOLDER_MAX),
      defaultCourtFee: 300000,
      defaultShuttlePrice: 15000,
      defaultMemberRate: 35000,
      defaultGuestRate: 45000,
      kasBalance: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateClubSettings(
  uid: string,
  payload: Pick<
    ClubData,
    | 'name'
    | 'defaultVenue'
    | 'bankName'
    | 'accountNumber'
    | 'accountHolder'
    | 'defaultCourtFee'
    | 'defaultShuttlePrice'
    | 'defaultMemberRate'
    | 'defaultGuestRate'
  >
): Promise<void> {
  const path = `clubs/${uid}`;
  try {
    await updateDoc(doc(db, 'clubs', uid), {
      name: sanitizeStr(payload.name, BLUEPRINT_LIMITS.CLUB_NAME_MAX) || 'PB Mabar',
      defaultVenue: sanitizeStr(payload.defaultVenue, BLUEPRINT_LIMITS.VENUE_MAX) || 'GOR Utama',
      bankName: sanitizeStr(payload.bankName, BLUEPRINT_LIMITS.BANK_NAME_MAX),
      accountNumber: sanitizeStr(payload.accountNumber, BLUEPRINT_LIMITS.ACCOUNT_NUMBER_MAX),
      accountHolder: sanitizeStr(payload.accountHolder, BLUEPRINT_LIMITS.ACCOUNT_HOLDER_MAX),
      defaultCourtFee: Math.max(0, Number(payload.defaultCourtFee) || 0),
      defaultShuttlePrice: Math.max(0, Number(payload.defaultShuttlePrice) || 0),
      defaultMemberRate: Math.max(0, Number(payload.defaultMemberRate) || 0),
      defaultGuestRate: Math.max(0, Number(payload.defaultGuestRate) || 0),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Members ---

export function subscribeMembers(
  uid: string,
  onData: (members: MemberData[]) => void
): () => void {
  const path = 'members';
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: MemberData[] = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MemberData, 'id'>),
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'id'));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function createMember(
  uid: string,
  input: {
    name: string;
    phone: string;
    skillLevel: SkillLevel;
    membershipType: MembershipType;
    depositBalance: number;
    notes: string;
  }
): Promise<string> {
  const id = generateDocId('mem');
  const path = `members/${id}`;
  try {
    const cleanName = sanitizeStr(input.name, BLUEPRINT_LIMITS.MEMBER_NAME_MAX);
    const deposit = Math.max(0, Number(input.depositBalance) || 0);
    const batch = writeBatch(db);
    batch.set(doc(db, 'members', id), {
      ownerId: uid,
      name: cleanName,
      phone: sanitizePhone(input.phone),
      skillLevel: input.skillLevel,
      membershipType: input.membershipType,
      depositBalance: deposit,
      totalSessions: 0,
      notes: sanitizeStr(input.notes, BLUEPRINT_LIMITS.NOTES_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (deposit > 0) {
      const txId = generateDocId('tx');
      batch.set(doc(db, 'transactions', txId), {
        ownerId: uid,
        sessionId: '',
        memberId: id,
        participantName: cleanName,
        type: 'topup_deposit',
        method: 'transfer',
        amount: deposit,
        description: `Deposit awal member ${cleanName}`.slice(0, BLUEPRINT_LIMITS.TX_DESC_MAX),
        dateStr: todayDateStr(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMemberInfo(
  memberId: string,
  input: {
    name: string;
    phone: string;
    skillLevel: SkillLevel;
    membershipType: MembershipType;
    notes: string;
  }
): Promise<void> {
  const path = `members/${memberId}`;
  try {
    await updateDoc(doc(db, 'members', memberId), {
      name: sanitizeStr(input.name, BLUEPRINT_LIMITS.MEMBER_NAME_MAX),
      phone: sanitizePhone(input.phone),
      skillLevel: input.skillLevel,
      membershipType: input.membershipType,
      notes: sanitizeStr(input.notes, BLUEPRINT_LIMITS.NOTES_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function topupMemberDeposit(
  uid: string,
  member: MemberData,
  amount: number,
  method: 'qris' | 'transfer' | 'tunai',
  club: ClubData | null
): Promise<void> {
  const cleanAmount = Math.max(0, Math.round(amount));
  if (cleanAmount <= 0) return;
  const path = `members/${member.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'members', member.id), {
      depositBalance: member.depositBalance + cleanAmount,
      updatedAt: serverTimestamp(),
    });

    const txId = generateDocId('tx');
    batch.set(doc(db, 'transactions', txId), {
      ownerId: uid,
      sessionId: '',
      memberId: member.id,
      participantName: member.name.slice(0, BLUEPRINT_LIMITS.MEMBER_NAME_MAX),
      type: 'topup_deposit',
      method,
      amount: cleanAmount,
      description: `Top-up deposit ${member.name}`.slice(0, BLUEPRINT_LIMITS.TX_DESC_MAX),
      dateStr: todayDateStr(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (club) {
      batch.update(doc(db, 'clubs', uid), {
        kasBalance: club.kasBalance + cleanAmount,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeMember(memberId: string): Promise<void> {
  const path = `members/${memberId}`;
  try {
    await deleteDoc(doc(db, 'members', memberId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Sessions ---

export function subscribeSessions(
  uid: string,
  onData: (sessions: SessionData[]) => void
): () => void {
  const path = 'sessions';
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: SessionData[] = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SessionData, 'id'>),
        }))
        .sort((a, b) => b.dateStr.localeCompare(a.dateStr));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function createSession(
  uid: string,
  input: {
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
  }
): Promise<string> {
  const id = generateDocId('ses');
  const path = `sessions/${id}`;
  try {
    await setDoc(doc(db, 'sessions', id), {
      ownerId: uid,
      title: sanitizeStr(input.title, BLUEPRINT_LIMITS.SESSION_TITLE_MAX),
      venue: sanitizeStr(input.venue, BLUEPRINT_LIMITS.VENUE_MAX),
      courtLabel: sanitizeStr(input.courtLabel, BLUEPRINT_LIMITS.COURT_LABEL_MAX),
      dateStr: input.dateStr,
      startTime: input.startTime,
      endTime: input.endTime,
      maxPlayers: Math.min(BLUEPRINT_LIMITS.MAX_PLAYERS_MAX, Math.max(BLUEPRINT_LIMITS.MAX_PLAYERS_MIN, Math.round(input.maxPlayers))),
      splitMode: input.splitMode,
      courtFee: Math.max(0, Number(input.courtFee) || 0),
      shuttlePrice: Math.max(0, Number(input.shuttlePrice) || 0),
      shuttleCount: Math.min(BLUEPRINT_LIMITS.SHUTTLE_COUNT_MAX, Math.max(0, Math.round(input.shuttleCount) || 0)),
      extraFee: Math.max(0, Number(input.extraFee) || 0),
      memberRate: Math.max(0, Number(input.memberRate) || 0),
      guestRate: Math.max(0, Number(input.guestRate) || 0),
      confirmedCount: 0,
      paidCount: 0,
      totalBilled: 0,
      totalCollected: 0,
      status: 'terjadwal',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSessionAndRecalculate(
  session: SessionData,
  participants: ParticipantData[],
  patch: Partial<
    Pick<
      SessionData,
      | 'title'
      | 'venue'
      | 'courtLabel'
      | 'dateStr'
      | 'startTime'
      | 'endTime'
      | 'maxPlayers'
      | 'splitMode'
      | 'courtFee'
      | 'shuttlePrice'
      | 'shuttleCount'
      | 'extraFee'
      | 'memberRate'
      | 'guestRate'
    >
  >
): Promise<void> {
  const path = `sessions/${session.id}`;
  try {
    const mergedSession: SessionData = {
      ...session,
      ...patch,
      title: sanitizeStr(patch.title ?? session.title, BLUEPRINT_LIMITS.SESSION_TITLE_MAX),
      venue: sanitizeStr(patch.venue ?? session.venue, BLUEPRINT_LIMITS.VENUE_MAX),
      courtLabel: sanitizeStr(patch.courtLabel ?? session.courtLabel, BLUEPRINT_LIMITS.COURT_LABEL_MAX),
      maxPlayers: Math.min(
        BLUEPRINT_LIMITS.MAX_PLAYERS_MAX,
        Math.max(BLUEPRINT_LIMITS.MAX_PLAYERS_MIN, Math.round(patch.maxPlayers ?? session.maxPlayers))
      ),
      courtFee: Math.max(0, Number(patch.courtFee ?? session.courtFee) || 0),
      shuttlePrice: Math.max(0, Number(patch.shuttlePrice ?? session.shuttlePrice) || 0),
      shuttleCount: Math.min(
        BLUEPRINT_LIMITS.SHUTTLE_COUNT_MAX,
        Math.max(0, Math.round(patch.shuttleCount ?? session.shuttleCount) || 0)
      ),
      extraFee: Math.max(0, Number(patch.extraFee ?? session.extraFee) || 0),
      memberRate: Math.max(0, Number(patch.memberRate ?? session.memberRate) || 0),
      guestRate: Math.max(0, Number(patch.guestRate ?? session.guestRate) || 0),
    };

    const billing = calculateSessionBilling(mergedSession, participants);
    const batch = writeBatch(db);

    for (const upd of billing.participantUpdates) {
      const existingP = participants.find((p) => p.id === upd.participantId);
      if (!existingP) continue;
      if (existingP.feeDue !== upd.feeDue || existingP.paymentStatus !== upd.paymentStatus) {
        batch.update(doc(db, 'sessions', session.id, 'participants', upd.participantId), {
          feeDue: upd.feeDue,
          paymentStatus: upd.paymentStatus,
          updatedAt: serverTimestamp(),
        });
      }
    }

    batch.update(doc(db, 'sessions', session.id), {
      title: mergedSession.title,
      venue: mergedSession.venue,
      courtLabel: mergedSession.courtLabel,
      dateStr: mergedSession.dateStr,
      startTime: mergedSession.startTime,
      endTime: mergedSession.endTime,
      maxPlayers: mergedSession.maxPlayers,
      splitMode: mergedSession.splitMode,
      courtFee: mergedSession.courtFee,
      shuttlePrice: mergedSession.shuttlePrice,
      shuttleCount: mergedSession.shuttleCount,
      extraFee: mergedSession.extraFee,
      memberRate: mergedSession.memberRate,
      guestRate: mergedSession.guestRate,
      paidCount: billing.paidCount,
      totalBilled: billing.totalBilled,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function transitionSessionStatus(
  sessionId: string,
  status: SessionStatus
): Promise<void> {
  const path = `sessions/${sessionId}`;
  try {
    await updateDoc(doc(db, 'sessions', sessionId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSessionAndParticipants(
  sessionId: string,
  participants: ParticipantData[]
): Promise<void> {
  const path = `sessions/${sessionId}`;
  try {
    const batch = writeBatch(db);
    for (const p of participants) {
      batch.delete(doc(db, 'sessions', sessionId, 'participants', p.id));
    }
    batch.delete(doc(db, 'sessions', sessionId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Participants ---

export function subscribeParticipants(
  uid: string,
  sessionId: string,
  onData: (participants: ParticipantData[]) => void
): () => void {
  const path = `sessions/${sessionId}/participants`;
  const q = query(
    collection(db, 'sessions', sessionId, 'participants'),
    where('ownerId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: ParticipantData[] = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ParticipantData, 'id'>),
        }))
        .sort((a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function fetchParticipantsForSession(
  uid: string,
  sessionId: string
): Promise<ParticipantData[]> {
  const path = `sessions/${sessionId}/participants`;
  try {
    const q = query(
      collection(db, 'sessions', sessionId, 'participants'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ParticipantData, 'id'>),
      }))
      .sort((a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addParticipantToSession(
  uid: string,
  session: SessionData,
  existingParticipants: ParticipantData[],
  input: {
    memberId: string;
    name: string;
    phone: string;
    skillLevel: SkillLevel;
    membershipType: MembershipType;
  }
): Promise<void> {
  const pId = generateDocId('prt');
  const path = `sessions/${session.id}/participants/${pId}`;
  try {
    const activeCount = existingParticipants.filter(
      (p) => p.attendanceStatus === 'terdaftar' || p.attendanceStatus === 'hadir'
    ).length;
    const attendanceStatus: AttendanceStatus =
      activeCount >= session.maxPlayers ? 'waitlist' : 'terdaftar';

    const tempParticipant: ParticipantData = {
      id: pId,
      ownerId: uid,
      sessionId: session.id,
      memberId: input.memberId || '',
      name: sanitizeStr(input.name, BLUEPRINT_LIMITS.MEMBER_NAME_MAX),
      phone: sanitizePhone(input.phone),
      skillLevel: input.skillLevel,
      membershipType: input.membershipType,
      attendanceStatus,
      gamesPlayed: 0,
      feeDue: 0,
      feePaid: 0,
      paymentStatus: attendanceStatus === 'waitlist' ? 'tidak_ditagih' : 'belum_bayar',
      paymentMethod: 'belum',
      paidAtStr: '',
    };

    const nextList = [...existingParticipants, tempParticipant];
    const billing = calculateSessionBilling(session, nextList);
    const newComputed = billing.participantUpdates.find((u) => u.participantId === pId);

    const batch = writeBatch(db);
    batch.set(doc(db, 'sessions', session.id, 'participants', pId), {
      ownerId: uid,
      sessionId: session.id,
      memberId: tempParticipant.memberId,
      name: tempParticipant.name,
      phone: tempParticipant.phone,
      skillLevel: tempParticipant.skillLevel,
      membershipType: tempParticipant.membershipType,
      attendanceStatus: tempParticipant.attendanceStatus,
      gamesPlayed: 0,
      feeDue: newComputed?.feeDue ?? 0,
      feePaid: 0,
      paymentStatus: newComputed?.paymentStatus ?? tempParticipant.paymentStatus,
      paymentMethod: 'belum',
      paidAtStr: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Update existing participants if their split fee changed
    for (const upd of billing.participantUpdates) {
      if (upd.participantId === pId) continue;
      const old = existingParticipants.find((p) => p.id === upd.participantId);
      if (old && (old.feeDue !== upd.feeDue || old.paymentStatus !== upd.paymentStatus)) {
        batch.update(doc(db, 'sessions', session.id, 'participants', upd.participantId), {
          feeDue: upd.feeDue,
          paymentStatus: upd.paymentStatus,
          updatedAt: serverTimestamp(),
        });
      }
    }

    batch.update(doc(db, 'sessions', session.id), {
      confirmedCount: billing.confirmedCount,
      paidCount: billing.paidCount,
      totalBilled: billing.totalBilled,
      totalCollected: billing.totalCollected,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateParticipantAttendanceOrGames(
  session: SessionData,
  existingParticipants: ParticipantData[],
  participantId: string,
  changes: {
    attendanceStatus?: AttendanceStatus;
    gamesPlayed?: number;
  }
): Promise<void> {
  const path = `sessions/${session.id}/participants/${participantId}`;
  try {
    const nextList = existingParticipants.map((p) =>
      p.id === participantId
        ? {
            ...p,
            attendanceStatus: changes.attendanceStatus ?? p.attendanceStatus,
            gamesPlayed: Math.min(
              BLUEPRINT_LIMITS.GAMES_PLAYED_MAX,
              Math.max(0, changes.gamesPlayed ?? p.gamesPlayed)
            ),
          }
        : p
    );

    const billing = calculateSessionBilling(session, nextList);
    const batch = writeBatch(db);

    for (const p of nextList) {
      const upd = billing.participantUpdates.find((u) => u.participantId === p.id);
      if (!upd) continue;
      if (p.id === participantId) {
        batch.update(doc(db, 'sessions', session.id, 'participants', p.id), {
          attendanceStatus: p.attendanceStatus,
          gamesPlayed: p.gamesPlayed,
          feeDue: upd.feeDue,
          paymentStatus: upd.paymentStatus,
          updatedAt: serverTimestamp(),
        });
      } else {
        const old = existingParticipants.find((o) => o.id === p.id);
        if (old && (old.feeDue !== upd.feeDue || old.paymentStatus !== upd.paymentStatus)) {
          batch.update(doc(db, 'sessions', session.id, 'participants', p.id), {
            feeDue: upd.feeDue,
            paymentStatus: upd.paymentStatus,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    batch.update(doc(db, 'sessions', session.id), {
      confirmedCount: billing.confirmedCount,
      paidCount: billing.paidCount,
      totalBilled: billing.totalBilled,
      totalCollected: billing.totalCollected,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeParticipantFromSession(
  session: SessionData,
  existingParticipants: ParticipantData[],
  participantId: string
): Promise<void> {
  const path = `sessions/${session.id}/participants/${participantId}`;
  try {
    const remaining = existingParticipants.filter((p) => p.id !== participantId);
    const billing = calculateSessionBilling(session, remaining);
    const batch = writeBatch(db);

    batch.delete(doc(db, 'sessions', session.id, 'participants', participantId));

    for (const upd of billing.participantUpdates) {
      const old = remaining.find((p) => p.id === upd.participantId);
      if (old && (old.feeDue !== upd.feeDue || old.paymentStatus !== upd.paymentStatus)) {
        batch.update(doc(db, 'sessions', session.id, 'participants', upd.participantId), {
          feeDue: upd.feeDue,
          paymentStatus: upd.paymentStatus,
          updatedAt: serverTimestamp(),
        });
      }
    }

    batch.update(doc(db, 'sessions', session.id), {
      confirmedCount: billing.confirmedCount,
      paidCount: billing.paidCount,
      totalBilled: billing.totalBilled,
      totalCollected: billing.totalCollected,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordParticipantPayment(
  uid: string,
  session: SessionData,
  existingParticipants: ParticipantData[],
  participant: ParticipantData,
  amountToPay: number,
  method: Exclude<PaymentMethod, 'belum'>,
  linkedMember: MemberData | null,
  club: ClubData | null
): Promise<void> {
  const cleanAmount = Math.max(0, Math.round(amountToPay));
  if (cleanAmount <= 0) return;

  const path = `sessions/${session.id}/participants/${participant.id}`;
  try {
    if (method === 'deposit' && (!linkedMember || linkedMember.depositBalance < cleanAmount)) {
      throw new Error('Saldo deposit member tidak mencukupi.');
    }

    const newFeePaid = participant.feePaid + cleanAmount;
    const newStatus = derivePaymentStatus(
      participant.attendanceStatus,
      participant.feeDue,
      newFeePaid
    );

    const updatedList = existingParticipants.map((p) =>
      p.id === participant.id
        ? {
            ...p,
            feePaid: newFeePaid,
            paymentStatus: newStatus,
            paymentMethod: method,
          }
        : p
    );
    const billing = calculateSessionBilling(session, updatedList);

    const batch = writeBatch(db);
    batch.update(doc(db, 'sessions', session.id, 'participants', participant.id), {
      feePaid: newFeePaid,
      paymentStatus: newStatus,
      paymentMethod: method,
      paidAtStr: todayDateStr(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'sessions', session.id), {
      confirmedCount: billing.confirmedCount,
      paidCount: billing.paidCount,
      totalBilled: billing.totalBilled,
      totalCollected: billing.totalCollected,
      updatedAt: serverTimestamp(),
    });

    if (method === 'deposit' && linkedMember) {
      batch.update(doc(db, 'members', linkedMember.id), {
        depositBalance: linkedMember.depositBalance - cleanAmount,
        updatedAt: serverTimestamp(),
      });
    } else if (club) {
      batch.update(doc(db, 'clubs', uid), {
        kasBalance: club.kasBalance + cleanAmount,
        updatedAt: serverTimestamp(),
      });
    }

    const txId = generateDocId('tx');
    batch.set(doc(db, 'transactions', txId), {
      ownerId: uid,
      sessionId: session.id,
      memberId: participant.memberId || '',
      participantName: participant.name.slice(0, BLUEPRINT_LIMITS.MEMBER_NAME_MAX),
      type: method === 'deposit' ? 'potong_deposit' : 'iuran_sesi',
      method,
      amount: cleanAmount,
      description: `Iuran ${session.title} - ${participant.name}`.slice(0, BLUEPRINT_LIMITS.TX_DESC_MAX),
      dateStr: todayDateStr(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function autoDeductDepositsForSession(
  uid: string,
  session: SessionData,
  participants: ParticipantData[],
  members: MemberData[]
): Promise<number> {
  const path = `sessions/${session.id}/participants`;
  try {
    const memberMap = new Map(members.map((m) => [m.id, { ...m }]));
    const batch = writeBatch(db);
    let processedCount = 0;

    const updatedParticipants = participants.map((p) => ({ ...p }));

    for (const p of updatedParticipants) {
      if (
        (p.attendanceStatus !== 'terdaftar' && p.attendanceStatus !== 'hadir') ||
        p.paymentStatus === 'lunas' ||
        !p.memberId
      ) {
        continue;
      }

      const remaining = Math.max(0, p.feeDue - p.feePaid);
      if (remaining <= 0) continue;

      const mem = memberMap.get(p.memberId);
      if (!mem || mem.depositBalance < remaining) continue;

      // Deduct from member balance in memory and batch
      mem.depositBalance -= remaining;
      p.feePaid += remaining;
      p.paymentStatus = 'lunas';
      p.paymentMethod = 'deposit';
      p.paidAtStr = todayDateStr();
      processedCount += 1;

      batch.update(doc(db, 'sessions', session.id, 'participants', p.id), {
        feePaid: p.feePaid,
        paymentStatus: 'lunas',
        paymentMethod: 'deposit',
        paidAtStr: p.paidAtStr,
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, 'members', mem.id), {
        depositBalance: mem.depositBalance,
        updatedAt: serverTimestamp(),
      });

      const txId = generateDocId('tx');
      batch.set(doc(db, 'transactions', txId), {
        ownerId: uid,
        sessionId: session.id,
        memberId: mem.id,
        participantName: p.name.slice(0, BLUEPRINT_LIMITS.MEMBER_NAME_MAX),
        type: 'potong_deposit',
        method: 'deposit',
        amount: remaining,
        description: `Auto-potong deposit ${session.title} - ${p.name}`.slice(
          0,
          BLUEPRINT_LIMITS.TX_DESC_MAX
        ),
        dateStr: todayDateStr(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (processedCount === 0) return 0;

    const billing = calculateSessionBilling(session, updatedParticipants);
    batch.update(doc(db, 'sessions', session.id), {
      confirmedCount: billing.confirmedCount,
      paidCount: billing.paidCount,
      totalBilled: billing.totalBilled,
      totalCollected: billing.totalCollected,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return processedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function incrementShuttleAndRecalculate(
  session: SessionData,
  participants: ParticipantData[],
  delta: number
): Promise<void> {
  const nextCount = Math.min(
    BLUEPRINT_LIMITS.SHUTTLE_COUNT_MAX,
    Math.max(0, session.shuttleCount + delta)
  );
  if (nextCount === session.shuttleCount) return;

  const path = `sessions/${session.id}`;
  try {
    const nextSession: SessionData = { ...session, shuttleCount: nextCount };
    const billing = calculateSessionBilling(nextSession, participants);
    const batch = writeBatch(db);

    for (const upd of billing.participantUpdates) {
      const old = participants.find((p) => p.id === upd.participantId);
      if (old && (old.feeDue !== upd.feeDue || old.paymentStatus !== upd.paymentStatus)) {
        batch.update(doc(db, 'sessions', session.id, 'participants', upd.participantId), {
          feeDue: upd.feeDue,
          paymentStatus: upd.paymentStatus,
          updatedAt: serverTimestamp(),
        });
      }
    }

    batch.update(doc(db, 'sessions', session.id), {
      shuttleCount: nextCount,
      confirmedCount: billing.confirmedCount,
      paidCount: billing.paidCount,
      totalBilled: billing.totalBilled,
      totalCollected: billing.totalCollected,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Transactions ---

export function subscribeTransactions(
  uid: string,
  onData: (transactions: TransactionData[]) => void
): () => void {
  const path = 'transactions';
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: TransactionData[] = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TransactionData, 'id'>),
        }))
        .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function createExpenseTransaction(
  uid: string,
  input: {
    description: string;
    amount: number;
    method: 'qris' | 'transfer' | 'tunai';
    dateStr: string;
  },
  club: ClubData | null
): Promise<void> {
  const cleanAmount = Math.max(0, Math.round(input.amount));
  if (cleanAmount <= 0) return;
  const txId = generateDocId('tx');
  const path = `transactions/${txId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'transactions', txId), {
      ownerId: uid,
      sessionId: '',
      memberId: '',
      participantName: club?.name.slice(0, BLUEPRINT_LIMITS.MEMBER_NAME_MAX) || 'Kas Klub',
      type: 'pengeluaran_kas',
      method: input.method,
      amount: cleanAmount,
      description: sanitizeStr(input.description, BLUEPRINT_LIMITS.TX_DESC_MAX) || 'Pengeluaran kas',
      dateStr: input.dateStr || todayDateStr(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (club) {
      batch.update(doc(db, 'clubs', uid), {
        kasBalance: club.kasBalance - cleanAmount,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- Explicit User-Triggered Sample Seeding (<= 10 docs) ---

export async function seedSampleWorkspace(uid: string): Promise<void> {
  const path = 'sessions';
  try {
    const batch1 = writeBatch(db);
    const today = todayDateStr();

    const m1 = generateDocId('mem');
    const m2 = generateDocId('mem');
    const m3 = generateDocId('mem');
    const m4 = generateDocId('mem');

    batch1.set(doc(db, 'members', m1), {
      ownerId: uid,
      name: 'Bagas Pratama',
      phone: '081288901122',
      skillLevel: 'lanjutan',
      membershipType: 'member',
      depositBalance: 150000,
      totalSessions: 8,
      notes: 'Pemain tetap Selasa malam',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch1.set(doc(db, 'members', m2), {
      ownerId: uid,
      name: 'Nadia Kusuma',
      phone: '081344556677',
      skillLevel: 'menengah',
      membershipType: 'member',
      depositBalance: 90000,
      totalSessions: 6,
      notes: 'Langganan deposit bulanan',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch1.set(doc(db, 'members', m3), {
      ownerId: uid,
      name: 'Rizky Darmawan',
      phone: '085611223344',
      skillLevel: 'menengah',
      membershipType: 'member',
      depositBalance: 20000,
      totalSessions: 4,
      notes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch1.set(doc(db, 'members', m4), {
      ownerId: uid,
      name: 'Sinta Wijaya',
      phone: '081900223311',
      skillLevel: 'pemula',
      membershipType: 'tamu',
      depositBalance: 0,
      totalSessions: 1,
      notes: 'Tamu undangan',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const s1 = generateDocId('ses');
    batch1.set(doc(db, 'sessions', s1), {
      ownerId: uid,
      title: 'Mabar Rutin Selasa Malam',
      venue: 'GOR Bulutangkis Utama',
      courtLabel: 'Lapangan 1 & 2',
      dateStr: today,
      startTime: '19:00',
      endTime: '22:00',
      maxPlayers: 12,
      splitMode: 'equal_split',
      courtFee: 160000,
      shuttlePrice: 15000,
      shuttleCount: 4,
      extraFee: 0,
      memberRate: 35000,
      guestRate: 45000,
      confirmedCount: 4,
      paidCount: 1,
      totalBilled: 220000,
      totalCollected: 55000,
      status: 'berlangsung',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch1.commit();

    const batch2 = writeBatch(db);
    const p1 = generateDocId('prt');
    const p2 = generateDocId('prt');
    const p3 = generateDocId('prt');
    const p4 = generateDocId('prt');

    batch2.set(doc(db, 'sessions', s1, 'participants', p1), {
      ownerId: uid,
      sessionId: s1,
      memberId: m1,
      name: 'Bagas Pratama',
      phone: '081288901122',
      skillLevel: 'lanjutan',
      membershipType: 'member',
      attendanceStatus: 'hadir',
      gamesPlayed: 3,
      feeDue: 55000,
      feePaid: 55000,
      paymentStatus: 'lunas',
      paymentMethod: 'qris',
      paidAtStr: today,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch2.set(doc(db, 'sessions', s1, 'participants', p2), {
      ownerId: uid,
      sessionId: s1,
      memberId: m2,
      name: 'Nadia Kusuma',
      phone: '081344556677',
      skillLevel: 'menengah',
      membershipType: 'member',
      attendanceStatus: 'hadir',
      gamesPlayed: 3,
      feeDue: 55000,
      feePaid: 0,
      paymentStatus: 'belum_bayar',
      paymentMethod: 'belum',
      paidAtStr: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch2.set(doc(db, 'sessions', s1, 'participants', p3), {
      ownerId: uid,
      sessionId: s1,
      memberId: m3,
      name: 'Rizky Darmawan',
      phone: '085611223344',
      skillLevel: 'menengah',
      membershipType: 'member',
      attendanceStatus: 'terdaftar',
      gamesPlayed: 2,
      feeDue: 55000,
      feePaid: 0,
      paymentStatus: 'belum_bayar',
      paymentMethod: 'belum',
      paidAtStr: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch2.set(doc(db, 'sessions', s1, 'participants', p4), {
      ownerId: uid,
      sessionId: s1,
      memberId: m4,
      name: 'Sinta Wijaya',
      phone: '081900223311',
      skillLevel: 'pemula',
      membershipType: 'tamu',
      attendanceStatus: 'hadir',
      gamesPlayed: 2,
      feeDue: 55000,
      feePaid: 0,
      paymentStatus: 'belum_bayar',
      paymentMethod: 'belum',
      paidAtStr: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const tx1 = generateDocId('tx');
    batch2.set(doc(db, 'transactions', tx1), {
      ownerId: uid,
      sessionId: s1,
      memberId: m1,
      participantName: 'Bagas Pratama',
      type: 'iuran_sesi',
      method: 'qris',
      amount: 55000,
      description: 'Iuran Mabar Rutin Selasa Malam - Bagas Pratama',
      dateStr: today,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch2.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
