import React, { useEffect, useState } from 'react';
import { BLUEPRINT_LIMITS, ClubData } from '../types';
import { updateClubSettings } from '../services/firestoreService';

interface ClubSettingsViewProps {
  uid: string;
  club: ClubData | null;
  onNotify: (msg: string) => void;
}

export function ClubSettingsView({ uid, club, onNotify }: ClubSettingsViewProps) {
  const [name, setName] = useState(club?.name ?? '');
  const [defaultVenue, setDefaultVenue] = useState(club?.defaultVenue ?? '');
  const [bankName, setBankName] = useState(club?.bankName ?? '');
  const [accountNumber, setAccountNumber] = useState(club?.accountNumber ?? '');
  const [accountHolder, setAccountHolder] = useState(club?.accountHolder ?? '');
  const [defaultCourtFee, setDefaultCourtFee] = useState(club?.defaultCourtFee ?? 300000);
  const [defaultShuttlePrice, setDefaultShuttlePrice] = useState(club?.defaultShuttlePrice ?? 15000);
  const [defaultMemberRate, setDefaultMemberRate] = useState(club?.defaultMemberRate ?? 35000);
  const [defaultGuestRate, setDefaultGuestRate] = useState(club?.defaultGuestRate ?? 45000);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!club) return;
    setName(club.name);
    setDefaultVenue(club.defaultVenue);
    setBankName(club.bankName);
    setAccountNumber(club.accountNumber);
    setAccountHolder(club.accountHolder);
    setDefaultCourtFee(club.defaultCourtFee);
    setDefaultShuttlePrice(club.defaultShuttlePrice);
    setDefaultMemberRate(club.defaultMemberRate);
    setDefaultGuestRate(club.defaultGuestRate);
  }, [club]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateClubSettings(uid, {
        name,
        defaultVenue,
        bankName,
        accountNumber,
        accountHolder,
        defaultCourtFee,
        defaultShuttlePrice,
        defaultMemberRate,
        defaultGuestRate,
      });
      onNotify('Pengaturan klub & info rekening berhasil disimpan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
          Pengaturan Klub &amp; Rekening Iuran
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Tarif standar dan nomor rekening di sini akan terisi otomatis saat membuat jadwal dan mengirim tagihan WhatsApp.
        </p>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900">Identitas Komunitas</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Klub / PB</label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.CLUB_NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">GOR Langganan (Default)</label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.VENUE_MAX}
                value={defaultVenue}
                onChange={(e) => setDefaultVenue(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        </div>

        <div className="pt-5 border-t border-slate-200 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Informasi Rekening Pembayaran Host
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Bank / E-Wallet</label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.BANK_NAME_MAX}
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="BCA / Mandiri / GoPay"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nomor Rekening / HP</label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.ACCOUNT_NUMBER_MAX}
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="1234567890"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Atas Nama</label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.ACCOUNT_HOLDER_MAX}
                value={accountHolder}
                onChange={(e) => setAccountHolder(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        </div>

        <div className="pt-5 border-t border-slate-200 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Tarif Standar Sesi Baru
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sewa Lapangan (Rp)</label>
              <input
                type="number"
                min={0}
                step={5000}
                value={defaultCourtFee}
                onChange={(e) => setDefaultCourtFee(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Harga Per Kok (Rp)</label>
              <input
                type="number"
                min={0}
                step={500}
                value={defaultShuttlePrice}
                onChange={(e) => setDefaultShuttlePrice(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tarif Member (Rp)</label>
              <input
                type="number"
                min={0}
                step={1000}
                value={defaultMemberRate}
                onChange={(e) => setDefaultMemberRate(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tarif Tamu (Rp)</label>
              <input
                type="number"
                min={0}
                step={1000}
                value={defaultGuestRate}
                onChange={(e) => setDefaultGuestRate(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60"
          >
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>
    </div>
  );
}
