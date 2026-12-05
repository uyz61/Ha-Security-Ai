# HA System Hub AI — Dokümantasyon

## Başlangıç

Eklentiyi başlattıktan sonra **Web Kullanıcı Arayüzünü Aç** butonuna tıklayarak Home Assistant Ingress üzerinden yönetim paneline doğrudan erişebilirsiniz. Yerel ağdan doğrudan erişmek isterseniz **Yapılandırma → Ağ** bölümündeki `8099/tcp` portunu kullanabilirsiniz.

## Yapılandırma Seçenekleri

- `language` (`tr` | `en`): Arayüz ve Gemini AI çözüm rehberi dili.
- `auto_diagnose_on_fault` (`bool`): Yeni bir arıza algılandığında otomatik olarak Gemini AI teşhisini başlatır.
- `gemini_api_key` (`str`): Arıza teşhisi için Google Gemini API anahtarı.
- `ha_url` (`str`): İsteğe bağlı harici Home Assistant URL adresi (boş bırakıldığında Supervisor iç köprüsü kullanılır).
- `ha_token` (`str`): İsteğe bağlı Home Assistant Long-Lived Access Token.
- `ha_notify_service` (`str`): Mobil bildirimler için hedef servis adı (ör. `notify.mobile_app_telefon`).

## Home Assistant Özel Bileşeni (Opsiyonel)

`ha-system-hub/custom_components/system_hub/` klasörünü Home Assistant `/config/custom_components/system_hub/` dizinine kopyalarsanız `system_hub.analyze_fault_with_gemini` servisi doğrudan Home Assistant otomasyonlarından da çağrılabilir.

## Cloudflare Tunnel / Ters Proxy Desteği

Eklenti, resmi Cloudflare IPv4/IPv6 aralıklarını ve Home Assistant Supervisor / Docker proxy alt ağlarını `trusted_proxies` ayarında yerleşik olarak içerir ve `/health` ile `HEAD /` kontrollerini destekler.
