import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  CalendarDays,
  ChevronRight,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { auth, googleProvider } from './firebase';
import {
  ActiveNav,
  ClubData,
  MemberData,
  ParticipantData,
  SessionData,
  SessionStatus,
  TransactionData,
} from './types';
import { formatIDR, formatShortDate, splitModeLabel } from './utils/billing';
import {
  createSession,
  ensureDefaultClub,
  fetchParticipantsForSession,
  seedSampleWorkspace,
  subscribeClub,
  subscribeMembers,
  subscribeParticipants,
  subscribeSessions,
  subscribeTransactions,
} from './services/firestoreService';
import { AuthLanding } from './components/AuthLanding';
import { SessionFormModal, SessionFormValues } from './components/Modals';
import { SessionDetailView } from './components/SessionDetailView';
import { MembersDirectoryView } from './components/MembersDirectoryView';
import { LedgerView } from './components/LedgerView';
import { ClubSettingsView } from './components/ClubSettingsView';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [club, setClub] = useState<ClubData | null>(null);
  const [members, setMembers] = useState<MemberData[]>([]);
  const [sessions, setSessions] = useState<SessionData[]>([]);
  const [transactions, setTransactions] = useState<TransactionData[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const [activeNav, setActiveNav] = useState<ActiveNav>('sessions');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [participants, setParticipants] = useState<ParticipantData[]>([]);
  const [participantsBySession, setParticipantsBySession] = useState<
    Record<string, ParticipantData[]>
  >({});
  const [loadingParticipants, setLoadingParticipants] = useState(false);

  const [sessionFilter, setSessionFilter] = useState<'all' | SessionStatus>('all');
  const [sessionSearch, setSessionSearch] = useState('');
  const [showCreateSession, setShowCreateSession] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [crestImgFailed, setCrestImgFailed] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setClub(null);
        setMembers([]);
        setSessions([]);
        setTransactions([]);
        setSelectedSessionId(null);
        setParticipants([]);
        setLoadingData(false);
      }
    });
    return unsub;
  }, []);

  // Data subscriptions gated on authReady && user
  useEffect(() => {
    if (!authReady || !user) return;
    setLoadingData(true);
    void ensureDefaultClub(user.uid, user.displayName);

    const unsubClub = subscribeClub(user.uid, (c) => setClub(c));
    const unsubMembers = subscribeMembers(user.uid, (m) => setMembers(m));
    const unsubSessions = subscribeSessions(user.uid, (s) => {
      setSessions(s);
      setLoadingData(false);
    });
    const unsubTx = subscribeTransactions(user.uid, (t) => setTransactions(t));

    return () => {
      unsubClub();
      unsubMembers();
      unsubSessions();
      unsubTx();
    };
  }, [authReady, user]);

  // Load participant roster preview for displayed sessions (bounded to 15 sessions)
  useEffect(() => {
    if (!authReady || !user || sessions.length === 0) {
      setParticipantsBySession({});
      return;
    }
    let cancelled = false;
    const topSessions = sessions.slice(0, 15);
    Promise.all(
      topSessions.map(async (s) => {
        const list = await fetchParticipantsForSession(user.uid, s.id);
        return [s.id, list] as const;
      })
    ).then((entries) => {
      if (cancelled) return;
      setParticipantsBySession((prev) => {
        const next = { ...prev };
        for (const [sid, list] of entries) {
          next[sid] = list;
        }
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [authReady, user, sessions]);

  // Selected session participants listener
  useEffect(() => {
    if (!authReady || !user || !selectedSessionId) {
      setParticipants([]);
      return;
    }
    setLoadingParticipants(true);
    const unsub = subscribeParticipants(user.uid, selectedSessionId, (list) => {
      setParticipants(list);
      setParticipantsBySession((prev) => ({ ...prev, [selectedSessionId]: list }));
      setLoadingParticipants(false);
    });
    return unsub;
  }, [authReady, user, selectedSessionId]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan akun Google. Silakan coba kembali.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const selectedSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) ?? null,
    [sessions, selectedSessionId]
  );

  const filteredSessions = useMemo(() => {
    const q = sessionSearch.trim().toLowerCase();
    return sessions.filter((s) => {
      if (sessionFilter !== 'all' && s.status !== sessionFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.venue.toLowerCase().includes(q) ||
        s.courtLabel.toLowerCase().includes(q)
      );
    });
  }, [sessions, sessionFilter, sessionSearch]);

  const dashboardMetrics = useMemo(() => {
    let activeSessions = 0;
    let totalPlayers = 0;
    let collected = 0;
    let outstanding = 0;
    for (const s of sessions) {
      if (s.status === 'terjadwal' || s.status === 'berlangsung') {
        activeSessions += 1;
      }
      totalPlayers += s.confirmedCount || 0;
      collected += s.totalCollected || 0;
      outstanding += Math.max(0, (s.totalBilled || 0) - (s.totalCollected || 0));
    }
    return { activeSessions, totalPlayers, collected, outstanding };
  }, [sessions]);

  const statusLabel = (st: SessionStatus) => {
    switch (st) {
      case 'terjadwal':
        return 'Terjadwal';
      case 'berlangsung':
        return 'Berlangsung';
      case 'selesai':
        return 'Selesai';
      case 'arsip':
        return 'Arsip';
    }
  };

  const statusTextColor = (st: SessionStatus) => {
    switch (st) {
      case 'terjadwal':
        return 'text-slate-700';
      case 'berlangsung':
        return 'text-emerald-700';
      case 'selesai':
        return 'text-slate-600';
      case 'arsip':
        return 'text-slate-400';
    }
  };

  const handleCreateSession = async (values: SessionFormValues) => {
    if (!user) return;
    const newId = await createSession(user.uid, values);
    setActiveNav('sessions');
    setSelectedSessionId(newId);
    notify('Jadwal mabar baru berhasil dibuat.');
  };

  const handleSeedDemo = async () => {
    if (!user || seeding) return;
    setSeeding(true);
    try {
      await seedSampleWorkspace(user.uid);
      notify('Data contoh jadwal, member, dan iuran berhasil dimuat.');
    } finally {
      setSeeding(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-sm text-slate-500">Memuat ruang kerja host...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthLanding
        onSignIn={handleSignIn}
        signingIn={signingIn}
        authError={authError}
      />
    );
  }

  const navItems: { id: ActiveNav; label: string; icon: typeof CalendarDays }[] = [
    { id: 'sessions', label: 'Jadwal & Sesi', icon: CalendarDays },
    { id: 'members', label: 'Peserta & Deposit', icon: Users },
    { id: 'ledger', label: 'Kas & Transaksi', icon: Wallet },
    { id: 'settings', label: 'Pengaturan Klub', icon: Settings },
  ];

  const breadcrumbCurrent =
    activeNav === 'sessions'
      ? selectedSession
        ? selectedSession.title
        : 'Jadwal & Sesi'
      : activeNav === 'members'
        ? 'Peserta & Deposit'
        : activeNav === 'ledger'
          ? 'Kas & Transaksi'
          : 'Pengaturan Klub';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="px-5 py-5 border-b border-slate-200 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg overflow-hidden border border-slate-200 bg-emerald-900 shrink-0">
            {!crestImgFailed ? (
              <img
                src="/src/assets/images/shuttlecock_crest_1797147961057.jpg"
                alt="Ikon shuttlecock"
                referrerPolicy="no-referrer"
                onError={() => setCrestImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-white text-xs font-bold">
                MH
              </div>
            )}
          </div>
          <div className="min-w-0">
            <p className="font-display text-base font-bold text-slate-900 truncate">MabarHost</p>
            <p className="text-xs text-slate-500 truncate">{club?.name || 'Klub Bulutangkis'}</p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveNav(item.id);
                  if (item.id !== 'sessions') setSelectedSessionId(null);
                  else if (activeNav === 'sessions') setSelectedSessionId(null);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-50 text-emerald-900'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-700' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">
              {user.displayName || 'Host Mabar'}
            </p>
            <p className="text-xs text-slate-500 truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar Akun
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 max-w-xs bg-white border-r border-slate-200 flex flex-col z-10">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display text-lg font-bold text-slate-900">MabarHost</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      setSelectedSessionId(null);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      active ? 'bg-emerald-50 text-emerald-900' : 'text-slate-600'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar Akun
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Contextual Bar */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-1.5 text-xs sm:text-sm text-slate-500 min-w-0">
              <span className="truncate font-medium text-slate-700">
                {club?.name || 'Klub Mabar'}
              </span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              {selectedSession && activeNav === 'sessions' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedSessionId(null)}
                    className="hover:text-slate-900 whitespace-nowrap"
                  >
                    Jadwal &amp; Sesi
                  </button>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  <span className="font-semibold text-slate-900 truncate">
                    {selectedSession.title}
                  </span>
                </>
              ) : (
                <span className="font-semibold text-slate-900 truncate">{breadcrumbCurrent}</span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowCreateSession(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Buat Jadwal
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto">
          {/* VIEW 1: SESSIONS LIST OR DETAIL */}
          {activeNav === 'sessions' &&
            (selectedSession ? (
              <SessionDetailView
                uid={user.uid}
                session={selectedSession}
                participants={participants}
                loadingParticipants={loadingParticipants}
                members={members}
                club={club}
                onBack={() => setSelectedSessionId(null)}
                onNotify={notify}
              />
            ) : (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
                      Jadwal &amp; Manajemen Sesi Mabar
                    </h1>
                    <p className="text-sm text-slate-600 mt-0.5">
                      Pilih sesi untuk mengelola daftar peserta, jumlah kok, dan penagihan iuran otomatis.
                    </p>
                  </div>
                </div>

                {/* 4-Column KPI Strip */}
                <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                  <div className="p-4">
                    <p className="text-xs text-slate-500">Sesi Aktif / Terjadwal</p>
                    <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                      {dashboardMetrics.activeSessions}
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-slate-500">Total Slot Terisi</p>
                    <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                      {dashboardMetrics.totalPlayers}
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-slate-500">Iuran Terkumpul</p>
                    <p className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums mt-1">
                      {formatIDR(dashboardMetrics.collected)}
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-slate-500">Tagihan Belum Lunas</p>
                    <p
                      className={`font-mono text-2xl font-semibold tabular-nums mt-1 ${
                        dashboardMetrics.outstanding > 0 ? 'text-amber-700' : 'text-slate-900'
                      }`}
                    >
                      {formatIDR(dashboardMetrics.outstanding)}
                    </p>
                  </div>
                </div>

                {/* Filter & Search */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
                    {(
                      [
                        ['all', 'Semua'],
                        ['terjadwal', 'Terjadwal'],
                        ['berlangsung', 'Berlangsung'],
                        ['selesai', 'Selesai'],
                        ['arsip', 'Arsip'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSessionFilter(key)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          sessionFilter === key
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full md:w-72">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={sessionSearch}
                      onChange={(e) => setSessionSearch(e.target.value)}
                      placeholder="Cari sesi atau nama GOR..."
                      className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                {/* Sessions Table / List */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  {loadingData ? (
                    <div className="p-6 space-y-3">
                      {[1, 2, 3].map((n) => (
                        <div key={n} className="h-14 bg-slate-100 rounded animate-pulse" />
                      ))}
                    </div>
                  ) : filteredSessions.length === 0 ? (
                    <div className="p-12 text-center space-y-4">
                      <div className="space-y-1.5">
                        <h2 className="font-display text-lg font-semibold text-slate-900">
                          {sessions.length === 0
                            ? 'Belum ada jadwal mabar'
                            : 'Tidak ada sesi yang cocok dengan pencarian'}
                        </h2>
                        <p className="text-sm text-slate-500 max-w-md mx-auto">
                          Buat jadwal mabar pertama Anda untuk mulai mencatat peserta dan menghitung iuran secara otomatis, atau muat contoh data klub.
                        </p>
                      </div>
                      {sessions.length === 0 && (
                        <div className="flex flex-wrap items-center justify-center gap-3">
                          <button
                            type="button"
                            onClick={() => setShowCreateSession(true)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                          >
                            <Plus className="w-4 h-4" />
                            Buat Jadwal Pertama
                          </button>
                          <button
                            type="button"
                            disabled={seeding}
                            onClick={handleSeedDemo}
                            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60"
                          >
                            {seeding ? 'Memuat...' : 'Muat Data Contoh'}
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200">
                      {filteredSessions.map((s) => {
                        const progress =
                          s.totalBilled > 0
                            ? Math.min(100, Math.round((s.totalCollected / s.totalBilled) * 100))
                            : 0;
                        const remaining = Math.max(0, (s.totalBilled || 0) - (s.totalCollected || 0));
                        const roster = participantsBySession[s.id] ?? [];

                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setSelectedSessionId(s.id)}
                            className="w-full text-left p-5 hover:bg-slate-50/90 transition-colors space-y-3"
                          >
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                                  <span className="font-display text-base font-semibold text-slate-900 truncate">
                                    {s.title}
                                  </span>
                                  <span className={`text-xs font-semibold ${statusTextColor(s.status)}`}>
                                    {statusLabel(s.status)}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-600 tabular-nums">
                                  {formatShortDate(s.dateStr)} · {s.startTime}–{s.endTime} · {s.venue} ({s.courtLabel})
                                </p>
                                <p className="text-xs text-slate-500">
                                  {splitModeLabel(s.splitMode)} · Kok terpakai {s.shuttleCount} pcs
                                </p>
                              </div>

                              <div className="flex items-center gap-6 sm:gap-8 shrink-0">
                                <div className="text-right">
                                  <p className="text-xs text-slate-500">Peserta</p>
                                  <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                                    {s.confirmedCount} / {s.maxPlayers}
                                  </p>
                                </div>

                                <div className="w-36 hidden sm:block">
                                  <div className="flex items-center justify-between text-xs mb-1">
                                    <span className="text-slate-500">Terkumpul</span>
                                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                      {progress}%
                                    </span>
                                  </div>
                                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-emerald-700 transition-all"
                                      style={{ width: `${progress}%` }}
                                    />
                                  </div>
                                </div>

                                <div className="text-right min-w-[6.5rem]">
                                  <p className="text-xs text-slate-500">
                                    {remaining > 0 ? 'Sisa Tagihan' : 'Terkumpul'}
                                  </p>
                                  <p
                                    className={`font-mono text-sm font-semibold tabular-nums ${
                                      remaining > 0 ? 'text-amber-700' : 'text-emerald-700'
                                    }`}
                                  >
                                    {remaining > 0 ? formatIDR(remaining) : formatIDR(s.totalCollected)}
                                  </p>
                                </div>

                                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                              </div>
                            </div>

                            {/* Inline Participant Roster */}
                            <div className="pt-2.5 border-t border-slate-100 text-xs text-slate-600">
                              {roster.length === 0 ? (
                                <span className="text-slate-400">
                                  Belum ada peserta terdaftar · Klik untuk menambah peserta
                                </span>
                              ) : (
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                  <span className="font-semibold text-slate-700">Daftar Peserta:</span>
                                  {roster.map((p, idx) => (
                                    <span key={p.id} className="inline-flex items-center gap-1">
                                      <span className="text-slate-800">
                                        {idx + 1}. {p.name}
                                      </span>
                                      <span
                                        className={
                                          p.paymentStatus === 'lunas'
                                            ? 'text-emerald-700 font-medium'
                                            : p.paymentStatus === 'tidak_ditagih'
                                              ? 'text-slate-400'
                                              : 'text-amber-700 font-medium'
                                        }
                                      >
                                        (
                                        {p.paymentStatus === 'lunas'
                                          ? 'Lunas'
                                          : p.paymentStatus === 'tidak_ditagih'
                                            ? p.attendanceStatus
                                            : formatIDR(Math.max(0, p.feeDue - p.feePaid))}
                                        )
                                      </span>
                                      {idx < roster.length - 1 && (
                                        <span aria-hidden="true" className="text-slate-300 ml-1">
                                          ·
                                        </span>
                                      )}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))}

          {/* VIEW 2: MEMBERS */}
          {activeNav === 'members' && (
            <MembersDirectoryView
              uid={user.uid}
              members={members}
              loading={loadingData}
              club={club}
              onNotify={notify}
            />
          )}

          {/* VIEW 3: LEDGER */}
          {activeNav === 'ledger' && (
            <LedgerView
              uid={user.uid}
              club={club}
              transactions={transactions}
              loading={loadingData}
              onNotify={notify}
            />
          )}

          {/* VIEW 4: SETTINGS */}
          {activeNav === 'settings' && (
            <ClubSettingsView uid={user.uid} club={club} onNotify={notify} />
          )}
        </main>
      </div>

      {showCreateSession && (
        <SessionFormModal
          club={club}
          onClose={() => setShowCreateSession(false)}
          onSubmit={handleCreateSession}
        />
      )}

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs sm:text-sm font-medium px-4 py-3 rounded-lg shadow-lg max-w-sm"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
