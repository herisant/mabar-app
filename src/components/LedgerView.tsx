import { useMemo, useState } from 'react';
import { Download, Plus } from 'lucide-react';
import { ClubData, TransactionData, TransactionType } from '../types';
import { formatIDR, formatShortDate } from '../utils/billing';
import { ExpenseModal } from './Modals';
import { createExpenseTransaction } from '../services/firestoreService';

interface LedgerViewProps {
  uid: string;
  club: ClubData | null;
  transactions: TransactionData[];
  loading: boolean;
  onNotify: (msg: string) => void;
}

export function LedgerView({ uid, club, transactions, loading, onNotify }: LedgerViewProps) {
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [showExpenseModal, setShowExpenseModal] = useState(false);

  const totals = useMemo(() => {
    let iuranIn = 0;
    let depositTopup = 0;
    let expenses = 0;
    for (const tx of transactions) {
      if (tx.type === 'iuran_sesi') iuranIn += tx.amount;
      if (tx.type === 'topup_deposit') depositTopup += tx.amount;
      if (tx.type === 'pengeluaran_kas') expenses += tx.amount;
    }
    return { iuranIn, depositTopup, expenses };
  }, [transactions]);

  const filtered = useMemo(() => {
    if (typeFilter === 'all') return transactions;
    return transactions.filter((t) => t.type === typeFilter);
  }, [transactions, typeFilter]);

  const handleExportCSV = () => {
    const header = ['Tanggal', 'Tipe', 'Peserta/Keterangan', 'Metode', 'Nominal (IDR)'];
    const rows = filtered.map((t) => [
      t.dateStr,
      t.type,
      `"${t.description.replace(/"/g, '""')}"`,
      t.method.toUpperCase(),
      String(t.type === 'pengeluaran_kas' ? -t.amount : t.amount),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kas-mabarhost-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    onNotify('Laporan transaksi berhasil diunduh (CSV).');
  };

  const typeLabel = (t: TransactionType) => {
    switch (t) {
      case 'iuran_sesi':
        return 'Iuran Sesi';
      case 'topup_deposit':
        return 'Top-Up Deposit';
      case 'potong_deposit':
        return 'Potong Deposit';
      case 'pengeluaran_kas':
        return 'Pengeluaran Kas';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Kas &amp; Riwayat Transaksi
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Pembukuan otomatis dari setiap pembayaran iuran, deposit member, dan pengeluaran klub.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh CSV
          </button>
          <button
            type="button"
            onClick={() => setShowExpenseModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Catat Pengeluaran
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <p className="text-xs text-slate-500">Saldo Kas Klub</p>
          <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
            {formatIDR(club?.kasBalance ?? 0)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Total Iuran Masuk</p>
          <p className="font-mono text-xl font-semibold text-emerald-700 tabular-nums mt-1">
            {formatIDR(totals.iuranIn)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Top-Up Deposit Masuk</p>
          <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-1">
            {formatIDR(totals.depositTopup)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Total Pengeluaran Kas</p>
          <p className="font-mono text-xl font-semibold text-red-600 tabular-nums mt-1">
            {formatIDR(totals.expenses)}
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
        {(
          [
            ['all', 'Semua'],
            ['iuran_sesi', 'Iuran Sesi'],
            ['potong_deposit', 'Potong Deposit'],
            ['topup_deposit', 'Top-Up Deposit'],
            ['pengeluaran_kas', 'Pengeluaran'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTypeFilter(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              typeFilter === key
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Transactions Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Belum ada riwayat transaksi pada kategori ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4">Tanggal</th>
                  <th className="py-2.5 px-3">Keterangan</th>
                  <th className="py-2.5 px-3">Kategori</th>
                  <th className="py-2.5 px-3">Metode</th>
                  <th className="py-2.5 px-4 text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((tx) => {
                  const isOut = tx.type === 'pengeluaran_kas';
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatShortDate(tx.dateStr)}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{tx.description}</td>
                      <td className="py-2.5 px-3 text-xs text-slate-600">{typeLabel(tx.type)}</td>
                      <td className="py-2.5 px-3 text-xs font-mono text-slate-600">
                        {tx.method.toUpperCase()}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          isOut ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {isOut ? '-' : '+'}
                        {formatIDR(tx.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showExpenseModal && (
        <ExpenseModal
          onClose={() => setShowExpenseModal(false)}
          onSubmit={async (values) => {
            await createExpenseTransaction(uid, values, club);
            onNotify(`Pengeluaran ${formatIDR(values.amount)} berhasil dicatat.`);
          }}
        />
      )}
    </div>
  );
}
