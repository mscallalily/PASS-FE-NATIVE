> **Updated 23 Oct 2026:** Runtime demo parking/history/notification values and decorative fake QR images are removed. Visitor pass verification supports the device camera and manual code lookup through the Laravel API. Existing design and `.env` files were preserved. Tests and remaining runtime validation are noted in `../docs/QR_NOTIFICATION_INTEGRATION_2026-10-23.md`.

# PASS Mobile (React Native + Expo)

Native mobile app for **PASS – Parking Access and Space Management System** (Dr. Yanga's Colleges, Inc.).
It recreates the mobile experience from the original prototype (`frontend/src/pages/MobileApp.tsx`) with
React Native components. **No WebView and no web build** – every screen is native.

- Expo SDK 58 · React Native 0.88 · TypeScript
- Fonts: Inter (body) and Poppins (headings), as in the original
- Icons: `lucide-react-native` (same icon set the original used)
- Auth/registration talk to the existing **Laravel + Sanctum** backend (`/api/login`, `/api/me`, `/api/logout`, `/api/register`)
- Session token is kept in the device keychain/keystore (`expo-secure-store`); no secrets live in the app

## Run it

```bash
cd PASS-FE-NATIVE
npm ci
npx expo start
```

Scan the QR code with **Expo Go** (Android/iOS), or press `a` (Android emulator) / `i` (iOS simulator).
Configure `EXPO_PUBLIC_API_URL` before starting Metro or producing a release bundle. The local configuration used for this audit points to the shared HTTPS staging API.
For the shared staging system, use `EXPO_PUBLIC_API_URL=https://pass-be.edu-nexus.org`.
The client accepts either the origin or a value ending in `/api` and adds the API prefix once.

### Pointing the app at the API

| Where the app runs | `EXPO_PUBLIC_API_URL` |
| --- | --- |
| Android emulator, API on your PC | `http://10.0.2.2:8000` |
| iOS simulator, API on your Mac | `http://localhost:8000` |
| Physical phone (Expo Go) | `http://<your-PC-LAN-IP>:8000` – phone and PC must be on the same Wi‑Fi |

## Backend / database setup

The database is the existing MySQL database owned by the Laravel backend (`backend/` in the project zip / the
`feature/laravel-backend` branch). The mobile app never connects to MySQL directly.

```bash
cd ../backend
composer install
php artisan migrate             # only after checking your database backup and migration status
php artisan storage:link        # optional
php artisan serve --host=0.0.0.0 --port=8000   # 0.0.0.0 so a phone can reach it
```

Accounts:

- Registration from the app creates a **pending** account (plus uploaded school ID / license under private storage).
- Pending applicants can sign in to check their approval status, but protected modules remain locked until approval.
- Administrators can review account applications with the existing admin API (`PATCH /api/admin/users/{id}/approve`).
- The first administrator can be provisioned with the backend `pass:create-admin` command.

Sign in with the **email or the institutional ID number** + password. Roles map like the web app:
`security` and `parking_staff` retain their distinct mobile interfaces; `student`, `faculty`, `employee`, `guest`, `parking_admin`, and `admin` are also role-aware.

## Live API integrations

| Screen / feature | Status |
| --- | --- |
| Sign in, session restore, sign out | **Live API** (`/login`, `/me`, `/logout`) |
| Registration / email verification / password recovery | Laravel registration, email-code and recovery endpoints |
| Guest browsing and registration | Browsing is local and grants no access; registered guest requests, vehicles and issued passes come from Laravel |
| Driver's license submission and review | Laravel upload, OCR status and authorized staff review APIs |
| Visitor parking requests and QR passes | Laravel guest/staff request, approval, pass issuance and lookup APIs; real server-generated QR values |
| Camera scan and manual QR pass code | Same authenticated `/visitors/passes/lookup` endpoint; Laravel decides whether entry is allowed |
| Notifications | Laravel `/notifications`, unread count and read-state endpoints; foreground refresh |
| Parking availability, map, history and access events | Laravel parking, history, RFID and gate endpoints |
| Profile, vehicles, RFID, settings and reviews | Authenticated endpoints with role-specific access; requires an actual configured backend |

The code does not include fabricated visitor credentials. A PASS staff account and reachable backend are required to validate a scanned code; lookup never records entry or exit on its own. The device must grant camera permission.

## Project layout

```
frontend/
  App.tsx                      root: fonts, auth gate, role-based bottom navigation
  app.json                     Expo config (name, icons, permissions)
  assets/branding/pass-logo.jpg  official PASS logo (unmodified)
  src/
    api/client.ts              fetch wrapper (Bearer token, Laravel error messages)
    config.ts                  API URL + brand constants
    theme.ts                   colours/fonts taken from the original Tailwind classes
    context/                   AuthContext (Sanctum token), LicenseContext
    components/                ui primitives, Brand logos, Select, RegistrationForm
    screens/                   AuthScreens, MainScreens, MoreScreens
    services/visitorPass.ts      authenticated visitor verification and code validation
    components/VisitorPassVerifier.tsx   QR camera and manual verification interface
  __tests__/screens.test.tsx   Jest tests (render + behaviour of every screen)
```

## Tests

```bash
npm test
npx tsc --noEmit
```

## Notes

- Date/time controls store `YYYY-MM-DD` / `HH:MM`; displayed record timestamps use Philippine Time.
- Institutional ID, registration license, CR and optional OR images accept JPG/PNG up to 5 MB. License renewal also supports PDF, matching the backend.
- Android/iOS permissions for camera and photo library are declared in `app.json`.

See [the native audit and release checklist](docs/native-audit-2026-12-01.md) for foreground syncing, pending-account license correction, validation and device-test limits.
