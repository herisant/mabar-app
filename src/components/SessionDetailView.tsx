import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Edit3,
  Lock,
  Minus,
  Plus,
  Shuffle,
  Trash2,
  UserPlus,
  Wallet,
} from 'lucide-react';
import {
  AttendanceStatus,
  ClubData,
  MemberData,
  MembershipType,
  ParticipantData,
  PaymentMethod,
  SessionData,
  SessionStatus,
  SkillLevel,
} from '../types';
import {
  buildWhatsAppPersonalBill,
  buildWhatsAppSessionSummary,
  calculateSessionBilling,
  DoublesMatch,
  formatIDR,
  formatShortDate,
  generateDoublePairings,
  skillLabel,
  splitModeLabel,
} from '../utils/billing';
import { PaymentModal, SessionFormModal, SessionFormValues } from './Modals';
import {
  addParticipantToSession,
  autoDeductDepositsForSession,
  deleteSessionAndParticipants,
  incrementShuttleAndRecalculate,
  recordParticipantPayment,
  removeParticipantFromSession,
  transitionSessionStatus,
  updateParticipantAttendanceOrGames,
  updateSessionAndRecalculate,
} from '../services/firestoreService';

interface SessionDetailViewProps {
  uid: string;
  session: SessionData;
  participants: ParticipantData[];
  loadingParticipants: boolean;
  members: MemberData[];
  club: ClubData | null;
  onBack: () => void;
  onNotify: (message: string) => void;
}

type DetailTab = 'peserta' | 'biaya' | 'rotasi';

export function SessionDetailView({
  uid,
  session,
  participants,
  loadingParticipants,
  members,
  club,
  onBack,
  onNotify,
}: SessionDetailViewProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>('peserta');
  const [showEditModal, setShowEditModal] = useState(false);
  const [payingParticipant, setPayingParticipant] = useState<ParticipantData | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  // Quick-add participant state
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestSkill, setGuestSkill] = useState<SkillLevel>('menengah');
  const [guestType, setGuestType] = useState<MembershipType>('tamu');
  const [addingMode, setAddingMode] = useState<'member' | 'guest'>('member');

  // Court rotation state
  const [courtCount, setCourtCount] = useState(2);
  const [pairings, setPairings] = useState<{ matches: DoublesMatch[]; bench: ParticipantData[] } | null>(
    null
  );

  const isLocked = session.status === 'arsip';
  const billing = useMemo(() => calculateSessionBilling(session, participants), [session, participants]);
  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  // Members not yet added to this session
  const availableMembers = useMemo(() => {
    const existingMemberIds = new Set(participants.map((p) => p.memberId).filter(Boolean));
    return members.filter((m) => !existingMemberIds.has(m.id));
  }, [members, participants]);

  // Eligible for one-click Auto-Potong Deposit
  const eligibleAutoDepositCount = useMemo(() => {
    return participants.filter((p) => {
      if (
        (p.attendanceStatus !== 'terdaftar' && p.attendanceStatus !== 'hadir') ||
        p.paymentStatus === 'lunas' ||
        !p.memberId
      ) {
        return false;
      }
      const remaining = Math.max(0, p.feeDue - p.feePaid);
      const mem = memberMap.get(p.memberId);
      return remaining > 0 && Boolean(mem && mem.depositBalance >= remaining);
    }).length;
  }, [participants, memberMap]);

  const handleQuickAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked || busyAction) return;

    if (addingMode === 'member') {
      const mem = memberMap.get(selectedMemberId);
      if (!mem) return;
      setBusyAction(true);
      try {
        await addParticipantToSession(uid, session, participants, {
          memberId: mem.id,
          name: mem.name,
          phone: mem.phone,
          skillLevel: mem.skillLevel,
          membershipType: mem.membershipType,
        });
        setSelectedMemberId('');
        onNotify(`${mem.name} ditambahkan ke sesi & iuran diperbarui.`);
      } finally {
        setBusyAction(false);
      }
    } else {
      if (guestName.trim().length < 2) return;
      setBusyAction(true);
      try {
        await addParticipantToSession(uid, session, participants, {
          memberId: '',
          name: guestName,
          phone: guestPhone,
          skillLevel: guestSkill,
          membershipType: guestType,
        });
        onNotify(`${guestName.trim()} ditambahkan ke sesi & iuran diperbarui.`);
        setGuestName('');
        setGuestPhone('');
      } finally {
        setBusyAction(false);
      }
    }
  };

  const handleShuttleDelta = async (delta: number) => {
    if (isLocked || busyAction) return;
    setBusyAction(true);
    try {
      await incrementShuttleAndRecalculate(session, participants, delta);
      onNotify(`Jumlah kok diperbarui (${Math.max(0, session.shuttleCount + delta)} pcs). Iuran terhitung ulang otomatis.`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleAutoDeduct = async () => {
    if (isLocked || busyAction || eligibleAutoDepositCount === 0) return;
    setBusyAction(true);
    try {
      const count = await autoDeductDepositsForSession(uid, session, participants, members);
      onNotify(`${count} peserta berhasil dilunasi otomatis melalui saldo deposit.`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleCopySummaryWA = async () => {
    const text = buildWhatsAppSessionSummary(session, participants, club);
    await navigator.clipboard.writeText(text);
    onNotify('Rekap jadwal & status iuran disalin untuk WhatsApp.');
  };

  const handleCopyPersonalWA = async (p: ParticipantData) => {
    const text = buildWhatsAppPersonalBill(session, p, club);
    await navigator.clipboard.writeText(text);
    onNotify(`Tagihan personal untuk ${p.name} disalin.`);
  };

  const handleSaveEdit = async (values: SessionFormValues) => {
    await updateSessionAndRecalculate(session, participants, values);
    onNotify('Jadwal sesi & perhitungan iuran berhasil diperbarui.');
  };

  const handleStatusChange = async (nextStatus: SessionStatus) => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      await transitionSessionStatus(session.id, nextStatus);
      onNotify(`Status sesi diubah menjadi "${nextStatus}".`);
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteSession = async () => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      await deleteSessionAndParticipants(session.id, participants);
      onNotify('Sesi mabar telah dihapus.');
      onBack();
    } finally {
      setBusyAction(false);
    }
  };

  const handleGeneratePairings = () => {
    const result = generateDoublePairings(participants, courtCount);
    setPairings(result);
  };

  const handleRecordMatchGames = async (match: DoublesMatch) => {
    if (isLocked || busyAction) return;
    setBusyAction(true);
    try {
      const allFour = [...match.teamA, ...match.teamB];
      for (const player of allFour) {
        await updateParticipantAttendanceOrGames(session, participants, player.id, {
          gamesPlayed: player.gamesPlayed + 1,
        });
      }
      onNotify(`Set main Court ${match.courtIndex} dicatat untuk 4 pemain.`);
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Context & Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali ke Jadwal &amp; Sesi
          </button>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
              {session.title}
            </h1>
            {isLocked && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                <Lock className="w-3.5 h-3.5" />
                Diarsipkan (Terkunci)
              </span>
            )}
          </div>
          <p className="text-sm text-slate-600 tabular-nums">
            {formatShortDate(session.dateStr)} · {session.startTime}–{session.endTime} · {session.venue} ({session.courtLabel})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopySummaryWA}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <ClipboardCopy className="w-3.5 h-3.5" />
            Salin Rekap WA
          </button>

          {!isLocked && (
            <button
              type="button"
              onClick={() => setShowEditModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit Jadwal &amp; Biaya
            </button>
          )}

          {!isLocked && (
            <select
              aria-label="Ubah status sesi"
              value={session.status}
              onChange={(e) => handleStatusChange(e.target.value as SessionStatus)}
              disabled={busyAction}
              className="px-3 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="terjadwal">Status: Terjadwal</option>
              <option value="berlangsung">Status: Berlangsung</option>
              <option value="selesai">Status: Selesai</option>
              <option value="arsip">Status: Arsip (Kunci)</option>
            </select>
          )}
        </div>
      </div>

      {/* Live Billing & Shuttlecock Strip */}
      <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <p className="text-xs text-slate-500">Total Biaya Sesi</p>
          <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums mt-1">
            {formatIDR(billing.totalSessionCost)}
          </p>
          <p className="text-xs text-slate-500 tabular-nums mt-0.5">
            Lap. {formatIDR(session.courtFee)} · Kok {formatIDR(billing.totalShuttleCost)}
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs text-slate-500">Shuttlecock Terpakai</p>
          <div className="flex items-center gap-2 mt-1">
            <button
              type="button"
              disabled={isLocked || busyAction || session.shuttleCount <= 0}
              onClick={() => handleShuttleDelta(-1)}
              aria-label="Kurangi kok"
              className="w-7 h-7 flex items-center justify-center border border-slate-300 rounded-md text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-lg font-semibold text-slate-900 tabular-nums min-w-[2.5rem] text-center">
              {session.shuttleCount}
            </span>
            <button
              type="button"
              disabled={isLocked || busyAction}
              onClick={() => handleShuttleDelta(1)}
              aria-label="Tambah kok"
              className="w-7 h-7 flex items-center justify-center border border-emerald-700 bg-emerald-700 text-white rounded-md hover:bg-emerald-800 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-xs text-slate-500 tabular-nums mt-0.5">
            @ {formatIDR(session.shuttlePrice)} / kok
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs text-slate-500">Peserta Tertagih</p>
          <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums mt-1">
            {billing.billableCount} / {session.maxPlayers}
          </p>
          <p className="text-xs text-slate-500 tabular-nums mt-0.5">
            Est. {formatIDR(billing.perPlayerEstimate)} / orang
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs text-slate-500">Iuran Terkumpul</p>
          <p className="font-mono text-lg font-semibold text-emerald-700 tabular-nums mt-1">
            {formatIDR(billing.totalCollected)}
          </p>
          <p className="text-xs text-slate-500 tabular-nums mt-0.5">
            {billing.paidCount} dari {billing.billableCount} lunas
          </p>
        </div>

        <div className="p-4 col-span-2 lg:col-span-1">
          <p className="text-xs text-slate-500">Sisa Belum Dibayar</p>
          <p
            className={`font-mono text-lg font-semibold tabular-nums mt-1 ${
              billing.outstandingAmount > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {formatIDR(billing.outstandingAmount)}
          </p>
          <p className="text-xs text-slate-500 tabular-nums mt-0.5">
            Total tagihan {formatIDR(billing.totalBilled)}
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('peserta')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'peserta'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Peserta &amp; Iuran ({participants.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('biaya')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'biaya'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Rincian Skema Biaya
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rotasi')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'rotasi'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Rotasi Lapangan
          </button>
        </div>

        {activeTab === 'peserta' && !isLocked && eligibleAutoDepositCount > 0 && (
          <button
            type="button"
            onClick={handleAutoDeduct}
            disabled={busyAction}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <Wallet className="w-3.5 h-3.5" />
            Auto-Potong Deposit ({eligibleAutoDepositCount} Member)
          </button>
        )}
      </div>

      {/* TAB 1: PESERTA & IURAN */}
      {activeTab === 'peserta' && (
        <div className="space-y-5">
          {!isLocked && (
            <form
              onSubmit={handleQuickAddMember}
              className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-emerald-700" />
                  Tambah Peserta ke Sesi
                </p>
                <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                  <button
                    type="button"
                    onClick={() => setAddingMode('member')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                      addingMode === 'member' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Dari Member Klub
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddingMode('guest')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                      addingMode === 'guest' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Tamu / Baru
                  </button>
                </div>
              </div>

              {addingMode === 'member' ? (
                <div className="flex flex-col sm:flex-row gap-3">
                  <select
                    value={selectedMemberId}
                    onChange={(e) => setSelectedMemberId(e.target.value)}
                    className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="">
                      {availableMembers.length > 0
                        ? 'Pilih member klub untuk didaftarkan...'
                        : 'Semua member klub sudah masuk daftar sesi'}
                    </option>
                    {availableMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} · {skillLabel(m.skillLevel)} · Deposit {formatIDR(m.depositBalance)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={!selectedMemberId || busyAction}
                    className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    Daftarkan Member
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Nama peserta..."
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    className="sm:col-span-4 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <input
                    type="tel"
                    placeholder="No. WA (opsional)"
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    className="sm:col-span-3 px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <select
                    value={guestSkill}
                    onChange={(e) => setGuestSkill(e.target.value as SkillLevel)}
                    className="sm:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="pemula">Pemula</option>
                    <option value="menengah">Menengah</option>
                    <option value="lanjutan">Lanjutan</option>
                  </select>
                  <select
                    value={guestType}
                    onChange={(e) => setGuestType(e.target.value as MembershipType)}
                    className="sm:col-span-1 px-2 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="tamu">Tamu</option>
                    <option value="member">Member</option>
                  </select>
                  <button
                    type="submit"
                    disabled={guestName.trim().length < 2 || busyAction}
                    className="sm:col-span-2 px-3 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    Tambah
                  </button>
                </div>
              )}
            </form>
          )}

          {/* Participants Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {loadingParticipants ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
                ))}
              </div>
            ) : participants.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="font-display text-base font-semibold text-slate-900">
                  Belum ada peserta terdaftar
                </p>
                <p className="text-sm text-slate-500">
                  Pilih member klub atau tambahkan pemain tamu di formulir di atas. Iuran akan dihitung otomatis.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                      <th className="py-2.5 px-4">Peserta</th>
                      <th className="py-2.5 px-3">Kehadiran</th>
                      {session.splitMode === 'court_plus_shuttle' && (
                        <th className="py-2.5 px-3 text-center">Set Main</th>
                      )}
                      <th className="py-2.5 px-3 text-right">Iuran</th>
                      <th className="py-2.5 px-3 text-right">Dibayar</th>
                      <th className="py-2.5 px-3">Status Pembayaran</th>
                      <th className="py-2.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {participants.map((p, idx) => {
                      const linkedMem = p.memberId ? memberMap.get(p.memberId) ?? null : null;
                      return (
                        <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-slate-900">
                              <span className="font-mono text-xs text-slate-400 mr-2 tabular-nums">
                                {idx + 1}.
                              </span>
                              {p.name}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {p.membershipType === 'member' ? 'Member' : 'Tamu'} · {skillLabel(p.skillLevel)}
                              {linkedMem && ` · Deposit ${formatIDR(linkedMem.depositBalance)}`}
                            </div>
                          </td>

                          <td className="py-2.5 px-3">
                            <select
                              aria-label={`Kehadiran ${p.name}`}
                              disabled={isLocked || busyAction}
                              value={p.attendanceStatus}
                              onChange={(e) =>
                                updateParticipantAttendanceOrGames(session, participants, p.id, {
                                  attendanceStatus: e.target.value as AttendanceStatus,
                                })
                              }
                              className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                            >
                              <option value="terdaftar">Terdaftar</option>
                              <option value="hadir">Hadir</option>
                              <option value="waitlist">Waitlist</option>
                              <option value="batal">Batal</option>
                            </select>
                          </td>

                          {session.splitMode === 'court_plus_shuttle' && (
                            <td className="py-2.5 px-3">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isLocked || busyAction || p.gamesPlayed <= 0}
                                  onClick={() =>
                                    updateParticipantAttendanceOrGames(session, participants, p.id, {
                                      gamesPlayed: p.gamesPlayed - 1,
                                    })
                                  }
                                  className="w-6 h-6 flex items-center justify-center border border-slate-200 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                                >
                                  -
                                </button>
                                <span className="font-mono text-xs font-semibold w-5 text-center tabular-nums">
                                  {p.gamesPlayed}
                                </span>
                                <button
                                  type="button"
                                  disabled={isLocked || busyAction}
                                  onClick={() =>
                                    updateParticipantAttendanceOrGames(session, participants, p.id, {
                                      gamesPlayed: p.gamesPlayed + 1,
                                    })
                                  }
                                  className="w-6 h-6 flex items-center justify-center border border-slate-200 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                                >
                                  +
                                </button>
                              </div>
                            </td>
                          )}

                          <td className="py-2.5 px-3 text-right font-mono text-slate-900 tabular-nums">
                            {formatIDR(p.feeDue)}
                          </td>

                          <td className="py-2.5 px-3 text-right font-mono text-slate-700 tabular-nums">
                            {formatIDR(p.feePaid)}
                          </td>

                          <td className="py-2.5 px-3">
                            {p.paymentStatus === 'lunas' ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Lunas · {p.paymentMethod.toUpperCase()}
                              </span>
                            ) : p.paymentStatus === 'sebagian' ? (
                              <span className="text-xs font-semibold text-amber-700 tabular-nums">
                                Kurang {formatIDR(Math.max(0, p.feeDue - p.feePaid))}
                              </span>
                            ) : p.paymentStatus === 'tidak_ditagih' ? (
                              <span className="text-xs text-slate-400">Tidak ditagih</span>
                            ) : (
                              <span className="text-xs font-semibold text-red-600">Belum bayar</span>
                            )}
                          </td>

                          <td className="py-2.5 px-4">
                            <div className="flex items-center justify-end gap-1.5">
                              {!isLocked &&
                                p.paymentStatus !== 'lunas' &&
                                p.paymentStatus !== 'tidak_ditagih' &&
                                p.feeDue > p.feePaid && (
                                  <button
                                    type="button"
                                    onClick={() => setPayingParticipant(p)}
                                    className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap"
                                  >
                                    Bayar
                                  </button>
                                )}

                              {p.paymentStatus !== 'tidak_ditagih' && p.paymentStatus !== 'lunas' && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyPersonalWA(p)}
                                  title="Salin pesan tagihan WhatsApp"
                                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100"
                                >
                                  <ClipboardCopy className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {!isLocked && (
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={() => removeParticipantFromSession(session, participants, p.id)}
                                  title="Hapus peserta dari sesi"
                                  className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: RINCIAN SKEMA BIAYA */}
      {activeTab === 'biaya' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Komponen Biaya Sesi
            </h2>
            <div className="divide-y divide-slate-200 text-sm">
              <div className="py-3 flex items-center justify-between">
                <span className="text-slate-600">Sewa Lapangan ({session.courtLabel})</span>
                <span className="font-mono font-medium text-slate-900 tabular-nums">
                  {formatIDR(session.courtFee)}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <span className="text-slate-600">
                  Shuttlecock ({session.shuttleCount} pcs × {formatIDR(session.shuttlePrice)})
                </span>
                <span className="font-mono font-medium text-slate-900 tabular-nums">
                  {formatIDR(billing.totalShuttleCost)}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between">
                <span className="text-slate-600">Biaya Tambahan / Air Mineral</span>
                <span className="font-mono font-medium text-slate-900 tabular-nums">
                  {formatIDR(session.extraFee)}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between font-semibold">
                <span className="text-slate-900">Total Pengeluaran Sesi</span>
                <span className="font-mono text-slate-900 tabular-nums">
                  {formatIDR(billing.totalSessionCost)}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Skema Hitung Otomatis Aktif
            </h2>
            <p className="text-sm font-medium text-emerald-800">{splitModeLabel(session.splitMode)}</p>
            <p className="text-sm text-slate-600 leading-relaxed">
              {session.splitMode === 'equal_split' &&
                'Total biaya lapangan, shuttlecock, dan tambahan dibagi rata ke seluruh peserta aktif (Terdaftar/Hadir) dan dibulatkan ke Rp 1.000 terdekat.'}
              {session.splitMode === 'fixed_rate' &&
                `Tarif tetap diberlakukan: ${formatIDR(session.memberRate)} untuk Member dan ${formatIDR(session.guestRate)} untuk Tamu.`}
              {session.splitMode === 'court_plus_shuttle' &&
                'Biaya lapangan dibagi rata ke semua peserta aktif, sedangkan biaya kok dibagi proporsional berdasarkan jumlah set yang dimainkan.'}
            </p>
            <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-sm">
              <span className="text-slate-600">Selisih Tagihan vs Biaya (Kas Sesi)</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  billing.surplusOrDeficit >= 0 ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {billing.surplusOrDeficit >= 0 ? '+' : ''}
                {formatIDR(billing.surplusOrDeficit)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ROTASI LAPANGAN */}
      {activeTab === 'rotasi' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <label className="text-xs font-medium text-slate-700">Jumlah Lapangan Aktif:</label>
              <select
                value={courtCount}
                onChange={(e) => setCourtCount(Number(e.target.value))}
                className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white tabular-nums"
              >
                <option value={1}>1 Lapangan</option>
                <option value={2}>2 Lapangan</option>
                <option value={3}>3 Lapangan</option>
                <option value={4}>4 Lapangan</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              {!isLocked && (
                <button
                  type="button"
                  onClick={() => handleShuttleDelta(1)}
                  disabled={busyAction}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Catat +1 Kok Terpakai ({session.shuttleCount})
                </button>
              )}
              <button
                type="button"
                onClick={handleGeneratePairings}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Acak Pasangan Ganda
              </button>
            </div>
          </div>

          {!pairings ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              Klik &ldquo;Acak Pasangan Ganda&rdquo; untuk menyusun pertandingan berimbang dari peserta yang hadir dengan prioritas pemain yang jumlah set-nya lebih sedikit.
            </div>
          ) : pairings.matches.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              Minimal dibutuhkan 4 peserta dengan status Hadir atau Terdaftar untuk membuat pasangan ganda.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pairings.matches.map((m) => (
                <div key={m.courtIndex} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      Lapangan {m.courtIndex}
                    </h3>
                    {!isLocked && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleRecordMatchGames(m)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Selesai (+1 Set Main)
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-11 items-center gap-2 text-sm">
                    <div className="col-span-5 bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                      <p className="font-medium text-slate-900 truncate">{m.teamA[0].name}</p>
                      <p className="font-medium text-slate-900 truncate">{m.teamA[1].name}</p>
                    </div>
                    <div className="col-span-1 text-center text-xs font-mono font-semibold text-slate-400">
                      VS
                    </div>
                    <div className="col-span-5 bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                      <p className="font-medium text-slate-900 truncate">{m.teamB[0].name}</p>
                      <p className="font-medium text-slate-900 truncate">{m.teamB[1].name}</p>
                    </div>
                  </div>
                </div>
              ))}
              {pairings.bench.length > 0 && (
                <div className="md:col-span-2 bg-white border border-slate-200 rounded-xl p-4 text-sm text-slate-600">
                  <span className="font-semibold text-slate-900">Menunggu giliran: </span>
                  {pairings.bench.map((b) => b.name).join(' · ')}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Danger Zone: Delete Session */}
      <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
        <span className="text-xs text-slate-500">
          Semua perubahan iuran otomatis tersinkron ke daftar peserta sesi.
        </span>
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="text-xs font-medium text-red-600 hover:text-red-700"
          >
            Hapus Sesi Ini
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-xs text-red-700">Yakin hapus permanen?</span>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white text-slate-700"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={busyAction}
              onClick={handleDeleteSession}
              className="px-2.5 py-1 text-xs font-semibold text-white bg-red-600 rounded-md hover:bg-red-700"
            >
              Ya, Hapus
            </button>
          </div>
        )}
      </div>

      {showEditModal && (
        <SessionFormModal
          initialSession={session}
          club={club}
          onClose={() => setShowEditModal(false)}
          onSubmit={handleSaveEdit}
        />
      )}

      {payingParticipant && (
        <PaymentModal
          participant={payingParticipant}
          linkedMember={
            payingParticipant.memberId ? memberMap.get(payingParticipant.memberId) ?? null : null
          }
          onClose={() => setPayingParticipant(null)}
          onSubmit={async (amount: number, method: Exclude<PaymentMethod, 'belum'>) => {
            await recordParticipantPayment(
              uid,
              session,
              participants,
              payingParticipant,
              amount,
              method,
              payingParticipant.memberId ? memberMap.get(payingParticipant.memberId) ?? null : null,
              club
            );
            onNotify(`Pembayaran ${payingParticipant.name} sebesar ${formatIDR(amount)} dicatat.`);
          }}
        />
      )}
    </div>
  );
}
