# Home Assistant Add-on: HA System Hub AI (v1.0.0)

**HA System Hub AI**, Home Assistant sisteminizin sağlığını tek bir ekrandan izleyen, arızaları **Gemini AI** ile otomatik teşhis eden, akıllı bildirimler gönderen ve adım adım çözüm YAML/CLI komutları üreten resmi Ingress uyumlu Home Assistant eklentisidir.

## 🚀 Başlıca Özellikler (v1.0.0)

- **❤️ Sistem Sağlığı Skoru & 14 İzleme Modülü**: CPU/RAM/Disk/Sıcaklık kaynakları, Konteynerler, Veritabanı (Recorder), Güvenlik Denetimi, Sistem Günlükleri, Watchdog, Otomasyon İzleyici, Pazar Yeri Güncellemeleri, Yedeklemeler, Temizlik, Git Sync, Sessiz Cihazlar, Piller ve Yetim Varlıklar.
- **🧠 Gemini AI Arıza Danışmanı**: Tespit edilen hatalar için kök neden analizi, operasyonel etki özeti, 3–5 adımlı çözüm rehberi ve tek tıkla kopyalanabilir YAML / servis çağrısı üretir.
- **🔔 Çok Kanallı Bildirim Köprüsü**: Panel içi bildirim çekmecesi, tarayıcı bildirimleri ve canlı Home Assistant `persistent_notification` / `notify.*` servis entegrasyonu.
- **🌐 Tam Ingress & Cloudflare Tunnel Uyumluluğu**: `0.0.0.0:8099` üzerinden yerleşik proxy güvenliği ve `/health` watchdog kontrolü ile kesintisiz çalışır.
- **🔄 Tek Tıkla GitHub Senkronizasyonu**: Çalışma alanı güncellemelerini tek tıkla commit/push edebilir veya temiz GitHub yükleme ZIP paketi indirebilirsiniz.

## 📦 Kurulum

### Yöntem 1: GitHub Eklenti Mağazası (Önerilen)

1. **Ayarlar** → **Eklentiler** → **Eklenti Mağazası** → Sağ üst **⋮ (Üç Nokta)** → **Depolar (Repositories)** menüsünü açın.
2. Depo adresini yapıştırıp **Ekle**'ye basın:
   ```text
   https://github.com/uyz61/Ha-Security-Ai
   ```
3. Mağazada **HA System Hub AI** eklentisini seçip **Yükle** deyin.

### Yöntem 2: Yerel `/addons` Klasörü

1. `ha_system_hub` klasörünü Home Assistant `/addons/` dizinine kopyalayın.
2. **Ayarlar** → **Eklentiler** → **Eklenti Mağazası** → **⋮** → **Depoları Yenile** yapın.
3. **HA System Hub AI** eklentisini yükleyip başlatın.
