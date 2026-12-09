# Tri Plan

Triatlon antrenman planlayici. Web ve Android.

## Yerel calistirma

```sh
npm start
```

Adres: `http://localhost:7777` (veya `PORT=18437 npm start`).

Yerel veri: `data/state.json`. Bu dosya Git'e girmez.

## Firebase (hesaplar)

Kayit ve giris Firebase Authentication ile yapilir. Ayarlar: `lib/firebase.js`
(proje `receptri`). Sifre bu projede saklanmaz; SDK gerekmez, Identity Toolkit
REST kullanilir.

Konsolda bir kez yapilmasi gerekenler:

1. Firebase Console > Authentication > Get started.
2. Sign-in method > Email/Password > Enable.

Bu adim yapilmazsa kayit ve giris "Firebase konsolunda Authentication baslat
ve E-posta/Sifre yontemini ac." hatasi verir.

## Testler

```sh
npm test
```

## Android APK

```sh
./android/build-apk.sh
```

Cikti: `dist/TriPlan.apk`.

## Web (Vercel)

Web surumu tarayicida `localStorage` kullanir. Sunucu veya veritabani gerekmez.
Mobil API katmani (`mobile/api-local.js`) web icin de paketlenir.

```sh
npm run build:web
```

Cikti: `web/dist`. Vercel bu klasoru yayinlar.

Strava icin iki sunucusuz fonksiyon vardir:

- `/api/proxy`: Strava isteklerini tarayici adina iletir (CORS icin).
- `/api/strava-callback`: Strava OAuth kodunu uygulamaya geri yonlendirir.

Vercel'de Strava panelindeki **Authorization Callback Domain** alanina sitenin
alan adini yaz (ornek: `tri.vercel.app`).
