import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  ClubData,
  MemberData,
  MembershipType,
  ParticipantData,
  PaymentMethod,
  SessionData,
  SkillLevel,
  SplitMode,
} from '../types';
import { formatIDR, splitModeLabel } from '../utils/billing';

function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h3 className="font-display text-lg font-semibold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

// --- Session Form Modal ---

export interface SessionFormValues {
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

export function SessionFormModal({
  initialSession,
  club,
  onClose,
  onSubmit,
}: {
  initialSession?: SessionData | null;
  club: ClubData | null;
  onClose: () => void;
  onSubmit: (values: SessionFormValues) => Promise<void>;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState<SessionFormValues>({
    title: initialSession?.title ?? 'Mabar Rutin Mingguan',
    venue: initialSession?.venue ?? club?.defaultVenue ?? 'GOR Bulutangkis Utama',
    courtLabel: initialSession?.courtLabel ?? 'Lapangan 1 & 2',
    dateStr: initialSession?.dateStr ?? today,
    startTime: initialSession?.startTime ?? '19:00',
    endTime: initialSession?.endTime ?? '22:00',
    maxPlayers: initialSession?.maxPlayers ?? 16,
    splitMode: initialSession?.splitMode ?? 'equal_split',
    courtFee: initialSession?.courtFee ?? club?.defaultCourtFee ?? 300000,
    shuttlePrice: initialSession?.shuttlePrice ?? club?.defaultShuttlePrice ?? 15000,
    shuttleCount: initialSession?.shuttleCount ?? 0,
    extraFee: initialSession?.extraFee ?? 0,
    memberRate: initialSession?.memberRate ?? club?.defaultMemberRate ?? 35000,
    guestRate: initialSession?.guestRate ?? club?.defaultGuestRate ?? 45000,
  });
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < BLUEPRINT_LIMITS.SESSION_TITLE_MIN) {
      setErr('Judul sesi minimal 2 karakter.');
      return;
    }
    if (form.venue.trim().length < BLUEPRINT_LIMITS.VENUE_MIN) {
      setErr('Nama GOR / lokasi minimal 2 karakter.');
      return;
    }
    setErr(null);
    setSubmitting(true);
    try {
      await onSubmit(form);
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Gagal menyimpan jadwal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title={initialSession ? 'Edit Jadwal & Biaya Sesi' : 'Buat Jadwal Mabar Baru'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {err && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {err}
          </p>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Nama Sesi Mabar</label>
          <input
            type="text"
            required
            maxLength={BLUEPRINT_LIMITS.SESSION_TITLE_MAX}
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">GOR / Lokasi</label>
            <input
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.VENUE_MAX}
              value={form.venue}
              onChange={(e) => setForm({ ...form, venue: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nomor Lapangan</label>
            <input
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.COURT_LABEL_MAX}
              value={form.courtLabel}
              onChange={(e) => setForm({ ...form, courtLabel: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal</label>
            <input
              type="date"
              required
              value={form.dateStr}
              onChange={(e) => setForm({ ...form, dateStr: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Mulai</label>
            <input
              type="time"
              required
              value={form.startTime}
              onChange={(e) => setForm({ ...form, startTime: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Selesai</label>
            <input
              type="time"
              required
              value={form.endTime}
              onChange={(e) => setForm({ ...form, endTime: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Kuota Maksimal (Pemain)</label>
            <input
              type="number"
              min={BLUEPRINT_LIMITS.MAX_PLAYERS_MIN}
              max={BLUEPRINT_LIMITS.MAX_PLAYERS_MAX}
              required
              value={form.maxPlayers}
              onChange={(e) => setForm({ ...form, maxPlayers: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Skema Pembagian Iuran</label>
            <select
              value={form.splitMode}
              onChange={(e) => setForm({ ...form, splitMode: e.target.value as SplitMode })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="equal_split">{splitModeLabel('equal_split')}</option>
              <option value="fixed_rate">{splitModeLabel('fixed_rate')}</option>
              <option value="court_plus_shuttle">{splitModeLabel('court_plus_shuttle')}</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-200">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Sewa Lapangan (Rp)</label>
            <input
              type="number"
              min={0}
              step={1000}
              value={form.courtFee}
              onChange={(e) => setForm({ ...form, courtFee: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Harga Per Kok (Rp)</label>
            <input
              type="number"
              min={0}
              step={500}
              value={form.shuttlePrice}
              onChange={(e) => setForm({ ...form, shuttlePrice: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Estimasi / Kok Terpakai</label>
            <input
              type="number"
              min={0}
              max={BLUEPRINT_LIMITS.SHUTTLE_COUNT_MAX}
              value={form.shuttleCount}
              onChange={(e) => setForm({ ...form, shuttleCount: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Biaya Tambahan / Air (Rp)</label>
            <input
              type="number"
              min={0}
              step={1000}
              value={form.extraFee}
              onChange={(e) => setForm({ ...form, extraFee: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        {form.splitMode === 'fixed_rate' && (
          <div className="grid grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tarif Tetap Member (Rp)</label>
              <input
                type="number"
                min={0}
                step={1000}
                value={form.memberRate}
                onChange={(e) => setForm({ ...form, memberRate: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tarif Tetap Tamu (Rp)</label>
              <input
                type="number"
                min={0}
                step={1000}
                value={form.guestRate}
                onChange={(e) => setForm({ ...form, guestRate: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60"
          >
            {submitting ? 'Menyimpan...' : initialSession ? 'Simpan & Hitung Ulang' : 'Simpan Jadwal'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// --- Member Form Modal ---

export function MemberFormModal({
  initialMember,
  onClose,
  onSubmit,
}: {
  initialMember?: MemberData | null;
  onClose: () => void;
  onSubmit: (values: {
    name: string;
    phone: string;
    skillLevel: SkillLevel;
    membershipType: MembershipType;
    depositBalance: number;
    notes: string;
  }) => Promise<void>;
}) {
  const [name, setName] = useState(initialMember?.name ?? '');
  const [phone, setPhone] = useState(initialMember?.phone ?? '');
  const [skillLevel, setSkillLevel] = useState<SkillLevel>(initialMember?.skillLevel ?? 'menengah');
  const [membershipType, setMembershipType] = useState<MembershipType>(
    initialMember?.membershipType ?? 'member'
  );
  const [depositBalance, setDepositBalance] = useState(initialMember?.depositBalance ?? 0);
  const [notes, setNotes] = useState(initialMember?.notes ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < BLUEPRINT_LIMITS.MEMBER_NAME_MIN) {
      setErr('Nama peserta minimal 2 karakter.');
      return;
    }
    setErr(null);
    setSubmitting(true);
    try {
      await onSubmit({ name, phone, skillLevel, membershipType, depositBalance, notes });
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Gagal menyimpan data member.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title={initialMember ? 'Edit Data Pemain' : 'Tambah Pemain Baru'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {err && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {err}
          </p>
        )}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap / Panggilan</label>
          <input
            type="text"
            required
            maxLength={BLUEPRINT_LIMITS.MEMBER_NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Bagas Pratama"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Nomor WhatsApp (Opsional)</label>
          <input
            type="tel"
            maxLength={BLUEPRINT_LIMITS.PHONE_MAX}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0812xxxxxxxx"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Level Permainan</label>
            <select
              value={skillLevel}
              onChange={(e) => setSkillLevel(e.target.value as SkillLevel)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="pemula">Pemula</option>
              <option value="menengah">Menengah</option>
              <option value="lanjutan">Lanjutan</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tipe Keanggotaan</label>
            <select
              value={membershipType}
              onChange={(e) => setMembershipType(e.target.value as MembershipType)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="member">Member Tetap</option>
              <option value="tamu">Tamu / Harian</option>
            </select>
          </div>
        </div>

        {!initialMember && (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Saldo Deposit Awal (Rp)
            </label>
            <input
              type="number"
              min={0}
              step={5000}
              value={depositBalance}
              onChange={(e) => setDepositBalance(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Catatan (Opsional)</label>
          <input
            type="text"
            maxLength={BLUEPRINT_LIMITS.NOTES_MAX}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Misal: Bisa main ganda putra / campuran"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60"
          >
            {submitting ? 'Menyimpan...' : 'Simpan Pemain'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// --- Payment Modal ---

export function PaymentModal({
  participant,
  linkedMember,
  onClose,
  onSubmit,
}: {
  participant: ParticipantData;
  linkedMember: MemberData | null;
  onClose: () => void;
  onSubmit: (amount: number, method: Exclude<PaymentMethod, 'belum'>) => Promise<void>;
}) {
  const remaining = Math.max(0, participant.feeDue - participant.feePaid);
  const [amount, setAmount] = useState(remaining);
  const [method, setMethod] = useState<Exclude<PaymentMethod, 'belum'>>(
    linkedMember && linkedMember.depositBalance >= remaining ? 'deposit' : 'qris'
  );
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const canUseDeposit = Boolean(linkedMember && linkedMember.depositBalance >= amount && amount > 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0) {
      setErr('Nominal pembayaran harus lebih dari Rp 0.');
      return;
    }
    if (method === 'deposit' && !canUseDeposit) {
      setErr('Saldo deposit member tidak mencukupi untuk nominal ini.');
      return;
    }
    setErr(null);
    setSubmitting(true);
    try {
      await onSubmit(amount, method);
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Gagal mencatat pembayaran.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title={`Catat Pembayaran · ${participant.name}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 grid grid-cols-3 gap-3 text-xs">
          <div>
            <p className="text-slate-500">Total Tagihan</p>
            <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
              {formatIDR(participant.feeDue)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Sudah Dibayar</p>
            <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
              {formatIDR(participant.feePaid)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Sisa Iuran</p>
            <p className="font-mono font-semibold text-emerald-700 tabular-nums mt-0.5">
              {formatIDR(remaining)}
            </p>
          </div>
        </div>

        {err && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {err}
          </p>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Nominal Pembayaran (Rp)</label>
          <input
            type="number"
            min={1000}
            step={500}
            required
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Metode Pembayaran</label>
          <div className="grid grid-cols-2 gap-2">
            {(['qris', 'transfer', 'tunai', 'deposit'] as const).map((m) => {
              const disabled = m === 'deposit' && !linkedMember;
              const label =
                m === 'qris'
                  ? 'QRIS'
                  : m === 'transfer'
                    ? 'Transfer Bank'
                    : m === 'tunai'
                      ? 'Tunai di GOR'
                      : `Potong Deposit${linkedMember ? ` (${formatIDR(linkedMember.depositBalance)})` : ''}`;
              return (
                <button
                  key={m}
                  type="button"
                  disabled={disabled}
                  onClick={() => setMethod(m)}
                  className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors ${
                    method === m
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  } disabled:opacity-40`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60"
          >
            {submitting ? 'Memproses...' : 'Konfirmasi Lunas'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// --- Top-Up Deposit Modal ---

export function TopUpModal({
  member,
  onClose,
  onSubmit,
}: {
  member: MemberData;
  onClose: () => void;
  onSubmit: (amount: number, method: 'qris' | 'transfer' | 'tunai') => Promise<void>;
}) {
  const [amount, setAmount] = useState(100000);
  const [method, setMethod] = useState<'qris' | 'transfer' | 'tunai'>('transfer');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0) return;
    setSubmitting(true);
    try {
      await onSubmit(amount, method);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title={`Top-Up Deposit · ${member.name}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 flex items-center justify-between text-xs">
          <span className="text-slate-600">Saldo Deposit Saat Ini</span>
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {formatIDR(member.depositBalance)}
          </span>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Nominal Top-Up Cepat</label>
          <div className="grid grid-cols-4 gap-2 mb-2">
            {[50000, 100000, 150000, 250000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setAmount(preset)}
                className={`px-2 py-1.5 text-xs font-mono rounded-lg border tabular-nums ${
                  amount === preset
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-900 font-semibold'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {preset / 1000}rb
              </button>
            ))}
          </div>
          <input
            type="number"
            min={5000}
            step={5000}
            required
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Metode Masuk</label>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as 'qris' | 'transfer' | 'tunai')}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="transfer">Transfer Bank</option>
            <option value="qris">QRIS</option>
            <option value="tunai">Tunai</option>
          </select>
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60"
          >
            {submitting ? 'Menyimpan...' : 'Tambah Saldo'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// --- Expense Modal ---

export function ExpenseModal({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (values: {
    description: string;
    amount: number;
    method: 'qris' | 'transfer' | 'tunai';
    dateStr: string;
  }) => Promise<void>;
}) {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState(150000);
  const [method, setMethod] = useState<'qris' | 'transfer' | 'tunai'>('transfer');
  const [dateStr, setDateStr] = useState(new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || amount <= 0) return;
    setSubmitting(true);
    try {
      await onSubmit({ description, amount, method, dateStr });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title="Catat Pengeluaran Kas Klub" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Keperluan Pengeluaran</label>
          <input
            type="text"
            required
            maxLength={BLUEPRINT_LIMITS.TX_DESC_MAX}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Contoh: Beli 2 slop shuttlecock JP Gold"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nominal (Rp)</label>
            <input
              type="number"
              min={1000}
              step={1000}
              required
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal</label>
            <input
              type="date"
              required
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Sumber Pembayaran</label>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as 'qris' | 'transfer' | 'tunai')}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="transfer">Transfer Bank</option>
            <option value="qris">QRIS</option>
            <option value="tunai">Tunai</option>
          </select>
        </div>
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60"
          >
            {submitting ? 'Menyimpan...' : 'Catat Pengeluaran'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
