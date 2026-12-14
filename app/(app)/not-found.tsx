// notFound() dari halaman aplikasi (mis. /tugas/[id] yang sudah dihapus): navigasi tetap tampil.

import { PanelTidakDitemukan } from "@/components/app/panel-tidak-ditemukan";

export default function TidakDitemukan() {
  return <PanelTidakDitemukan />;
}
