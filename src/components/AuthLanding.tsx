import { useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { DEMO_PARTICIPANTS_BY_SESSION, DEMO_SESSIONS } from '../data/demoPreviewData';
import { formatIDR, formatShortDate, skillLabel, splitModeLabel } from '../utils/billing';

interface AuthLandingProps {
  onSignIn: () => Promise<void>;
  signingIn: boolean;
  authError: string | null;
}

export function AuthLanding({ onSignIn, signingIn, authError }: AuthLandingProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [previewSessionId, setPreviewSessionId] = useState<string>(DEMO_SESSIONS[0].id);

  const activePreviewSession =
    DEMO_SESSIONS.find((s) => s.id === previewSessionId) ?? DEMO_SESSIONS[0];
  const previewParticipants = DEMO_PARTICIPANTS_BY_SESSION[activePreviewSession.id] ?? [];
  const totalShuttleCost =
    activePreviewSession.shuttleCount * activePreviewSession.shuttlePrice;
  const totalSessionCost =
    activePreviewSession.courtFee + totalShuttleCost + activePreviewSession.extraFee;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: Brand wordmark — Nav links — 1 primary action */}
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            MabarHost
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#pratinjau"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Jadwal &amp; Peserta
            </a>
            <a
              href="#fitur"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Fitur Utama
            </a>
            <a
              href="#skema"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Skema Iuran
            </a>
            <a
              href="#alur"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Alur Host
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            >
              {signingIn ? 'Menghubungkan...' : 'Masuk dengan Google'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split Section */}
        <section className="max-w-6xl mx-auto px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <p className="text-xs font-medium tracking-wide text-emerald-800">
                Manajemen Mabar Bulutangkis · Jadwal, Peserta &amp; Kas Klub
              </p>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-tight text-balance">
                Kelola jadwal mabar dan hitung iuran peserta secara otomatis.
              </h1>

              <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                Satu meja kerja untuk host komunitas badminton. Catat jadwal GOR, kuota dan daftar tunggu peserta, pemakaian shuttlecock, hingga potong saldo deposit dan salin tagihan WhatsApp dalam hitungan detik.
              </p>

              {authError && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 text-red-800 text-sm rounded-lg px-4 py-3"
                >
                  {authError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
                >
                  {signingIn ? 'Memuat Akses Host...' : 'Mulai Kelola Klub'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#pratinjau"
                  className="px-4 py-3 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  Lihat Contoh Jadwal &amp; Peserta
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[280px] lg:min-h-[380px] rounded-xl overflow-hidden border border-slate-200 bg-emerald-950">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_badminton_court_1797147960108.jpg"
                    alt="Lapangan bulutangkis indoor berkarpet hijau dengan pencahayaan arena"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover lg:h-full"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-emerald-900 via-emerald-950 to-slate-900 flex flex-col items-center justify-center p-8 text-center text-white">
                    <CalendarDays className="w-10 h-10 text-emerald-300 mb-3" />
                    <p className="font-display text-lg font-semibold">Arena Mabar Bulutangkis</p>
                    <p className="text-sm text-emerald-200 mt-1">
                      Jadwal lapangan, kehadiran peserta, dan pembukuan kas terpadu
                    </p>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent flex items-end p-6">
                  <div className="text-white space-y-1">
                    <p className="text-xs font-medium text-emerald-300">
                      Perhitungan Otomatis Real-Time
                    </p>
                    <p className="font-display text-lg font-semibold">
                      Sewa lapangan + kok terpakai langsung terbagi ke seluruh peserta hadir
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Live Interactive Schedule & Participants Preview */}
        <section id="pratinjau" className="border-t border-slate-200 bg-white">
          <div className="max-w-6xl mx-auto px-6 py-12 space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-emerald-800">
                  Contoh Tampilan Jadwal &amp; Daftar Pemain
                </p>
                <h2 className="font-display text-2xl font-bold text-slate-900 mt-1">
                  Jadwal Mabar &amp; Daftar Peserta Aktif
                </h2>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
                {DEMO_SESSIONS.map((ses) => (
                  <button
                    key={ses.id}
                    type="button"
                    onClick={() => setPreviewSessionId(ses.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      activePreviewSession.id === ses.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {ses.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
              {/* Session Header Strip */}
              <div className="p-5 border-b border-slate-200 bg-slate-50/70 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                <div className="lg:col-span-5 space-y-1">
                  <h3 className="font-display text-lg font-semibold text-slate-900">
                    {activePreviewSession.title}
                  </h3>
                  <p className="text-xs text-slate-600 tabular-nums">
                    {formatShortDate(activePreviewSession.dateStr)} · {activePreviewSession.startTime}–
                    {activePreviewSession.endTime} · {activePreviewSession.venue} (
                    {activePreviewSession.courtLabel})
                  </p>
                  <p className="text-xs text-slate-500">
                    {splitModeLabel(activePreviewSession.splitMode)} · Kuota{' '}
                    {activePreviewSession.confirmedCount}/{activePreviewSession.maxPlayers} pemain
                  </p>
                </div>

                <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                  <div>
                    <p className="text-slate-500">Sewa &amp; Kok ({activePreviewSession.shuttleCount} pcs)</p>
                    <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                      {formatIDR(totalSessionCost)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Total Tagihan</p>
                    <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                      {formatIDR(activePreviewSession.totalBilled)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Sudah Masuk</p>
                    <p className="font-mono text-sm font-semibold text-emerald-700 tabular-nums mt-0.5">
                      {formatIDR(activePreviewSession.totalCollected)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Status Lunas</p>
                    <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                      {activePreviewSession.paidCount} / {previewParticipants.length} pemain
                    </p>
                  </div>
                </div>
              </div>

              {/* Participant List Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                      <th className="py-2.5 px-4">No. &amp; Nama Peserta</th>
                      <th className="py-2.5 px-3">Kategori &amp; Level</th>
                      <th className="py-2.5 px-3">Kehadiran</th>
                      <th className="py-2.5 px-3 text-right">Iuran Otomatis</th>
                      <th className="py-2.5 px-4">Status Pembayaran</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {previewParticipants.map((p, idx) => (
                      <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-4 font-medium text-slate-900">
                          <span className="font-mono text-xs text-slate-400 mr-2 tabular-nums">
                            {idx + 1}.
                          </span>
                          {p.name}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-600">
                          {p.membershipType === 'member' ? 'Member' : 'Tamu'} · {skillLabel(p.skillLevel)}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-700 capitalize">
                          {p.attendanceStatus}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-900 tabular-nums">
                          {formatIDR(p.feeDue)}
                        </td>
                        <td className="py-2.5 px-4">
                          {p.paymentStatus === 'lunas' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Lunas · {p.paymentMethod.toUpperCase()}
                            </span>
                          ) : (
                            <span className="text-xs font-semibold text-red-600">Belum bayar</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* Full-Width 3-Column Feature Strip */}
        <section id="fitur" className="border-t border-slate-200 bg-slate-50">
          <div className="max-w-6xl mx-auto px-6 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-2.5">
              <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-emerald-700">
                <CalendarDays className="w-4 h-4" />
              </div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Jadwal &amp; Kuota Otomatis
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Atur GOR, jam main, dan kuota maksimal. Pemain melebihi kuota otomatis masuk daftar tunggu (waitlist) tanpa ikut tertagih.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-emerald-700">
                <Wallet className="w-4 h-4" />
              </div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Hitung &amp; Potong Iuran Otomatis
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Tambah pemakaian shuttlecock saat bermain dan tagihan tiap peserta terhitung ulang seketika. Satu klik untuk auto-potong deposit member.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-emerald-700">
                <Users className="w-4 h-4" />
              </div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Rekap WhatsApp &amp; Rotasi Ganda
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Salin daftar hadir beserta status lunas ke grup WhatsApp, dan acak pasangan ganda berimbang berdasarkan level serta jumlah set main.
              </p>
            </div>
          </div>
        </section>

        {/* Skema Pembagian & Alur */}
        <section id="skema" className="border-t border-slate-200 bg-white">
          <div className="max-w-6xl mx-auto px-6 py-12 grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900">
                Tiga Skema Pembagian Iuran Fleksibel
              </h2>
              <div className="divide-y divide-slate-200">
                <div className="py-3.5 first:pt-0">
                  <p className="text-sm font-semibold text-slate-900">1. Bagi Rata Otomatis</p>
                  <p className="text-sm text-slate-600 mt-1">
                    Total sewa lapangan + kok terpakai + air mineral dibagi rata ke jumlah pemain terdaftar atau hadir, dibulatkan rapi ke ribuan terdekat.
                  </p>
                </div>
                <div className="py-3.5">
                  <p className="text-sm font-semibold text-slate-900">2. Tarif Tetap Member / Tamu</p>
                  <p className="text-sm text-slate-600 mt-1">
                    Terapkan iuran tetap per kedatangan, misalnya tarif khusus member reguler dan tarif tamu, sambil tetap memantau surplus atau defisit sesi.
                  </p>
                </div>
                <div className="py-3.5 last:pb-0">
                  <p className="text-sm font-semibold text-slate-900">3. Lapangan Rata + Kok Per Set Main</p>
                  <p className="text-sm text-slate-600 mt-1">
                    Biaya lapangan dibagi rata, sementara total biaya kok dibagi proporsional sesuai jumlah set yang dimainkan setiap peserta.
                  </p>
                </div>
              </div>
            </div>

            <div id="alur" className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900">
                Alur Kerja Host Tanpa Hitung Manual
              </h2>
              <ul className="space-y-3 text-sm text-slate-700">
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>Buat jadwal mabar dengan tarif lapangan dan harga per kok standar klub.</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>Masukkan pemain dari direktori member atau tambahkan tamu baru dengan cepat.</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>Klik +1 kok setiap kali membuka kok baru di lapangan; tagihan otomatis diperbarui.</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>Jalankan Auto-Potong Deposit atau catat pembayaran QRIS, Transfer, dan Tunai.</span>
                </li>
              </ul>
              <div className="pt-2 border-t border-slate-200 flex items-center gap-2 text-xs text-slate-500">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Data klub, nomor peserta, dan kas terlindungi per akun host.</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>MabarHost — Sistem Pengelola Jadwal &amp; Iuran Bulutangkis</span>
          <span>Disusun untuk host komunitas olahraga Indonesia</span>
        </div>
      </footer>
    </div>
  );
}
