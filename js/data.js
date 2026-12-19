/* =========================================================
   JS/DATA.JS — BANK SOAL HOTS 2026, AKUMULASI BANK,
   AUTO-SAVE, MISTAKE DRILL & BACKUP JSON
   ========================================================= */

   window.SKDData = (function () {
    const KEYS = {
      RPG: 'skd2026_rpg',
      HISTORY: 'skd2026_history',
      BANK: 'skd2026_bank',
      MISTAKES: 'skd2026_mistakes_v1',
      ACTIVE_SESSION: 'skd2026_active_session_v1',
      PREFS: 'skd2026_prefs_v1',
      API_KEY: 'skd2026_gemini_key',
      MODEL: 'skd2026_gemini_model'
    };
  
    const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
    const MAX_BANK = 250;
    const MAX_HISTORY = 30;
    const MAX_MISTAKES = 120;
  
    const PG_CONFIGS = {
      UMUM: { label: 'Umum', twk: 65, tiu: 80, tkp: 166, total: 311 },
      CUMLAUDE: { label: 'Cum Laude & Diaspora', twk: 0, tiu: 85, tkp: 0, total: 311 },
      DISABILITAS: { label: 'Disabilitas & Papua', twk: 0, tiu: 60, tkp: 0, total: 286 }
    };
  
    const RANKS = [
      { name: 'Calon Peserta', minXp: 0, nextXp: 200 },
      { name: 'CPNS Magang', minXp: 200, nextXp: 500 },
      { name: 'Analis Ahli Pertama', minXp: 500, nextXp: 1000 },
      { name: 'ASN Teladan ★', minXp: 1000, nextXp: 5000 }
    ];
  
    // =========================================================
    // 15 SOAL BAWAAN HOTS 2026 (5 TWK • 5 TIU • 5 TKP)
    // =========================================================
    const DEFAULT_QUESTIONS = [
      // --- 5 TWK ---
      {
        id: 'twk-1',
        category: 'TWK',
        subtopic: 'Nasionalisme',
        stimulus: '',
        matrixData: null,
        question: 'Sebuah kementerian meluncurkan aplikasi layanan administrasi kependudukan terpadu untuk mempercepat birokrasi nasional. Namun, evaluasi triwulan pertama menunjukkan bahwa tingkat pemanfaatan di wilayah tertinggal, terdepan, dan terluar (3T) sangat rendah akibat keterbatasan jaringan internet dan istilah teknis berbahasa asing yang sulit dipahami warga lokal. Sebagai perumus kebijakan pusat yang menjunjung semangat nasionalisme, tindakan paling tepat untuk diprioritaskan adalah ...',
        options: [
          { label: 'A', text: 'Meningkatkan kapasitas server pusat dan mempercepat pembaruan fitur antarmuka aplikasi agar verifikasi dokumen berjalan lebih efisien.', score: 0 },
          { label: 'B', text: 'Menyediakan unit layanan keliling berbasis jemput bola serta menghadirkan panduan layanan dalam bahasa daerah setempat secara berdampingan dengan bahasa Indonesia.', score: 5 },
          { label: 'C', text: 'Menyusun standar operasional prosedur pengawasan ketat bagi petugas daerah agar target jumlah pengguna aplikasi tercapai sesuai jadwal.', score: 0 },
          { label: 'D', text: 'Menggandeng perusahaan teknologi swasta untuk melakukan kampanye promosi digital secara masif melalui media sosial nasional.', score: 0 },
          { label: 'E', text: 'Memberikan pelatihan intensif bagi seluruh operator dinas daerah mengenai tata cara pelaporan kendala teknis sistem ke pemerintah pusat.', score: 0 }
        ],
        explanation: 'Nasionalisme dalam pelayanan publik menuntut keadilan akses dan persatuan bagi seluruh warga negara di berbagai wilayah tanpa terkecuali, sekaligus menghormati keberagaman bahasa daerah yang berdampingan dengan bahasa Indonesia sebagai bahasa persatuan.',
        secretTrick: 'Kunci TWK HOTS: Opsi A dan E adalah jebakan ranah Profesionalisme/TIK, sedangkan C adalah birokrasi kaku. Pilih opsi yang menyentuh persatuan, inklusivitas wilayah 3T, dan keberagaman budaya/bahasa (B).'
      },
      {
        id: 'twk-2',
        category: 'TWK',
        subtopic: 'Integritas',
        stimulus: '',
        matrixData: null,
        question: 'Andi bertugas sebagai ketua tim verifikasi penyaluran bantuan modal usaha mikro. Menjelang tenggat pencairan anggaran, ditemukan 15 berkas pemohon dari desa terpencil yang kurang satu dokumen administrasi minor karena ketidaktahuan warga, padahal hasil survei lapangan membuktikan usaha mereka sangat layak dibantu. Pimpinan dinas menyarankan agar berkas tersebut diloloskan lebih dulu demi mengejar serapan anggaran 100%, lalu dokumen menyusul bulan depan. Tindakan yang paling mencerminkan integritas adalah ...',
        options: [
          { label: 'A', text: 'Meloloskan berkas tersebut sesuai arahan pimpinan dengan membuat catatan khusus agar warga segera melengkapi dokumen demi mempercepat penyaluran bantuan.', score: 0 },
          { label: 'B', text: 'Menunda pengesahan 15 berkas tersebut dari daftar pencairan tahap ini sambil menugaskan tim pendamping membantu warga melengkapi dokumen agar tetap sah secara hukum pada tahap berikutnya.', score: 5 },
          { label: 'C', text: 'Mengalihkan kuota bantuan 15 pemohon tersebut kepada pemohon cadangan dari wilayah perkotaan yang berkas administrasinya sudah lengkap sepenuhnya.', score: 0 },
          { label: 'D', text: 'Meminta pimpinan menandatangani surat pernyataan tanggung jawab mutlak agar tim verifikasi terbebas dari risiko temuan audit di kemudian hari.', score: 0 },
          { label: 'E', text: 'Langsung melaporkan saran pimpinan tersebut kepada inspektorat daerah sebagai dugaan pelanggaran prosedur sebelum berdiskusi lebih lanjut.', score: 0 }
        ],
        explanation: 'Integritas berarti menyelaraskan pikiran, perkataan, dan tindakan dengan aturan hukum tanpa berkompromi pada manipulasi prosedur administratif, namun tetap berempati dengan memfasilitasi pendampingan agar hak warga terpenuhi secara sah.',
        secretTrick: 'Hindari jebakan "niat baik melanggar prosedur" (Opsi A) maupun "cuci tangan birokratis" (Opsi D). Integritas sejati menjaga kepatuhan aturan sekaligus memberi solusi pendampingan (B).'
      },
      {
        id: 'twk-3',
        category: 'TWK',
        subtopic: 'Bela Negara',
        stimulus: '',
        matrixData: null,
        question: 'Indonesia menghadapi potensi kerawanan krisis pangan akibat perubahan iklim ekstrem dan ketergantungan impor sejumlah komoditas pokok. Sebagai ASN di bidang penyuluhan pertanian yang memaknai nilai dasar bela negara secara utuh, langkah nyata yang paling mencerminkan indikator rela berkorban dan kemampuan awal bela negara adalah ...',
        options: [
          { label: 'A', text: 'Menyusun laporan analisis data impor pangan nasional secara presisi sebagai bahan pertimbangan kebijakan pimpinan di tingkat pusat.', score: 0 },
          { label: 'B', text: 'Menginisiasi gerakan pemanfaatan lahan tidur menjadi kebun pangan keluarga bersama warga desa di luar jam kerja serta melatih petani mengolah bibit unggul lokal tahan iklim.', score: 5 },
          { label: 'C', text: 'Mengawasi distribusi pupuk bersubsidi di tingkat pengecer sesuai jadwal tugas agar tidak terjadi penyimpangan harga.', score: 0 },
          { label: 'D', text: 'Mengikuti seminar nasional mengenai ketahanan pangan berkelanjutan untuk meningkatkan kompetensi analisis kebijakan pertanian.', score: 0 },
          { label: 'E', text: 'Memberikan bantuan paket sembako dari dana pribadi secara insidental kepada keluarga petani yang mengalami gagal panen.', score: 0 }
        ],
        explanation: 'Bela negara non-militer diwujudkan melalui pengabdian melampaui panggilan tugas rutin (rela berkorban waktu/tenaga) untuk membangun kemandirian ketahanan pangan rakyat secara berkelanjutan.',
        secretTrick: 'Bedakan Bela Negara vs Profesionalisme! Opsi A, C, D adalah tugas rutin jabatan (Profesionalisme), sedangkan E hanya bantuan sesaat. Cari kata kunci kerelaan melampaui tugas rutin + pemberdayaan ketahanan nasional (B).'
      },
      {
        id: 'twk-4',
        category: 'TWK',
        subtopic: 'Empat Konsensus Kebangsaan',
        stimulus: '',
        matrixData: null,
        question: 'Sebuah pemerintah provinsi menerbitkan Peraturan Daerah (Perda) yang mewajibkan seluruh badan usaha swasta di wilayahnya menyetorkan pungutan khusus pelestarian lingkungan yang jenis dan tarifnya tidak tercantum dalam undang-undang tentang pajak daerah dan retribusi daerah, dengan dalih pelaksanaan otonomi daerah seluas-luasnya. Jika dianalisis berdasarkan empat konsensus kebangsaan (UUD NRI Tahun 1945 dan NKRI), kelemahan mendasar Perda tersebut adalah ...',
        options: [
          { label: 'A', text: 'Bertentangan dengan prinsip negara kesatuan dan hierarki peraturan perundang-undangan karena pajak dan pungutan lain yang bersifat memaksa untuk keperluan negara harus diatur dengan undang-undang.', score: 5 },
          { label: 'B', text: 'Mengurangi daya saing investasi daerah sehingga berpotensi menghambat pertumbuhan ekonomi regional dalam jangka panjang.', score: 0 },
          { label: 'C', text: 'Melanggar hak kebebasan berusaha warga negara karena pemerintah daerah tidak diperbolehkan mengatur kewajiban lingkungan bagi sektor swasta.', score: 0 },
          { label: 'D', text: 'Mengabaikan asas musyawarah mufakat dalam penyusunan kebijakan publik yang berdampak langsung pada pelaku usaha lokal.', score: 0 },
          { label: 'E', text: 'Bertentangan dengan semangat Bhinneka Tunggal Ika karena menyamaratakan tarif pungutan bagi perusahaan besar dan usaha menengah.', score: 0 }
        ],
        explanation: 'Berdasarkan Pasal 23A UUD NRI Tahun 1945, pajak dan pungutan lain yang bersifat memaksa untuk keperluan negara diatur dengan undang-undang. Dalam prinsip NKRI, otonomi daerah tidak boleh melampaui kewenangan yang ditetapkan undang-undang nasional.',
        secretTrick: 'Soal Empat Konsensus Kebangsaan 2026 menguji analisis konstitusi tanpa menyebut nomor pasal di soal. Kaitkan kata kunci "pungutan memaksa" dengan prinsip Pasal 23A UUD 1945 & hierarki hukum NKRI (A).'
      },
      {
        id: 'twk-5',
        category: 'TWK',
        subtopic: 'Bahasa Indonesia',
        stimulus: 'Penguatan literasi data di lingkungan birokrasi menjadi prasyarat utama dalam perumusan kebijakan publik yang berbasis bukti. Tanpa kemampuan mengolah dan menafsirkan data secara akurat, ketersediaan basis data digital yang melimpah justru berisiko melahirkan keputusan yang bias akibat kesalahan pembacaan tren lapangan. Oleh karena itu, investasi pada peningkatan kapasitas analisis aparatur jauh lebih menentukan kualitas kebijakan dibandingkan sekadar pengadaan perangkat lunak pengolahan data berbiaya tinggi.',
        matrixData: null,
        question: 'Simpulan yang paling tepat dan pasti benar berdasarkan keseluruhan isi paragraf tersebut adalah ...',
        options: [
          { label: 'A', text: 'Pengadaan perangkat lunak pengolahan data berbiaya tinggi tidak lagi diperlukan apabila aparatur telah menguasai literasi data.', score: 0 },
          { label: 'B', text: 'Ketersediaan basis data digital yang melimpah selalu menjamin lahirnya kebijakan publik yang akurat dan bebas dari bias.', score: 0 },
          { label: 'C', text: 'Kualitas kebijakan publik berbasis bukti lebih ditentukan oleh kemampuan aparatur dalam menganalisis data secara tepat dibandingkan kecanggihan perangkat lunak semata.', score: 5 },
          { label: 'D', text: 'Kesalahan pembacaan tren lapangan hanya terjadi pada instansi pemerintah yang belum memiliki basis data digital terintegrasi.', score: 0 },
          { label: 'E', text: 'Seluruh anggaran teknologi informasi di instansi pemerintah harus dialihkan sepenuhnya untuk pelatihan analisis data aparatur.', score: 0 }
        ],
        explanation: 'Kalimat terakhir paragraf secara eksplisit menyatakan bahwa peningkatan kapasitas analisis aparatur lebih menentukan kualitas kebijakan dibandingkan sekadar pengadaan perangkat lunak berbiaya tinggi.',
        secretTrick: 'Eliminasi opsi berunsur klaim mutlak ekstrem: "tidak lagi diperlukan" (A), "selalu menjamin" (B), "hanya terjadi" (D), dan "harus dialihkan sepenuhnya" (E). Jawaban C paling akurat dan proporsional.'
      },
  
      // --- 5 TIU ---
      {
        id: 'tiu-1',
        category: 'TIU',
        subtopic: 'Silogisme (Perluasan Premis)',
        stimulus: '',
        matrixData: null,
        question: 'Semua peserta pelatihan kepemimpinan yang lulus evaluasi akhir mendapatkan sertifikat kelulusan. Sebagian penerima sertifikat kelulusan diusulkan untuk menduduki jabatan fungsional ahli madya. Tidak ada pegawai yang diusulkan menduduki jabatan fungsional ahli madya yang memiliki catatan pelanggaran disiplin.\n\nSimpulan yang paling sah berdasarkan premis-premis tersebut tanpa menambah asumsi adalah ...',
        options: [
          { label: 'A', text: 'Semua peserta pelatihan kepemimpinan yang lulus evaluasi akhir tidak memiliki catatan pelanggaran disiplin.', score: 0 },
          { label: 'B', text: 'Sebagian peserta pelatihan kepemimpinan yang lulus evaluasi akhir tidak memiliki catatan pelanggaran disiplin.', score: 5 },
          { label: 'C', text: 'Sebagian pegawai yang tidak memiliki catatan pelanggaran disiplin pasti lulus evaluasi akhir pelatihan kepemimpinan.', score: 0 },
          { label: 'D', text: 'Tidak ada penerima sertifikat kelulusan yang diusulkan menduduki jabatan fungsional ahli madya.', score: 0 },
          { label: 'E', text: 'Semua penerima sertifikat kelulusan tidak memiliki catatan pelanggaran disiplin.', score: 0 }
        ],
        explanation: 'Premis 1: Semua A -> B. Premis 2: Sebagian B -> C. Premis 3: Semua C -> bukan D. Karena sebagian himpunan A berada di irisan C, maka sebagian peserta yang lulus evaluasi akhir (A) dipastikan tidak memiliki catatan pelanggaran disiplin (bukan D).',
        secretTrick: 'Hukum Kuantor "Semua + Sebagian": Jika ada kombinasi kata SEMUA dan SEBAGIAN dalam 3 premis, langsung coret opsi yang diawali "Semua" atau "Tidak ada" (A, D, E gugur dalam 3 detik!).'
      },
      {
        id: 'tiu-2',
        category: 'TIU',
        subtopic: 'Penalaran Induktif (Baru)',
        stimulus: 'Hasil pemantauan kinerja pada lima badan layanan umum (BLU) selama tahun 2023–2025 mencatat tiga pola berikut:\n• BLU yang menerapkan sistem pengadaan elektronik terintegrasi mampu menekan selisih harga pasar rata-rata sebesar 19%.\n• Unit layanan yang membuka kanal pengaduan berbasis aplikasi mencatat penyelesaian keluhan masyarakat 3 kali lebih cepat dibandingkan unit yang hanya memakai kotak saran fisik.\n• Seluruh BLU yang mengalami keterlambatan pelaporan keuangan ternyata belum memiliki tenaga akuntan bersertifikat di unit verifikasinya.',
        matrixData: null,
        question: 'Generalisasi yang paling logis dan akurat berdasarkan tren data tersebut adalah ...',
        options: [
          { label: 'A', text: 'Pengadaan elektronik terintegrasi merupakan satu-satunya cara untuk mencegah terjadinya pemborosan anggaran di seluruh instansi pemerintah.', score: 0 },
          { label: 'B', text: 'Pemanfaatan sistem digital dalam pengadaan dan layanan pengaduan meningkatkan efisiensi dan responsivitas, sedangkan ketersediaan SDM akuntan berkompeten memengaruhi ketepatan pelaporan keuangan.', score: 5 },
          { label: 'C', text: 'Seluruh kotak saran fisik di kantor pelayanan publik wajib segera dihapuskan mulai tahun anggaran berikutnya.', score: 0 },
          { label: 'D', text: 'Setiap unit yang memiliki akuntan bersertifikat dipastikan tidak akan pernah mengalami keluhan dari masyarakat.', score: 0 },
          { label: 'E', text: 'Keterlambatan pelaporan keuangan hanya terjadi pada BLU yang belum menggunakan kanal pengaduan berbasis aplikasi.', score: 0 }
        ],
        explanation: 'Penalaran induktif menarik simpulan umum (generalisasi) yang merangkum keseluruhan tren dari tiga fakta spesifik secara proporsional tanpa melompat ke klaim ekstrem.',
        secretTrick: 'Filter Kata Absolut: Pada materi baru Penalaran Induktif 2026, coret opsi dengan kata "satu-satunya" (A), "wajib segera dihapuskan" (C), "tidak akan pernah" (D), atau "hanya terjadi" (E).'
      },
      {
        id: 'tiu-3',
        category: 'TIU',
        subtopic: 'Penalaran Analitis',
        stimulus: '',
        matrixData: null,
        question: 'Lima orang ASN—Ayu, Bima, Citra, Dimas, dan Eka—dijadwalkan menjadi moderator seminar nasional dari sesi ke-1 hingga sesi ke-5 (masing-masing 1 sesi) dengan ketentuan:\n• Bima tidak bertugas pada sesi ke-1 maupun sesi ke-5.\n• Citra harus bertugas tepat sebelum sesi Dimas.\n• Eka bertugas pada sesi ke-3.\n• Ayu tidak bertugas berurutan dengan Eka.\n\nSiapakah yang bertugas pada sesi ke-1 dan sesi ke-5 secara berturut-turut?',
        options: [
          { label: 'A', text: 'Ayu dan Citra', score: 0 },
          { label: 'B', text: 'Citra dan Ayu', score: 0 },
          { label: 'C', text: 'Ayu dan Dimas', score: 5 },
          { label: 'D', text: 'Dimas dan Ayu', score: 0 },
          { label: 'E', text: 'Bima dan Dimas', score: 0 }
        ],
        explanation: 'Jangkar: Eka = 3. Karena Ayu tidak berurutan dengan Eka (bukan 2 atau 4), Ayu hanya bisa di 1 atau 5. Bima bukan 1 atau 5, maka Bima hanya bisa di 2 atau 4. Pasangan berurutan Citra–Dimas hanya muat di (4,5) atau (1,2). Jika Citra=4 & Dimas=5, maka Bima=2 dan Ayu=1. Susunan: Ayu(1), Bima(2), Eka(3), Citra(4), Dimas(5).',
        secretTrick: 'Metode Jangkar & Blok: Kunci posisi pasti dulu (Eka = 3), lalu tempatkan blok gandeng (Citra–Dimas) untuk langsung mengunci dua slot sekaligus.'
      },
      {
        id: 'tiu-4',
        category: 'TIU',
        subtopic: 'Perbandingan Kuantitatif 3 Data',
        stimulus: '',
        matrixData: null,
        tableData: {
          caption: 'Perbandingan tiga tim digitalisasi',
          headers: ['Tim', 'Besaran', 'Nilai'],
          rows: [['Tim 1', 'P', '2,5 × 48 = 120'], ['Tim 2', 'Q', 'Sisa 200 setelah 37,5% = 125'], ['Tim 3', 'R', '√14.400 + 5 = 125']]
        },
        question: 'Sebuah unit kearsipan mengevaluasi produktivitas tiga tim digitalisasi dokumen dengan rincian berikut:\n• P = Jumlah dokumen yang dipindai Tim 1 selama 2,5 jam dengan kecepatan rata-rata 48 dokumen/jam.\n• Q = Sisa target dari 200 dokumen setelah Tim 2 menyelesaikan 37,5% bagiannya.\n• R = Nilai dari √14.400 + 5.\n\nManakah hubungan kuantitatif yang paling tepat di antara P, Q, dan R?',
        options: [
          { label: 'A', text: 'P = Q = R', score: 0 },
          { label: 'B', text: 'Q > R > P', score: 0 },
          { label: 'C', text: 'R > Q > P', score: 0 },
          { label: 'D', text: 'Q = R > P', score: 5 },
          { label: 'E', text: 'R > P > Q', score: 0 }
        ],
        explanation: 'Hitung masing-masing: P = 2,5 × 48 = 120. Q = Sisa setelah selesai 37,5% (3/8) -> (5/8) × 200 = 125. R = √14.400 + 5 = 120 + 5 = 125. Jadi Q = R = 125, dan keduanya lebih besar dari P = 120 (Q = R > P).',
        secretTrick: 'Hitung Sisa Langsung: Karena 37,5% = 3/8, langsung kalikan komplemennya (5/8 × 200 = 125) tanpa menghitung bagian yang selesai dulu!'
      },
      {
        id: 'tiu-5',
        category: 'TIU',
        subtopic: 'Penalaran Matriks 3×3 (Baru)',
        stimulus: '',
        matrixData: [
          ['Lingkaran Putih\n(1 Panah ↑)', 'Persegi Abu\n(2 Panah →)', 'Segitiga Hitam\n(3 Panah ↓)'],
          ['Persegi Hitam\n(2 Panah ↓)', 'Segitiga Putih\n(3 Panah ↑)', 'Lingkaran Abu\n(1 Panah →)'],
          ['Segitiga Abu\n(3 Panah →)', 'Lingkaran Hitam\n(1 Panah ↓)', '[ ? ]']
        ],
        figuralData: {
          type: 'matrix3x3',
          cells: [
            { shape: 'circle', fill: 'white', arrow: 'up', arrowCount: 1 },
            { shape: 'square', fill: 'gray', arrow: 'right', arrowCount: 2 },
            { shape: 'triangle', fill: 'black', arrow: 'down', arrowCount: 3 },
            { shape: 'square', fill: 'black', arrow: 'down', arrowCount: 2 },
            { shape: 'triangle', fill: 'white', arrow: 'up', arrowCount: 3 },
            { shape: 'circle', fill: 'gray', arrow: 'right', arrowCount: 1 },
            { shape: 'triangle', fill: 'gray', arrow: 'right', arrowCount: 3 },
            { shape: 'circle', fill: 'black', arrow: 'down', arrowCount: 1 },
            { shape: 'square', fill: 'white', arrow: 'up', arrowCount: 2, target: true }
          ]
        },
        question: 'Perhatikan matriks figural 3×3 di atas secara mendatar per baris maupun menurun per kolom. Elemen yang paling tepat untuk mengisi kotak [ ? ] pada Baris 3, Kolom 3 adalah ...',
        options: [
          { label: 'A', text: 'Persegi Putih (2 Panah ↑)', figuralSpec: { shape: 'square', fill: 'white', arrow: 'up', arrowCount: 2 }, score: 5 },
          { label: 'B', text: 'Persegi Hitam (2 Panah ↑)', figuralSpec: { shape: 'square', fill: 'black', arrow: 'up', arrowCount: 2 }, score: 0 },
          { label: 'C', text: 'Lingkaran Putih (2 Panah ↑)', figuralSpec: { shape: 'circle', fill: 'white', arrow: 'up', arrowCount: 2 }, score: 0 },
          { label: 'D', text: 'Persegi Putih (3 Panah ↑)', figuralSpec: { shape: 'square', fill: 'white', arrow: 'up', arrowCount: 3 }, score: 0 },
          { label: 'E', text: 'Segitiga Putih (2 Panah →)', figuralSpec: { shape: 'triangle', fill: 'white', arrow: 'right', arrowCount: 2 }, score: 0 }
        ],
        explanation: 'Matriks 3×3 mengikuti aturan distribusi unik (seperti Sudoku) per baris dan kolom:\n1. Bentuk: Baris 3 sudah berisi Segitiga dan Lingkaran, maka kotak [?] wajib Persegi.\n2. Warna: Baris 3 sudah berisi Abu dan Hitam, maka kotak [?] wajib Putih.\n3. Panah: Baris 3 sudah berisi (3 Panah →) dan (1 Panah ↓), maka yang tersisa adalah (2 Panah ↑).',
        secretTrick: 'Aturan Sudoku Matriks 3×3: Jangan pusing memutar gambar! Cukup cek atribut apa yang BELUM muncul pada Baris 3 (Bentuk: Persegi, Warna: Putih, Angka: 2 Panah ↑).'
      },
  
      // --- 5 TKP ---
      {
        id: 'tkp-1',
        category: 'TKP',
        subtopic: 'Pelayanan Publik',
        stimulus: '',
        matrixData: null,
        question: 'Anda bertugas di loket pelayanan terpadu satu pintu. Menjelang jam istirahat siang, seorang warga lansia datang dari desa terpencil untuk mengurus dokumen perizinan, tetapi ternyata berkas persyaratan yang dibawanya kurang satu lembar surat pengantar RT yang seharusnya diurus di kantor desa asalnya. Warga tersebut tampak kelelahan dan memohon agar tetap dibantu karena ongkos transportasi ke kota sangat mahal. Sikap paling tepat yang Anda lakukan adalah ...',
        options: [
          { label: 'A', text: 'Menjelaskan dengan ramah kekurangan berkas tersebut, lalu berinisiatif menghubungi operator desa setempat melalui saluran resmi untuk memfasilitasi pengiriman dokumen elektronik sehingga warga tidak perlu bolak-balik.', score: 5 },
          { label: 'B', text: 'Menerima berkas sementara dan memberikan nomor antrean khusus agar warga tersebut dapat langsung dilayani tanpa mengantre ulang saat kembali membawa surat pengantar.', score: 4 },
          { label: 'C', text: 'Memberikan daftar persyaratan tertulis dengan sopan dan menyarankan warga tersebut menginap di rumah kerabat dekat kota agar besok pagi bisa kembali mengurusnya.', score: 3 },
          { label: 'D', text: 'Meminta warga tersebut kembali lagi setelah jam istirahat selesai agar Anda dapat berkonsultasi dengan atasan mengenai kemungkinan pengecualian aturan.', score: 2 },
          { label: 'E', text: 'Menolak pengajuan berkas secara tegas sesuai standar operasional prosedur karena kelengkapan dokumen merupakan tanggung jawab penuh pemohon.', score: 1 }
        ],
        explanation: 'Urutan Skor: A (5) - B (4) - C (3) - D (2) - E (1). Opsi A meraih poin tertinggi (5) karena menggabungkan empati tinggi, kepatuhan pada aturan (tetap butuh surat pengantar sah), serta solusi inovatif proaktif memfasilitasi koordinasi digital antarinstansi.',
        secretTrick: 'TKP Pelayanan Publik 2026: Cari opsi yang CEKATAN + SOLUTIF + TANPA MELANGGAR ATURAN. Jangan pilih opsi yang meloloskan berkas bodong, tapi cari yang menjembatani solusi warga (A).'
      },
      {
        id: 'tkp-2',
        category: 'TKP',
        subtopic: 'Adaptasi terhadap Perkembangan TIK',
        stimulus: '',
        matrixData: null,
        question: 'Instansi Anda baru saja menerapkan sistem tata naskah dinas elektronik berbasis awan (cloud) untuk menggantikan disposisi surat kertas. Beberapa pegawai senior di unit Anda mengeluh kesulitan mengoperasikan sistem baru tersebut sehingga alur persetujuan dokumen menjadi tersendat. Sebagai pegawai yang lebih cepat memahami teknologi baru, tindakan Anda adalah ...',
        options: [
          { label: 'A', text: 'Membuat panduan ringkas bergambar langkah demi langkah serta meluangkan waktu mendampingi rekan senior secara langsung hingga mereka terbiasa menggunakannya secara mandiri.', score: 5 },
          { label: 'B', text: 'Mengusulkan kepada pimpinan unit agar mengadakan sesi pelatihan teknis ulang bagi seluruh pegawai yang masih mengalami kendala operasional.', score: 4 },
          { label: 'C', text: 'Membantu menginputkan dokumen milik rekan senior ke dalam sistem setiap kali mereka meminta bantuan agar target penyelesaian surat unit tidak terlambat.', score: 3 },
          { label: 'D', text: 'Fokus menyelesaikan seluruh naskah dinas bagian sendiri menggunakan sistem baru agar menjadi contoh kepatuhan digital di unit kerja.', score: 2 },
          { label: 'E', text: 'Menyarankan agar sistem disposisi kertas tetap dijalankan berdampingan dengan sistem elektronik hingga seluruh pegawai senior memasuki masa purnabakti.', score: 1 }
        ],
        explanation: 'Urutan Skor: A (5) - B (4) - C (3) - D (2) - E (1). Aspek baru "Adaptasi terhadap Perkembangan TIK" menuntut penguasaan teknologi sekaligus aksi nyata memberdayakan lingkungan kerja agar transformasi digital berjalan mandiri (bukan mengerjakan tugas mereka terus-menerus seperti C).',
        secretTrick: 'Kunci Adaptasi TIK 2026: Opsi C (mengerjakan tugas rekan) hanya skor 3 karena menciptakan ketergantungan. Skor 5 selalu ada pada aksi membuat panduan/mentoring agar rekan kerja bisa mandiri (A).'
      },
      {
        id: 'tkp-3',
        category: 'TKP',
        subtopic: 'Jejaring Kerja',
        stimulus: '',
        matrixData: null,
        question: 'Anda ditunjuk memimpin proyek lintas bidang untuk menyusun basis data terpadu penanganan stunting daerah. Pada rapat perdana, perwakilan dari dua dinas teknis lain tampak enggan berbagi data mentah karena khawatir data internal mereka akan dikritisi jika ditemukan ketidaksesuaian angka. Langkah strategis yang Anda ambil untuk membangun kolaborasi adalah ...',
        options: [
          { label: 'A', text: 'Mengajak perwakilan kedua dinas berdialog secara terbuka untuk menyepakati protokol keamanan data, tujuan bersama penyelamatan warga, serta mekanisme validasi bersama sebelum publikasi.', score: 5 },
          { label: 'B', text: 'Melibatkan pimpinan daerah untuk mengeluarkan surat edaran kewajiban penyerahan data lintas dinas sesuai tenggat waktu proyek.', score: 4 },
          { label: 'C', text: 'Meminta kedua dinas tersebut menyerahkan data ringkasan saja terlebih dahulu sambil menunggu kesiapan mereka membuka data rinci.', score: 3 },
          { label: 'D', text: 'Menggunakan data sekunder yang tersedia di badan statistik pusat agar proyek tetap berjalan tanpa bergantung pada kedua dinas tersebut.', score: 2 },
          { label: 'E', text: 'Melaporkan ketidakkooperatifan kedua dinas tersebut dalam notulen rapat resmi agar risiko keterlambatan proyek tidak dibebankan kepada tim Anda.', score: 1 }
        ],
        explanation: 'Urutan Skor: A (5) - B (4) - C (3) - D (2) - E (1). Jejaring kerja menekankan sinergi dan kolaborasi internal-eksternal yang membangun rasa saling percaya (trust) dan kesamaan visi, bukan sekadar tekanan struktural.',
        secretTrick: 'Kunci Jejaring Kerja: Hindari bekerja sendiri (D) atau langsung mengadu ke atasan (B/E). Pilih opsi yang membangun kesepakatan kolaboratif win-win lintas unit (A).'
      },
      {
        id: 'tkp-4',
        category: 'TKP',
        subtopic: 'Profesionalisme',
        stimulus: '',
        matrixData: null,
        question: 'Anda sedang menyelesaikan laporan evaluasi anggaran triwulan yang harus diserahkan kepada pimpinan pukul 16.00 sore ini. Pada pukul 14.30, seorang rekan kerja satu tim tiba-tiba meminta izin pulang lebih awal karena urusan keluarga mendesak dan menitipkan bagian analisis datanya yang baru selesai 40% kepada Anda. Sikap yang paling menunjukkan profesionalisme adalah ...',
        options: [
          { label: 'A', text: 'Menerima pelimpahan tugas tersebut secara terukur, segera memetakan prioritas pengerjaan, serta berkoordinasi dengan rekan tim lain agar seluruh bagian laporan tetap selesai akurat tepat pukul 16.00.', score: 5 },
          { label: 'B', text: 'Menyelesaikan bagian laporan Anda terlebih dahulu hingga tuntas, lalu segera mengerjakan sisa bagian rekan kerja tersebut semaksimal mungkin sebelum batas waktu.', score: 4 },
          { label: 'C', text: 'Meminta rekan tersebut menyelesaikan poin-poin inti datanya selama 20 menit sebelum pulang agar Anda lebih mudah merangkum sisanya.', score: 3 },
          { label: 'D', text: 'Melaporkan situasi tersebut kepada pimpinan untuk meminta perpanjangan waktu penyerahan laporan hingga besok pagi demi menjaga kualitas data.', score: 2 },
          { label: 'E', text: 'Menyerahkan laporan hanya berdasarkan bagian yang sudah Anda kerjakan sendiri dengan catatan bahwa bagian rekan Anda belum selesai.', score: 1 }
        ],
        explanation: 'Urutan Skor: A (5) - B (4) - C (3) - D (2) - E (1). Profesionalisme diukur dari akuntabilitas dan komitmen menjaga target organisasi tetap tercapai tepat waktu dengan kualitas terbaik meskipun muncul kendala tak terduga.',
        secretTrick: 'Kunci Profesionalisme: Jangan mengorbankan tenggat waktu organisasi (D) atau melepas tanggung jawab tim (E). Skor 5 menggabungkan manajemen prioritas + koordinasi cepat demi target tepat waktu (A).'
      },
      {
        id: 'tkp-5',
        category: 'TKP',
        subtopic: 'Anti Radikalisme',
        stimulus: '',
        matrixData: null,
        question: 'Dalam grup percakapan informal pegawai di kantor Anda, seorang rekan kerja mulai sering membagikan tautan artikel yang membenarkan tindakan main hakim sendiri dan kekerasan atas nama keyakinan tertentu terhadap kelompok masyarakat yang berbeda pandangan. Beberapa anggota grup mulai terpancing berdebat panas. Sikap tegas yang paling tepat Anda tunjukkan adalah ...',
        options: [
          { label: 'A', text: 'Menyampaikan pesan penyejuk secara objektif bahwa kekerasan dan pemaksaan kehendak bertentangan dengan nilai kemanusiaan serta kode etik ASN, sekaligus mengingatkan aturan penggunaan ruang komunikasi kantor.', score: 5 },
          { label: 'B', text: 'Menghubungi admin grup dan pimpinan unit secara langsung agar unggahan bermuatan kekerasan tersebut segera dihapus dan rekan yang bersangkutan diberi pembinaan.', score: 4 },
          { label: 'C', text: 'Mengirimkan tautan regulasi netralitas dan disiplin ASN ke dalam grup tanpa mengomentari langsung isi perdebatan agar suasana mereda sendiri.', score: 3 },
          { label: 'D', text: 'Menghubungi rekan tersebut secara pribadi untuk menasihatinya agar tidak lagi membagikan konten sensitif di grup kantor.', score: 2 },
          { label: 'E', text: 'Segera keluar dari grup percakapan tersebut agar tidak ikut terseret dalam perdebatan ideologis yang berpotensi melanggar netralitas ASN.', score: 1 }
        ],
        explanation: 'Urutan Skor: A (5) - B (4) - C (3) - D (2) - E (1). Aspek Anti Radikalisme 2026 menekankan keberanian menolak kekerasan dan pemaksaan kehendak atas keyakinan secara tegas, edukatif, dan menjaga ruang publik tetap damai serta taat aturan.',
        secretTrick: 'Kunci Anti Radikalisme: Jangan pasif/kabur (E) atau hanya diam. Skor 5 menuntut sikap aktif menolak narasi kekerasan/pemaksaan kehendak secara santun, objektif, dan berlandaskan aturan ASN (A).'
      }
    ];
  
    // =========================================================
    // SAFE LOCALSTORAGE HELPERS
    // =========================================================
    function readJson(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) {
        return fallback;
      }
    }
  
    function writeJson(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (e) {
        return false;
      }
    }
  
    function removeKey(key) {
      try {
        localStorage.removeItem(key);
      } catch (e) {}
    }
  
    function escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }
  
    function questionFingerprint(q) {
      return String((q && q.question) || '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120);
    }

    function reviveMatrixData(list) {
      if (!Array.isArray(list)) return list;
      list.forEach(q => {
        if (!q) return;
        if (typeof q.tableData?.rows === 'string') {
          try { q.tableData.rows = JSON.parse(q.tableData.rows); } catch (e) { q.tableData.rows = []; }
        }
        if (typeof q.matrixData !== 'string') return;
        try {
          const parsed = JSON.parse(q.matrixData);
          q.matrixData = Array.isArray(parsed) ? parsed : null;
        } catch (e) {
          q.matrixData = null;
        }
      });
      return list;
    }
  
    // =========================================================
    // BANK SOAL (GANTI & TAMBAH KE BANK ANTI-DUPLIKAT)
    // =========================================================
    function getQuestionBank() {
      const saved = readJson(KEYS.BANK, null);
      if (Array.isArray(saved) && saved.length > 0) return reviveMatrixData(saved);
      return reviveMatrixData(DEFAULT_QUESTIONS.map(q => ({ ...q })));
    }
  
    function saveQuestionBank(list) {
      const trimmed = Array.isArray(list) ? list.slice(0, MAX_BANK) : [];
      writeJson(KEYS.BANK, trimmed);
    }
  
    function appendToQuestionBank(newItems) {
      const existing = getQuestionBank();
      const seen = new Set(existing.map(questionFingerprint));
      const uniqueNew = [];
      let skippedCount = 0;
  
      (newItems || []).forEach(item => {
        const fp = questionFingerprint(item);
        if (!fp || seen.has(fp)) {
          skippedCount++;
          return;
        }
        seen.add(fp);
        uniqueNew.push(item);
      });
  
      // Gabungkan dan jaga urutan per kategori (TWK -> TIU -> TKP) agar rapi
      const merged = [...existing, ...uniqueNew].slice(0, MAX_BANK);
      const ordered = [
        ...merged.filter(q => q.category === 'TWK'),
        ...merged.filter(q => q.category === 'TIU'),
        ...merged.filter(q => q.category === 'TKP'),
        ...merged.filter(q => !['TWK', 'TIU', 'TKP'].includes(q.category))
      ];
  
      saveQuestionBank(ordered);
      return {
        bank: ordered,
        addedCount: uniqueNew.length,
        skippedCount,
        totalCount: ordered.length
      };
    }
  
    function resetQuestionBank() {
      const fresh = DEFAULT_QUESTIONS.map(q => ({ ...q }));
      saveQuestionBank(fresh);
      return fresh;
    }
  
    // =========================================================
    // RPG STATS & RIWAYAT SESI
    // =========================================================
    function defaultRpg() {
      return {
        xp: 0,
        streak: 0,
        totalScore: 0,
        twk: { correct: 0, wrong: 0 },
        tiu: { correct: 0, wrong: 0 },
        tkp: { max: 0, sub: 0 }
      };
    }
  
    function getRpgStats() {
      const raw = readJson(KEYS.RPG, null);
      if (!raw || typeof raw !== 'object') return defaultRpg();
      return {
        xp: raw.xp || 0,
        streak: raw.streak || 0,
        totalScore: raw.totalScore || 0,
        twk: raw.twk || { correct: 0, wrong: 0 },
        tiu: raw.tiu || { correct: 0, wrong: 0 },
        tkp: raw.tkp || { max: 0, sub: 0 }
      };
    }
  
    function saveRpgStats(stats) {
      writeJson(KEYS.RPG, stats);
    }
  
    function getHistory() {
      const list = readJson(KEYS.HISTORY, []);
      return Array.isArray(list) ? list : [];
    }
  
    function saveHistory(list) {
      writeJson(KEYS.HISTORY, list.slice(0, MAX_HISTORY));
    }
  
    function addHistorySession(snapshot) {
      const list = getHistory();
      list.unshift(snapshot);
      saveHistory(list);
      return list;
    }
  
    function clearHistoryAndStats() {
      saveHistory([]);
      const rpg = getRpgStats();
      rpg.totalScore = 0;
      rpg.twk = { correct: 0, wrong: 0 };
      rpg.tiu = { correct: 0, wrong: 0 };
      rpg.tkp = { max: 0, sub: 0 };
      saveRpgStats(rpg);
      return rpg;
    }
  
    // =========================================================
    // BANK SOAL SALAH (MISTAKE DRILL)
    // =========================================================
    function getMistakes() {
      const list = readJson(KEYS.MISTAKES, []);
      return Array.isArray(list) ? reviveMatrixData(list) : [];
    }
  
    function saveMistakes(list) {
      writeJson(KEYS.MISTAKES, list.slice(0, MAX_MISTAKES));
    }
  
    function recordMistakesFromSession(questions, userAnswers) {
      const current = getMistakes();
      const mapByKey = new Map();
  
      current.forEach(item => {
        mapByKey.set(questionFingerprint(item), item);
      });
  
      questions.forEach(q => {
        const ans = userAnswers[q.id];
        const chosen = q.options.find(o => o.label === ans);
        const pts = chosen ? chosen.score : 0;
        const fp = questionFingerprint(q);
  
        if (pts === 5) {
          mapByKey.delete(fp);
        } else {
          mapByKey.set(fp, {
            id: q.id,
            category: q.category,
            subtopic: q.subtopic,
            stimulus: q.stimulus || '',
            matrixData: q.matrixData || null,
            tableData: q.tableData || null,
            statements: q.statements || null,
            figuralData: q.figuralData || null,
            question: q.question,
            options: q.options,
            explanation: q.explanation,
            secretTrick: q.secretTrick,
            lastScore: pts,
            savedAt: Date.now()
          });
        }
      });
  
      const updated = Array.from(mapByKey.values()).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
      saveMistakes(updated);
      return updated;
    }
  
    function clearMistakes() {
      saveMistakes([]);
    }
  
    // =========================================================
    // AUTO-SAVE SESI UJIAN AKTIF
    // =========================================================
    function getActiveSession() {
      const ses = readJson(KEYS.ACTIVE_SESSION, null);
      if (!ses || !Array.isArray(ses.activeQuestions) || ses.activeQuestions.length === 0) {
        return null;
      }
      return ses;
    }
  
    function saveActiveSession(sessionObj) {
      if (!sessionObj || !Array.isArray(sessionObj.activeQuestions) || sessionObj.activeQuestions.length === 0) {
        return;
      }
      writeJson(KEYS.ACTIVE_SESSION, {
        ...sessionObj,
        savedAt: Date.now()
      });
    }
  
    function clearActiveSession() {
      removeKey(KEYS.ACTIVE_SESSION);
    }
  
    // =========================================================
    // PREFERENSI UI & GEMINI CONFIG
    // =========================================================
    function getPrefs() {
      const def = {
        theme: 'light',
        fontScale: 1,
        simMode: 'LATIHAN',
        pgCategory: 'UMUM',
        isTimerEnabled: true,
        shuffleEnabled: true,
        examLimit: 'ALL'
      };
      const saved = readJson(KEYS.PREFS, null);
      return saved ? { ...def, ...saved } : def;
    }
  
    function savePrefs(partial) {
      const merged = { ...getPrefs(), ...partial };
      writeJson(KEYS.PREFS, merged);
      return merged;
    }
  
    function getApiKey() {
      return (localStorage.getItem(KEYS.API_KEY) || '').trim();
    }
  
    function saveApiKey(key) {
      const clean = String(key || '').trim();
      try {
        localStorage.setItem(KEYS.API_KEY, clean);
      } catch (e) {}
      return clean;
    }
  
    function getModel() {
      try {
        const m = (localStorage.getItem(KEYS.MODEL) || '').trim();
        const allowed = [
          'gemini-3.5-flash-lite',
          'gemini-3.5-flash',
          'gemini-2.5-flash',
          'gemini-2.5-pro'
        ];
        return allowed.includes(m) ? m : DEFAULT_MODEL;
      } catch (e) {
        return DEFAULT_MODEL;
      }
    }
  
    function saveModel(model) {
      try {
        localStorage.setItem(KEYS.MODEL, model || DEFAULT_MODEL);
      } catch (e) {}
      return model || DEFAULT_MODEL;
    }
  
    // =========================================================
    // BACKUP & RESTORE PROGRES (.JSON)
    // =========================================================
    function buildBackupPayload() {
      return {
        app: 'CAT-SKD-CPNS-2026',
        version: 3,
        exportedAt: new Date().toISOString(),
        rpgStats: getRpgStats(),
        examHistory: getHistory(),
        questionBank: getQuestionBank(),
        mistakes: getMistakes(),
        prefs: getPrefs()
      };
    }
  
    function restoreFromBackupJson(rawText) {
      const parsed = JSON.parse(rawText);
      if (!parsed || typeof parsed !== 'object' || parsed.app !== 'CAT-SKD-CPNS-2026') {
        throw new Error('File bukan backup valid dari CAT SKD CPNS 2026.');
      }
      if (parsed.rpgStats) saveRpgStats(parsed.rpgStats);
      if (Array.isArray(parsed.examHistory)) {
        parsed.examHistory.forEach(item => {
          if (item && Array.isArray(item.questions)) reviveMatrixData(item.questions);
        });
        saveHistory(parsed.examHistory);
      }
      if (Array.isArray(parsed.questionBank) && parsed.questionBank.length > 0) {
        saveQuestionBank(reviveMatrixData(parsed.questionBank));
      }
      if (Array.isArray(parsed.mistakes)) saveMistakes(reviveMatrixData(parsed.mistakes));
      if (parsed.prefs) savePrefs(parsed.prefs);
      return true;
    }
  
    return {
      DEFAULT_MODEL,
      MAX_BANK,
      PG_CONFIGS,
      RANKS,
      DEFAULT_QUESTIONS,
      escapeHtml,
      getQuestionBank,
      saveQuestionBank,
      appendToQuestionBank,
      resetQuestionBank,
      getRpgStats,
      saveRpgStats,
      getHistory,
      saveHistory,
      addHistorySession,
      clearHistoryAndStats,
      getMistakes,
      saveMistakes,
      recordMistakesFromSession,
      clearMistakes,
      getActiveSession,
      saveActiveSession,
      clearActiveSession,
      getPrefs,
      savePrefs,
      getApiKey,
      saveApiKey,
      getModel,
      saveModel,
      buildBackupPayload,
      restoreFromBackupJson
    };
  })();