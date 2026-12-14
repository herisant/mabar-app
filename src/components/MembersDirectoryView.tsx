import { useMemo, useState } from 'react';
import { Edit3, Plus, Search, Trash2, Wallet } from 'lucide-react';
import { ClubData, MemberData, MembershipType, SkillLevel } from '../types';
import { formatIDR, skillLabel } from '../utils/billing';
import { MemberFormModal, TopUpModal } from './Modals';
import {
  createMember,
  removeMember,
  topupMemberDeposit,
  updateMemberInfo,
} from '../services/firestoreService';

interface MembersDirectoryViewProps {
  uid: string;
  members: MemberData[];
  loading: boolean;
  club: ClubData | null;
  onNotify: (msg: string) => void;
}

type MemberFilter = 'all' | 'member' | 'tamu' | 'low_deposit';

export function MembersDirectoryView({
  uid,
  members,
  loading,
  club,
  onNotify,
}: MembersDirectoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<MemberFilter>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberData | null>(null);
  const [topupTarget, setTopupTarget] = useState<MemberData | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const totalDeposit = useMemo(
    () => members.reduce((sum, m) => sum + (m.depositBalance || 0), 0),
    [members]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (filter === 'member' && m.membershipType !== 'member') return false;
      if (filter === 'tamu' && m.membershipType !== 'tamu') return false;
      if (filter === 'low_deposit' && m.depositBalance >= 35000) return false;
      if (!q) return true;
      return m.name.toLowerCase().includes(q) || m.phone.toLowerCase().includes(q);
    });
  }, [members, filter, searchQuery]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Peserta &amp; Deposit Member
          </h1>
          <p className="text-sm text-slate-600 mt-0.5 tabular-nums">
            {members.length} pemain terdaftar · Total saldo deposit {formatIDR(totalDeposit)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Tambah Pemain
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {(
            [
              ['all', 'Semua'],
              ['member', 'Member'],
              ['tamu', 'Tamu'],
              ['low_deposit', 'Deposit < 35rb'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filter === key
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
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama atau nomor WA..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
      </div>

      {/* Members Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="font-display text-base font-semibold text-slate-900">
              {members.length === 0 ? 'Belum ada data pemain' : 'Tidak ada pemain yang sesuai filter'}
            </p>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Simpan daftar pemain tetap beserta saldo deposit mereka agar pembayaran iuran mabar dapat dipotong otomatis setiap sesi.
            </p>
            {members.length === 0 && (
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
              >
                <Plus className="w-4 h-4" />
                Tambah Pemain Pertama
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4">Nama Pemain</th>
                  <th className="py-2.5 px-3">No. WhatsApp</th>
                  <th className="py-2.5 px-3">Tipe &amp; Level</th>
                  <th className="py-2.5 px-3 text-right">Saldo Deposit</th>
                  <th className="py-2.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-4">
                      <p className="font-medium text-slate-900">{m.name}</p>
                      {m.notes && <p className="text-xs text-slate-500 truncate max-w-xs">{m.notes}</p>}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-600 tabular-nums">
                      {m.phone || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-700">
                      {m.membershipType === 'member' ? 'Member' : 'Tamu'} · {skillLabel(m.skillLevel)}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          m.depositBalance > 0 ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {formatIDR(m.depositBalance)}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setTopupTarget(m)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 whitespace-nowrap"
                        >
                          <Wallet className="w-3 h-3" />
                          Top-Up
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingMember(m)}
                          aria-label={`Edit ${m.name}`}
                          className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {deletingId === m.id ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await removeMember(m.id);
                              setDeletingId(null);
                              onNotify(`${m.name} dihapus dari direktori.`);
                            }}
                            className="px-2 py-1 text-xs font-semibold text-white bg-red-600 rounded-md"
                          >
                            Hapus
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDeletingId(m.id)}
                            aria-label={`Hapus ${m.name}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAddModal && (
        <MemberFormModal
          onClose={() => setShowAddModal(false)}
          onSubmit={async (values: {
            name: string;
            phone: string;
            skillLevel: SkillLevel;
            membershipType: MembershipType;
            depositBalance: number;
            notes: string;
          }) => {
            await createMember(uid, values);
            onNotify(`${values.name} berhasil ditambahkan ke direktori.`);
          }}
        />
      )}

      {editingMember && (
        <MemberFormModal
          initialMember={editingMember}
          onClose={() => setEditingMember(null)}
          onSubmit={async (values) => {
            await updateMemberInfo(editingMember.id, values);
            onNotify(`Data ${values.name} berhasil diperbarui.`);
          }}
        />
      )}

      {topupTarget && (
        <TopUpModal
          member={topupTarget}
          onClose={() => setTopupTarget(null)}
          onSubmit={async (amount, method) => {
            await topupMemberDeposit(uid, topupTarget, amount, method, club);
            onNotify(`Deposit ${topupTarget.name} bertambah ${formatIDR(amount)}.`);
          }}
        />
      )}
    </div>
  );
}
