/*
 * Two languages: English at the plain URLs (/, /blog) and Indonesian under /id.
 * The proxy rewrites plain URLs to /en internally, so every public page lives in app/[lang].
 */

export const LOCALES = ["en", "id"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

export const hasLocale = (v: string): v is Locale => (LOCALES as readonly string[]).includes(v);

/** A public path in the given language: "/blog" → "/id/blog". */
export function localePath(lang: Locale, path: string) {
  if (lang === DEFAULT_LOCALE) return path;
  return path === "/" ? `/${lang}` : `/${lang}${path}`;
}

const en = {
  meta: {
    title: "Basefit — Storage, kept healthy",
    description: "Find what fills your drives and clear it safely — on your PC and anything you plug in. You review everything first.",
    blogDescription: "Releases, guides and the thinking behind Basefit.",
    changelogDescription: "Every Basefit release, what changed and why.",
  },
  nav: {
    features: "Features",
    app: "App",
    recovery: "Recovery",
    blog: "Blog",
    changelog: "Changelog",
    download: "Download",
    github: "Basefit on GitHub",
    home: "Basefit home",
    themeToggle: "Switch light or dark theme",
    language: "Bahasa Indonesia",
    languageShort: "ID",
    skip: "Skip to content",
  },
  hero: {
    chip: ["drive C:", "healthy"],
    title: ["Storage, kept ", "healthy", "."],
    lede: "Find what fills your drives and clear it safely — on your PC and anything you plug in.",
    download: "Download for Windows",
    tour: "See what it does",
  },
  stack: {
    label: "A drive drawn as stacked layers: app caches, Windows, installed apps and downloads, with 12.4 GB freed on top.",
    freed: "freed",
    back: "back to you",
    caches: "app caches",
    windows: "windows",
    apps: "installed apps",
    downloads: "downloads",
    scanning: "scanning drive C:",
    cleaning: "clearing 12.4 GB",
    done: "12.4 GB freed",
  },
  facts: {
    label: "At a glance",
    items: [
      ["Price", "Free"],
      ["Runs on", "Windows 10 & 11"],
      ["Also cleans", "Android, USB & SD"],
      ["Version", ""],
    ] as [string, string][],
  },
  features: {
    title: "Every gigabyte, accounted for.",
    lede: "Six focused tools with one rule: you see the reason before anything is removed.",
    items: [
      ["Know why it’s full", "Windows, apps, caches, page files, dev tools, downloads and media — each measured, explained and linked to its fix."],
      ["Clear the clutter", "Temp files, crash dumps, update leftovers and browser caches. Never your history or passwords."],
      ["Uninstall cleanly", "Desktop and Store apps with real sizes and icons. Leftovers are swept up afterwards."],
      ["Find heavy folders", "Space Lens ranks any folder by size, so the biggest one stands out."],
      ["Reclaim build folders", "node_modules, target, .next and friends — only beside the manifest that can rebuild them."],
      ["Phones and drives, too", "Android over USB or Wi‑Fi, plus USB sticks and SD cards: app caches, thumbnails and old APKs."],
    ] as [string, string][],
  },
  inside: {
    title: "One calm place for every drive.",
    lede: "Search on every page, every list reviewable item by item, and a 30-second tour to start.",
    pages: "Pages in the app",
    tools: ["Overview", "Storage", "Clean up", "Apps", "Space Lens", "Projects", "Devices", "Recovery"],
  },
  recovery: {
    title: ["When something ", "goes missing", "."],
    lede: "Bring back deleted files, repair damaged ones and fix drives that misbehave. Restores are written as new files — originals are never overwritten.",
    getBack: "get files back",
    fix: "fix what’s broken",
    getBackItems: [
      ["Recycle Bin", "Put deleted files back exactly where they were."],
      ["Previous versions", "Pull lost files out of the snapshots Windows keeps."],
      ["Deep undelete", "Recover files after an emptied bin or a quick format."],
    ] as [string, string][],
    fixItems: [
      ["Damaged files", "Find empty, cut-off and mislabelled photos and documents."],
      ["Drive repair", "Fix file system errors and undo the shortcut virus."],
      ["Windows repair", "Replace damaged system files from Windows Update."],
    ] as [string, string][],
  },
  safety: {
    title: "Careful by default.",
    lede: "A cleaner is only useful if you can trust it. Four rules Basefit never bends.",
    rules: [
      ["Review first, always.", "Scans only read. Nothing is removed until you confirm a list you can inspect item by item."],
      ["Your files stay out of it.", "Documents, photos and personal folders are never scanned. Old installers and phone backups are listed separately, off by default."],
      ["Files in use are left alone.", "Anything Windows has open is skipped and reported, never forced."],
      ["System folders are off limits.", "Windows, Program Files and your user folders are refused outright, whatever you click."],
    ] as [string, string][],
  },
  closing: {
    title: "Make room. Keep it that way.",
    lede: "Free for Windows 10 and 11. Updates itself and keeps your settings.",
    cta: "Download Basefit",
  },
  blog: {
    label: "blog",
    title: ["Notes from the ", "basement", "."],
    lede: "Releases, guides and the thinking behind Basefit — from the people who make it.",
    empty: "No posts yet. Check back soon.",
    latest: "latest",
    fromBlog: "From the blog.",
    allPosts: "All posts",
    backToAll: "all posts",
    more: "more from the blog",
    minRead: "min read",
    notFound: "Post not found",
    englishOnly: "",
  },
  changelog: {
    label: "changelog",
    title: ["What’s ", "new", "."],
    lede: "Every release of Basefit, what changed and why. Updates install themselves.",
    unreleased: "unreleased",
    latest: "latest",
    kinds: { new: "new", improved: "improved", fixed: "fixed" },
    all: "All releases on GitHub",
  },
  footer: {
    tagline: "Storage, kept healthy. On your PC and the devices you plug in.",
    product: "Product",
    resources: "Resources",
    project: "Project",
    features: "Features",
    app: "The app",
    recovery: "Recovery",
    safety: "Safety",
    blog: "Blog",
    changelog: "Changelog",
    latest: "Latest release",
    releases: "All releases",
    issue: "Report an issue",
    top: "back to top ↑",
  },
};

export type Dict = typeof en;

const id: Dict = {
  meta: {
    title: "Basefit — Penyimpanan tetap sehat",
    description: "Lihat apa yang memenuhi drive-mu dan bersihkan dengan aman — di PC dan perangkat yang kamu colok. Semua kamu tinjau dulu.",
    blogDescription: "Rilis, panduan, dan cerita di balik Basefit.",
    changelogDescription: "Setiap rilis Basefit, apa yang berubah dan alasannya.",
  },
  nav: {
    features: "Fitur",
    app: "Aplikasi",
    recovery: "Pemulihan",
    blog: "Blog",
    changelog: "Changelog",
    download: "Unduh",
    github: "Basefit di GitHub",
    home: "Beranda Basefit",
    themeToggle: "Ganti tema terang atau gelap",
    language: "English",
    languageShort: "EN",
    skip: "Lewati ke konten",
  },
  hero: {
    chip: ["drive C:", "sehat"],
    title: ["Penyimpanan, tetap ", "sehat", "."],
    lede: "Temukan apa yang memenuhi drive-mu dan bersihkan dengan aman — di PC dan semua yang kamu colok.",
    download: "Unduh untuk Windows",
    tour: "Lihat fiturnya",
  },
  stack: {
    label: "Drive digambar sebagai lapisan: cache aplikasi, Windows, aplikasi terpasang dan unduhan, dengan 12,4 GB dikosongkan di atas.",
    freed: "lega",
    back: "milikmu lagi",
    caches: "cache aplikasi",
    windows: "windows",
    apps: "aplikasi",
    downloads: "unduhan",
    scanning: "memindai drive C:",
    cleaning: "membersihkan 12,4 GB",
    done: "12,4 GB lega",
  },
  facts: {
    label: "Sekilas",
    items: [
      ["Harga", "Gratis"],
      ["Berjalan di", "Windows 10 & 11"],
      ["Juga membersihkan", "Android, USB & SD"],
      ["Versi", ""],
    ],
  },
  features: {
    title: "Setiap gigabyte, ada penjelasannya.",
    lede: "Enam alat dengan satu aturan: kamu lihat alasannya sebelum apa pun dihapus.",
    items: [
      ["Tahu kenapa penuh", "Windows, aplikasi, cache, page file, dev tools, unduhan dan media — diukur, dijelaskan, dan ada solusinya."],
      ["Bersihkan sampah", "File temp, crash dump, sisa update dan cache browser. Riwayat dan password tidak disentuh."],
      ["Uninstall bersih", "Aplikasi desktop dan Store dengan ukuran dan ikon asli. Sisanya ikut dibersihkan."],
      ["Temukan folder berat", "Space Lens mengurutkan folder menurut ukuran, yang terbesar langsung kelihatan."],
      ["Kosongkan folder build", "node_modules, target, .next dan kawan-kawan — hanya jika ada manifest untuk membangunnya lagi."],
      ["Ponsel dan drive juga", "Android via USB atau Wi‑Fi, plus flashdisk dan kartu SD: cache aplikasi, thumbnail dan APK lama."],
    ],
  },
  inside: {
    title: "Satu tempat tenang untuk semua drive.",
    lede: "Pencarian di setiap halaman, setiap daftar bisa ditinjau satu per satu, dan tur 30 detik untuk memulai.",
    pages: "Halaman di aplikasi",
    tools: ["Ringkasan", "Penyimpanan", "Bersihkan", "Aplikasi", "Space Lens", "Proyek", "Perangkat", "Pemulihan"],
  },
  recovery: {
    title: ["Saat ada yang ", "hilang", "."],
    lede: "Kembalikan file terhapus, perbaiki yang rusak, dan bereskan drive yang bermasalah. Hasil pemulihan ditulis sebagai file baru — aslinya tidak pernah ditimpa.",
    getBack: "kembalikan file",
    fix: "perbaiki yang rusak",
    getBackItems: [
      ["Recycle Bin", "Kembalikan file ke tempat asalnya."],
      ["Versi sebelumnya", "Ambil file hilang dari snapshot yang disimpan Windows."],
      ["Deep undelete", "Pulihkan file setelah Recycle Bin dikosongkan atau quick format."],
    ],
    fixItems: [
      ["File rusak", "Temukan foto dan dokumen yang kosong, terpotong, atau salah format."],
      ["Perbaikan drive", "Perbaiki error file system dan bereskan virus shortcut."],
      ["Perbaikan Windows", "Ganti file sistem yang rusak dari Windows Update."],
    ],
  },
  safety: {
    title: "Hati-hati sejak awal.",
    lede: "Pembersih hanya berguna kalau bisa dipercaya. Empat aturan yang tidak pernah dilanggar Basefit.",
    rules: [
      ["Selalu tinjau dulu.", "Pemindaian hanya membaca. Tidak ada yang dihapus sebelum kamu menyetujui daftar yang bisa dicek satu per satu."],
      ["File pribadimu aman.", "Dokumen, foto dan folder pribadi tidak pernah dipindai. Installer lama dan backup ponsel dipisah dan mati secara default."],
      ["File yang dipakai dibiarkan.", "Apa pun yang sedang dibuka Windows dilewati dan dilaporkan, tidak dipaksa."],
      ["Folder sistem terlarang.", "Windows, Program Files dan folder user selalu ditolak, apa pun yang kamu klik."],
    ],
  },
  closing: {
    title: "Kosongkan ruang. Pertahankan.",
    lede: "Gratis untuk Windows 10 dan 11. Update otomatis dan pengaturanmu tetap tersimpan.",
    cta: "Unduh Basefit",
  },
  blog: {
    label: "blog",
    title: ["Catatan dari ", "basement", "."],
    lede: "Rilis, panduan, dan cerita di balik Basefit — dari orang-orang yang membuatnya.",
    empty: "Belum ada tulisan. Nantikan segera.",
    latest: "terbaru",
    fromBlog: "Dari blog.",
    allPosts: "Semua tulisan",
    backToAll: "semua tulisan",
    more: "tulisan lainnya",
    minRead: "menit baca",
    notFound: "Tulisan tidak ditemukan",
    englishOnly: "Tulisan ditampilkan dalam bahasa aslinya.",
  },
  changelog: {
    label: "changelog",
    title: ["Apa yang ", "baru", "."],
    lede: "Setiap rilis Basefit, apa yang berubah dan alasannya. Update terpasang otomatis.",
    unreleased: "belum dirilis",
    latest: "terbaru",
    kinds: { new: "baru", improved: "lebih baik", fixed: "diperbaiki" },
    all: "Semua rilis di GitHub",
  },
  footer: {
    tagline: "Penyimpanan tetap sehat. Di PC dan perangkat yang kamu colok.",
    product: "Produk",
    resources: "Sumber",
    project: "Proyek",
    features: "Fitur",
    app: "Aplikasinya",
    recovery: "Pemulihan",
    safety: "Keamanan",
    blog: "Blog",
    changelog: "Changelog",
    latest: "Rilis terbaru",
    releases: "Semua rilis",
    issue: "Laporkan masalah",
    top: "kembali ke atas ↑",
  },
};

const DICTS: Record<Locale, Dict> = { en, id };

export const getDict = (lang: Locale) => DICTS[lang];

export function formatDateFor(lang: Locale, iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  // Built from parts in UTC, so the day never shifts with the server's time zone.
  return new Intl.DateTimeFormat(lang === "id" ? "id-ID" : "en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(Date.UTC(y, (m || 1) - 1, d || 1));
}
