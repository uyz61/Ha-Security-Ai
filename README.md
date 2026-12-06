# Home Assistant Add-on: HA System Hub AI (v1.0.6)

[![Home Assistant Add-on](https://img.shields.io/badge/Home%20Assistant-Add--on%20Store-41BDF5?logo=home-assistant)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fuyz61%2FHa-Security-Ai)

Home Assistant **System Hub** (`juju35/ha-system-hub`) tabanlı sistem izleme konsolu ve **Gemini AI** destekli arıza teşhis, akıllı bildirim ve adım adım çözüm önerisi platformu.

---

## 📦 Home Assistant Mağazasına Kurulum (Add-on Store)

1. Home Assistant arayüzünde **Ayarlar → Eklentiler → Eklenti Mağazası** sayfasını açın.
2. Sağ üstteki **⋮ (Üç Nokta)** menüsünden **Depolar (Repositories)** seçeneğine tıklayın.
3. Bu GitHub depo adresini ekleyin:
   ```text
   https://github.com/uyz61/Ha-Security-Ai
   ```
4. **Ekle (Add)** butonuna basın; mağazada **HA System Hub AI** eklentisi görünecektir.
5. **Yükle (Install)** diyerek kurulumu başlatın ve **Başlat (Start)** butonuna basın.

> 💡 **İpucu:** Farklı bir GitHub hesabına yüklemek isterseniz `repository.yaml`, `ha_system_hub/config.yaml` ve bu `README.md` içindeki `uyz61/Ha-Security-Ai` adresini kendi depo adresinizle değiştirebilirsiniz.

---

## 🚀 Öne Çıkan Özellikler (v1.0.6)

- **❤️ 14 System Hub Modülü Tek Konsolda**: Kaynaklar, Konteynerler, Veritabanı, Güvenlik, Sistem Günlükleri, Watchdog, Otomasyonlar, Güncellemeler, Yedeklemeler, Temizlik, Git Sync, Sessiz Cihazlar, Piller ve Yetim Varlıklar (Light/Dark tema & mobil uyumlu).
- **🧠 Gemini AI Arıza Danışmanı (`/api/ai/diagnose` & `gemini_advisor.py`)**: Hata ve logları analiz ederek kök neden, operasyonel etki, adım adım çözüm rehberi ve kopyalanabilir YAML/CLI komutları üretir.
- **🔔 Home Assistant Bildirim & Log Köprüsü (`/api/ha/notify`, `/api/ha/fetch-logs`)**: Canlı Home Assistant instance'ından `/api/error/all` hatalarını çeker ve `persistent_notification` veya `notify.*` servisine bildirim gönderir.
- **🔄 Tek Tıkla GitHub Yükleme & Temiz ZIP Paketi**: Uygulama içindeki **GitHub Yükle** panelinden tek tıkla commit/push yapabilir veya GitHub web yüklemesi için temiz `.zip` arşivi indirebilirsiniz.

---

## 📁 Depo Yapısı

```text
.
├── .github/workflows/builder.yaml   # Çoklu mimari (amd64, aarch64, armv7, armhf) GitHub Actions doğrulama
├── repository.yaml                  # Home Assistant Add-on Store depo tanımı
├── ha_system_hub/                   # Home Assistant Eklenti (Add-on) klasörü
│   ├── config.yaml                  # Supervisor ayarları, Ingress (8099) & yapılandırma şeması
│   ├── build.yaml                   # Çoklu mimari Alpine taban imajları
│   ├── Dockerfile                   # Node.js + Express + Vite üretim imajı
│   ├── run.sh                       # Supervisor seçeneklerini okuyan başlangıç betiği
│   ├── README.md / DOCS.md / CHANGELOG.md
│   ├── icon.png / logo.png          # Mağaza ikon ve logosu
│   └── app/                         # Paketlenmiş üretim sunucusu & arayüzü
├── ha-system-hub/                   # Home Assistant özel bileşeni (custom_components/system_hub + gemini_advisor.py)
├── src/                             # React + TypeScript + Tailwind arayüz kaynak kodları
└── server.ts                        # Express backend, Gemini AI & GitHub yükleme servisi
```

---

## 💻 Yerel Geliştirme (Geliştiriciler İçin)

```bash
cp .env.example .env
npm install
npm run dev
```

Uygulama varsayılan olarak `http://localhost:3000` adresinde çalışır. Üretim paketini ve eklenti klasörünü güncellemek için:

```bash
npm run lint
npm run build:addon
```
