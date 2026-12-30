import type { Locale } from "./i18n";

/*
 * Release notes, newest first. Written by hand from the commit history; keep each
 * line short and about what a user notices. `version: null` is work not yet released.
 */

export type ChangeKind = "new" | "improved" | "fixed";
type Text = Record<Locale, string>;

export type Release = {
  version: string | null;
  date: string;
  title: Text;
  summary: Text;
  changes: { kind: ChangeKind; text: Text }[];
};

export const RELEASES: Release[] = [
  {
    version: null,
    date: "2026-12-30",
    title: { en: "Safer deletes, new look", id: "Hapus lebih aman, tampilan baru" },
    summary: {
      en: "A hard stop in front of every permanent delete, plus a calmer, crisper app.",
      id: "Pengaman di depan setiap penghapusan permanen, plus aplikasi yang lebih tenang dan tajam.",
    },
    changes: [
      {
        kind: "new",
        text: {
          en: "Watch my drives: Basefit waits in the tray and tells you before a drive fills up.",
          id: "Pantau drive: Basefit menunggu di tray dan memberi tahu sebelum drive penuh.",
        },
      },
      {
        kind: "new",
        text: {
          en: "Space Lens finds large files and duplicates, and always keeps one copy.",
          id: "Space Lens mencari file besar dan duplikat, dan selalu menyisakan satu salinan.",
        },
      },
      {
        kind: "new",
        text: {
          en: "Storage shows what changed since last week, and History lists everything removed.",
          id: "Storage menunjukkan apa yang berubah sejak minggu lalu, dan History mencatat semua yang dihapus.",
        },
      },
      {
        kind: "new",
        text: {
          en: "Never touch: pick folders Basefit must leave alone.",
          id: "Never touch: pilih folder yang tidak boleh disentuh Basefit.",
        },
      },
      {
        kind: "new",
        text: {
          en: "Projects can clear Docker’s build cache and shrink Docker and WSL disks.",
          id: "Projects bisa membersihkan build cache Docker serta mengecilkan disk Docker dan WSL.",
        },
      },
      {
        kind: "improved",
        text: {
          en: "Space Lens moves things to the Recycle Bin instead of deleting them.",
          id: "Space Lens memindahkan ke Recycle Bin, bukan langsung menghapus.",
        },
      },
      {
        kind: "fixed",
        text: {
          en: "The window buttons and switches now match the theme.",
          id: "Tombol jendela dan sakelar kini mengikuti tema.",
        },
      },
      {
        kind: "fixed",
        text: {
          en: "Drive roots, Windows, Program Files and your user folders are refused outright — also through junctions, and never retried as admin.",
          id: "Root drive, Windows, Program Files dan folder user selalu ditolak — juga lewat junction, dan tidak pernah dicoba ulang sebagai admin.",
        },
      },
      {
        kind: "fixed",
        text: {
          en: "Uninstall leftovers can only remove the paths Basefit offered you.",
          id: "Sisa uninstall hanya bisa menghapus path yang memang ditawarkan Basefit.",
        },
      },
      {
        kind: "improved",
        text: {
          en: "Space Lens keeps everything under Windows off limits.",
          id: "Space Lens tidak menyentuh apa pun di dalam folder Windows.",
        },
      },
      {
        kind: "new",
        text: { en: "New mark and icon: a drive, with the space you got back on top.", id: "Logo dan ikon baru: sebuah drive, dengan ruang yang kembali di atasnya." },
      },
      {
        kind: "improved",
        text: {
          en: "Snappier motion: buttons respond to presses, dialogs settle in, and one pill glides between options.",
          id: "Gerakan lebih responsif: tombol bereaksi saat ditekan, dialog muncul halus, dan satu pill meluncur antar pilihan.",
        },
      },
      {
        kind: "improved",
        text: { en: "Reduced motion is respected everywhere.", id: "Pengaturan reduced motion dihormati di semua tempat." },
      },
    ],
  },
  {
    version: "0.3.0",
    date: "2026-11-18",
    title: { en: "Recovery, in beta", id: "Pemulihan, versi beta" },
    summary: {
      en: "Six tools for when something goes missing. Every restore is written as a new file.",
      id: "Enam alat untuk saat ada yang hilang. Setiap pemulihan ditulis sebagai file baru.",
    },
    changes: [
      {
        kind: "new",
        text: {
          en: "Recovery hub: Recycle Bin restore, Previous versions, Deep undelete, Damaged files, Drive repair and Windows repair.",
          id: "Hub Pemulihan: Recycle Bin, Versi sebelumnya, Deep undelete, File rusak, Perbaikan drive dan Perbaikan Windows.",
        },
      },
      {
        kind: "improved",
        text: {
          en: "Pages keep their state — scans and results survive switching pages.",
          id: "Halaman menyimpan keadaannya — hasil pemindaian tetap ada saat pindah halaman.",
        },
      },
      {
        kind: "improved",
        text: { en: "Shorter confirm dialogs that say just what matters.", id: "Dialog konfirmasi lebih singkat, langsung ke intinya." },
      },
      {
        kind: "improved",
        text: { en: "Smaller, aligned icons in the Apps list.", id: "Ikon lebih kecil dan rapi di daftar Aplikasi." },
      },
    ],
  },
  {
    version: "0.2.0",
    date: "2026-11-17",
    title: { en: "First release", id: "Rilis pertama" },
    summary: {
      en: "Basefit's first public build for Windows 10 and 11.",
      id: "Build publik pertama Basefit untuk Windows 10 dan 11.",
    },
    changes: [
      {
        kind: "new",
        text: {
          en: "Overview, Storage, Clean up, Apps, Space Lens, Projects and Devices.",
          id: "Ringkasan, Penyimpanan, Bersihkan, Aplikasi, Space Lens, Proyek dan Perangkat.",
        },
      },
      {
        kind: "new",
        text: {
          en: "Every scan only reads; nothing is removed until you confirm the list.",
          id: "Setiap pemindaian hanya membaca; tidak ada yang dihapus sebelum kamu menyetujui daftarnya.",
        },
      },
    ],
  },
];
