import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, query, where, setDoc, updateDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import fs from 'node:fs';

let testEnv: RulesTestEnvironment;

export async function runSecurityTests() {
  testEnv = await initializeTestEnvironment({
    projectId: 'mabarhost-security-test',
    firestore: {
      rules: fs.readFileSync('firestore.rules', 'utf8'),
    },
  });

  const hostCtx = testEnv.authenticatedContext('host_1', { email: 'host@example.com', email_verified: true });
  const attackerCtx = testEnv.authenticatedContext('attacker_1', { email: 'attacker@example.com', email_verified: true });
  const unverifiedCtx = testEnv.authenticatedContext('unverified_1', { email: 'unverified@example.com', email_verified: false });

  const hostDb = hostCtx.firestore();
  const attackerDb = attackerCtx.firestore();
  const unverifiedDb = unverifiedCtx.firestore();

  // Seed valid session via host
  await assertSucceeds(
    setDoc(doc(hostDb, 'sessions', 'sess_1'), {
      ownerId: 'host_1',
      title: 'Mabar Selasa',
      venue: 'GOR Senayan',
      courtLabel: 'Court 1',
      dateStr: '2026-12-15',
      startTime: '19:00',
      endTime: '22:00',
      maxPlayers: 16,
      splitMode: 'equal_split',
      courtFee: 300000,
      shuttlePrice: 15000,
      shuttleCount: 10,
      extraFee: 0,
      memberRate: 35000,
      guestRate: 45000,
      confirmedCount: 0,
      paidCount: 0,
      totalBilled: 0,
      totalCollected: 0,
      status: 'terjadwal',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 1. Identity spoofing
  await assertFails(
    setDoc(doc(attackerDb, 'sessions', 'sess_spoof'), {
      ownerId: 'host_1',
      title: 'Spoof',
      venue: 'GOR',
      courtLabel: '1',
      dateStr: '2026-12-15',
      startTime: '19:00',
      endTime: '22:00',
      maxPlayers: 8,
      splitMode: 'equal_split',
      courtFee: 100000,
      shuttlePrice: 15000,
      shuttleCount: 0,
      extraFee: 0,
      memberRate: 30000,
      guestRate: 40000,
      confirmedCount: 0,
      paidCount: 0,
      totalBilled: 0,
      totalCollected: 0,
      status: 'terjadwal',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 2. Shadow field injection
  await assertFails(
    setDoc(doc(hostDb, 'members', 'mem_shadow'), {
      ownerId: 'host_1',
      name: 'Budi',
      phone: '08123456789',
      skillLevel: 'menengah',
      membershipType: 'member',
      depositBalance: 0,
      totalSessions: 0,
      notes: '',
      isAdmin: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 3. Unverified email write
  await assertFails(
    setDoc(doc(unverifiedDb, 'members', 'mem_unv'), {
      ownerId: 'unverified_1',
      name: 'Andi',
      phone: '',
      skillLevel: 'pemula',
      membershipType: 'tamu',
      depositBalance: 0,
      totalSessions: 0,
      notes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 4. Client timestamp forgery
  await assertFails(
    setDoc(doc(hostDb, 'members', 'mem_ts'), {
      ownerId: 'host_1',
      name: 'Citra',
      phone: '',
      skillLevel: 'pemula',
      membershipType: 'member',
      depositBalance: 0,
      totalSessions: 0,
      notes: '',
      createdAt: Timestamp.fromDate(new Date('2020-01-01')),
      updatedAt: serverTimestamp(),
    })
  );

  // 5. Path ID poisoning
  await assertFails(
    setDoc(doc(hostDb, 'members', 'bad$$id'), {
      ownerId: 'host_1',
      name: 'Citra',
      phone: '',
      skillLevel: 'pemula',
      membershipType: 'member',
      depositBalance: 0,
      totalSessions: 0,
      notes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 6. Cross-tenant list
  await assertFails(getDocs(collection(attackerDb, 'members')));
  await assertSucceeds(getDocs(query(collection(hostDb, 'members'), where('ownerId', '==', 'host_1'))));

  // 7. Orphan participant
  await assertFails(
    setDoc(doc(hostDb, 'sessions', 'missing_sess', 'participants', 'p1'), {
      ownerId: 'host_1',
      sessionId: 'missing_sess',
      memberId: '',
      name: 'Orphan',
      phone: '',
      skillLevel: 'pemula',
      membershipType: 'tamu',
      attendanceStatus: 'terdaftar',
      gamesPlayed: 0,
      feeDue: 35000,
      feePaid: 0,
      paymentStatus: 'belum_bayar',
      paymentMethod: 'belum',
      paidAtStr: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 8. Session ID mismatch
  await assertFails(
    setDoc(doc(hostDb, 'sessions', 'sess_1', 'participants', 'p1'), {
      ownerId: 'host_1',
      sessionId: 'sess_other',
      memberId: '',
      name: 'Mismatch',
      phone: '',
      skillLevel: 'pemula',
      membershipType: 'tamu',
      attendanceStatus: 'terdaftar',
      gamesPlayed: 0,
      feeDue: 35000,
      feePaid: 0,
      paymentStatus: 'belum_bayar',
      paymentMethod: 'belum',
      paidAtStr: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 9. Value poisoning on participant update
  await assertSucceeds(
    setDoc(doc(hostDb, 'sessions', 'sess_1', 'participants', 'p1'), {
      ownerId: 'host_1',
      sessionId: 'sess_1',
      memberId: '',
      name: 'Dian',
      phone: '',
      skillLevel: 'menengah',
      membershipType: 'member',
      attendanceStatus: 'terdaftar',
      gamesPlayed: 0,
      feeDue: 35000,
      feePaid: 0,
      paymentStatus: 'belum_bayar',
      paymentMethod: 'belum',
      paidAtStr: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(doc(hostDb, 'sessions', 'sess_1', 'participants', 'p1'), {
      feeDue: -1000,
      updatedAt: serverTimestamp(),
    })
  );

  // 10. Ghost key / immutable ownerId update
  await assertFails(
    updateDoc(doc(hostDb, 'sessions', 'sess_1'), {
      ownerId: 'attacker_1',
      updatedAt: serverTimestamp(),
    })
  );

  // 11. Terminal state locking
  await assertSucceeds(
    updateDoc(doc(hostDb, 'sessions', 'sess_1'), {
      status: 'arsip',
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(doc(hostDb, 'sessions', 'sess_1'), {
      courtFee: 500000,
      updatedAt: serverTimestamp(),
    })
  );

  // 12. Resource exhaustion (oversized notes)
  await assertFails(
    setDoc(doc(hostDb, 'members', 'mem_big'), {
      ownerId: 'host_1',
      name: 'Eka',
      phone: '',
      skillLevel: 'pemula',
      membershipType: 'member',
      depositBalance: 0,
      totalSessions: 0,
      notes: 'x'.repeat(500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  await assertFails(getDoc(doc(attackerDb, 'sessions', 'sess_1')));
  await testEnv.cleanup();
}
