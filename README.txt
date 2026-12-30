WEBSITE TAMAN BUNGA 3D — PETUNJUK
=================================

ISI FOLDER
- index.html   : struktur halaman popup, kunci, gerbang, dan taman
- style.css    : desain pembuka romantis (plum-rose/blush) + animasi gerbang
- script.js    : JavaScript + scene taman 3D menggunakan Three.js

CARA MENJALANKAN DI WINDOWS
1. Ekstrak website_taman_bunga_3d.zip.
2. Buka Visual Studio Code.
3. Pilih File > Open Folder, lalu pilih folder website_taman_bunga_3d.
4. Instal ekstensi Live Server jika belum ada.
5. Klik kanan index.html > Open with Live Server.
6. Pastikan laptop/HP terhubung ke internet karena Three.js dimuat dari CDN
   (tersedia CDN cadangan) dan font "Great Vibes" untuk tulisan finale.

ALUR (mengikuti MP4 referensi "her-garden — three.js")
1. Popup pembuka romantis (plum-rose/blush pink) "APAKAH ANDA SIAP?" muncul.
   IYA menampilkan surat dan kunci tergantung.
2. TIDAK membuat pesan menunggu; pengguna masih bisa memilih IYA.
3. Sentuh kunci untuk menuju gerbang. Di atas gerbang tampil jam kecil
   gaya MP4: 18:00 dengan ikon matahari.
4. Kunci bergerak ke lubang kunci, berputar, dan gerbang terbuka.
5. Kamera SPIRAL DOWN dari langit ke taman selama 4,6 detik — persis
   rumus di MP4: k = 1 - ease(t/4.6), angle = 1.35*k*k,
   back = -30*k diputar mengelilingi sumbu tegak, tinggi eye + 19*k.
   Saat spiral, teks pembuka MP4 tampil lalu memudar:
   "POV — she loves flowers... so I coded her a garden that never wilts".
6. Setelah mendarat, jam kecil muncul di atas tengah dan berjalan:
   18:00 (matahari) -> 19:30 berubah ikon bulan -> 20:58... sambil
   kamera berjalan rendah di antara bunga-bunga besar.
   Langit berubah: keemasan -> oranye senja -> merah -> ungu ->
   biru malam berbintang; bunga mulai bercahaya; bulan purnama naik.
7. FINALE (sekitar 20:58, jam memudar pergi): kunang-kunang berkumpul
   membentuk hati-hati dari titik cahaya di langit, lalu menulis
   "for you" dalam huruf cursive bercahaya. Tombol ULANGI PERJALANAN
   muncul setelah finale selesai (21:30).

PENGATURAN DURASI & JAM
Buka script.js dan cari SETTINGS:
  DAY_CYCLE_SECONDS: 150        // total 18:00 -> 21:30 termasuk spiral
  SPIRAL_SECONDS: 4.6           // durasi spiral turun (persis MP4)
  CLOCK_START_MINUTES: 18 * 60  // mulai 18:00
  CLOCK_END_MINUTES: 21 * 60+30 // selesai 21:30
Nilai 150 berarti satu siklus berlangsung 2,5 menit.
Contoh: 90 = 1,5 menit (lebih cepat), 300 = 5 menit.

CATATAN
- Render taman menggunakan Three.js dan WebGL, bukan gambar/video latar.
- Kepala bunga adalah sprite atlas (20 jenis bunga dilukis di canvas
  2560x2048 seperti MP4: mawar, peony, marigold, melati, bunga matahari,
  aster, daisy, poppy, tulip, cosmos, lavender, krisan, dahlia, pansy,
  hidrangea, hibiscus, sakura, cornflower, carnation, anggrek) sebagai
  billboard yang selalu menghadap kamera, ditanam berkelompok per
  petak 7x9 m di atas batang melengkung + daun runcing; total 3400
  bunga + 42000 helai rumput bilah instanced 3D di atas dataran rendah
  yang luas penuh bunga sampai horizon (tanpa gunung).
  Kunci gerbang beranimasi masuk-putar dengan pelat kunci bundar dan
  bunyi klik/cicit WebAudio; kunang-kunang finale memakai shader
  berkelip per-titik; bulan purnama bertekstur kawah dari canvas.
- Teknik render: semua prosedural + instanced (bunga, 42.000 bilah
  rumput, batang, daun, batu tepi kolam, kupu-kupu sore hari),
  tekstur PBR (map + roughness + bump dari canvas yang sama),
  kolam planar reflection (Reflector)
  di cekungan lembah, dan post-processing UnrealBloom + color
  grading split-tone hangat/teal per waktu (otomatis nonaktif aman
  bila addon gagal dimuat).
  kualitas sangat dipengaruhi GPU, browser, dan ukuran layar.
- Apabila layar 3D kosong, buka melalui Live Server (jangan double-click
  index.html), pastikan internet aktif, lalu lihat Console (F12 > Console).
MUSIK (Hanya Untukmu — Ten2Five)
- File lagu tidak disertakan karena hak cipta. Letakkan file MP3
  milikmu bernama hanya-untukmu.mp3 di folder yang sama dengan
  index.html.
- Alur: tekan IYA -> lagu berputar selama perjalanan -> lagu habis
  -> penutup "good bye son" muncul dengan tombol MULAI LAGI.
  Tombol ♪ di taman untuk jeda/putar musik. Bila file tidak ada,
  penutup muncul di akhir siklus taman.
