const pairs=[
    ['Home','Beranda'],['Search','Cari'],['Library','Koleksi'],['Explore','Jelajahi'],['Browse','Telusuri'],
    ['My Library','Koleksi saya'],['Favorites','Favorit'],['History','Riwayat'],['Settings','Pengaturan'],
    ['Updates','Pembaruan'],['Statistics','Statistik'],['Download queue','Antrean unduhan'],['Data and storage','Data dan penyimpanan'],
    ['Downloaded only','Hanya unduhan'],['Filters all entries in your library','Filter semua judul di koleksi'],
    ['Incognito mode','Mode samaran'],['Pauses watch, read & search history','Jeda riwayat tontonan, bacaan dan pencarian'],
    ['About','Tentang'],['Close','Tutup'],['Back','Kembali'],['Next','Berikutnya'],['Previous','Sebelumnya'],
    ['Cancel','Batal'],['Save','Simpan'],['Remove','Hapus'],['Edit','Ubah'],['Done','Selesai'],['Play','Putar'],
    ['Loading…','Memuat…'],['Watch now','Tonton sekarang'],['Watch Now','Tonton Sekarang'],['Read Now','Baca Sekarang'],
    ['More Like This','Mirip dengan ini'],['Continue Watching','Lanjutkan menonton'],['Continue Reading','Lanjutkan membaca'],
    ['See All','Lihat semua'],['View All','Tampilkan semua'],['Episodes','Episode'],['Chapters','Bab'],
    ['Overview','Ringkasan'],['Trending','Sedang tren'],['Popular','Populer'],['Genres','Genre'],['Recommendations','Rekomendasi'],
    ['Watchlist','Daftar tontonan'],['Watch List','Daftar Tontonan'],['Read List','Daftar Bacaan'],['Downloads','Unduhan'],
    ['All','Semua'],['Retry','Coba lagi'],['Filter','Saring'],['Quality','Kualitas'],['Speed','Kecepatan'],['Subtitles','Takarir'],
    ['Skip Intro','Lewati Intro'],['Next Episode','Episode berikutnya'],['Auto next','Putar berikutnya'],['Auto skip','Lewati otomatis'],
    ['On','Aktif'],['Off','Nonaktif'],['Language','Bahasa'],['Title language','Bahasa judul'],
    ['Episode update notifications','Notifikasi episode baru'],['Check for new episodes now','Cek episode baru sekarang'],
    ['New episodes from your watchlist are sent as Android push notifications','Episode baru dari daftar tontonan dikirim melalui notifikasi Android'],
    ['Profile','Profil'],['Kagenime settings','Pengaturan Kagenime'],['View profile','Lihat profil'],['Edit profile','Edit profil'],
    ['Profile photo','Foto profil'],['Change profile photo','Ubah foto profil'],['Save profile','Simpan profil'],['Remove banner','Hapus banner'],
    ['Name color','Warna nama'],['Photo border','Bingkai foto'],['Profile background','Latar profil'],['Changes saved','Perubahan tersimpan'],
    ['Privacy','Privasi'],['Private profile','Profil privat'],['Share synced favorites and history','Bagikan favorit dan riwayat tersinkron'],
    ['Manage sync in Data and storage','Atur sinkronisasi di Data dan penyimpanan'],['Player','Pemutar'],
    ['Autoplay next episode','Putar episode berikutnya otomatis'],['Video brightness','Kecerahan video'],['Video volume','Volume video'],
    ['Skip intro automatically','Lewati intro otomatis'],['Default intro duration','Durasi intro default'],['Default quality','Kualitas default'],
    ['Without intro markers skip from the start · Set to 0 to disable','Jika waktu intro tidak tersedia, lewati dari awal video · 0 untuk menonaktifkan'],
    ['Notifications','Notifikasi'],['Anime updates','Update anime'],['Social','Sosial'],['Friends','Teman'],['Contact admin','Hubungi admin'],
    ['App version','Versi aplikasi'],['Sign out','Keluar'],['Loading anime','Sedang memuat anime'],['Switching servers','Mengganti server'],
    ['Preparing player','Menyiapkan pemutar'],['Loading profile…','Memuat profil…'],['Comments','Komentar'],['Months','Bulan'],['Minutes','Menit'],
    ['All episodes','Semua episode'],['No comments yet','Belum ada komentar'],['Delete comment','Hapus komentar'],['Send','Kirim'],
    ['Comment on this episode','Komentar episode ini'],['Comment on this anime','Komentar untuk anime ini'],['Load more','Muat lainnya'],
    ['Add friend','Tambah teman'],['Remove friend','Hapus teman'],['Accept request','Terima permintaan'],['Cancel request','Batalkan permintaan'],
    ['Decline','Tolak'],['Friends and requests','Teman dan permintaan'],['Name or username','Nama atau username'],['No results','Tidak ada hasil'],
    ['Clan name','Nama clan'],['Create clan','Buat clan'],['Clan members','Anggota clan'],['Leave clan','Keluar clan'],['Join','Gabung'],
    ['Waiting','Menunggu'],['Sent','Terkirim'],['No data yet','Belum ada data'],['No titles yet','Belum ada judul'],
    ['Collection not shared','Koleksi tidak dibagikan'],['10 EXP per minute watched · 100 EXP per level','10 EXP per menit menonton · 100 EXP per level'],
    ['Connecting…','Menghubungkan…'],['Join conversation','Gabung percakapan'],['History on this device','Riwayat di perangkat ini'],
    ['Clear history','Hapus riwayat'],['Waiting for other devices','Menunggu perangkat lain terhubung'],['Type a message…','Tulis pesan…'],
    ['Share the current episode','Bagikan episode yang sedang diputar'],['Message','Pesan'],
    ['Messages go directly to connected devices and are saved on each phone','Pesan dikirim langsung ke perangkat yang tersambung dan disimpan di HP masing-masing'],
    ['A direct connection may reveal your IP address to other participants','Koneksi langsung dapat memperlihatkan alamat IP kamu kepada peserta lain'],
    ['This username is taken','Username sudah digunakan'],['This clan name is taken','Nama clan sudah digunakan'],
    ['Please wait before trying again','Tunggu sebentar sebelum mencoba lagi'],['Kagenime sync','Sinkronisasi Kagenime'],
    ['Anime, manga and novels in one Android app','Anime, manga dan novel dalam satu aplikasi Android'],
    ['Kagenime guide','Panduan Kagenime'],['Checking watchlist for new episodes…','Memeriksa episode baru…'],
    ['Sign-in cancelled','Login dibatalkan'],['Session expired, sign in again','Sesi berakhir, masuk kembali'],
    ['Check your connection and Google account configuration','Tidak bisa terhubung, periksa jaringan dan konfigurasi akun Google'],
] as const
const en=new Map<string,string>(pairs.map(([e,i])=>[i,e]))
const id=new Map<string,string>(pairs)
export function language(){
    return localStorage.getItem('kagenime.lang')||(navigator.language.startsWith('id')?'id':'en')
}
export function translate(text:string,lang:string){
    const key=text.trim()
    const value=(lang==='id'?id:en).get(key)
    return value?text.replace(key,value):text
}
