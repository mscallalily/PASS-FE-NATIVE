# Unified registration and renewal release — December 3, 2026

## User process

Regular campus users submit one package: institutional ID and profile, institutional email verification, driver’s license, first vehicle and current OR/CR, then one final review and submission. OCR suggests editable fields; the uploaded originals remain the evidence. No passwords or photo bytes are stored in browser draft keys. The existing encrypted server draft and its one-hour expiry are retained. Web uses session storage for the draft capability; native uses SecureStore. Replacing the license invalidates its saved claims and its revision must match before confirmation or final submission.

The verified applicant can sign in immediately to track the application and submit corrections. This does not approve a license, vehicle, RFID passage or institutional affiliation. The application begins `under_review`, with an unverified license and pending vehicle authorization. Generic old pending/restored accounts retain their restrictions. Eligible pending signup accounts can add the missing vehicle package to the same account, reusing the saved ID and license photo.

## One review and targeted corrections

System/Parking Administrators use **User Management → Consolidated registration review** on web or **Administration → Users** on native. They inspect original evidence, record a reason, and approve the complete package, return named sections, or reject it. Security/Parking Staff cannot grant these approvals. This uses the existing administrator roles; no external identity provider or LTO connection is assumed.

Approval verifies the institutional-ID review state and license, approves the vehicle authorization, and automatically requests an inventory RFID. If there is no selected vehicle, the first approved vehicle is selected automatically. Physical issuance remains necessary; a lack of stock is shown as awaiting assignment. Documents being approved does not itself mean RFID entry is ready.

Returning a section preserves the explicitly accepted sections. Applicants change only the returned section; identity changes invalidate the dependent license confirmation. Renewals reuse the same account and vehicle. An accepted, unchanged CR can be retained while a new OR and registration coverage are submitted. Replacing CR evidence is required when registered details change. The review UI collapses previously accepted evidence by default.

Each decision and correction checks a locked application revision. A stale decision cannot approve a replaced document. Previous application/profile/license/vehicle evidence and decisions are retained as encrypted immutable revision snapshots. New write forms prevent duplicate taps; transaction/revision checks remain authoritative on the server. Private documents require ownership or an authorized reviewer and are served without caching.

## Validity and access

Driver’s license validity uses the submitted expiration date compared with the original document during review. Vehicle registration uses the current registration coverage supported by the OR/registration evidence. A CR issue date is not treated as a CR expiry date. Expired confirmed dates are rejected; uncertain or conflicting OCR dates become review findings instead of proof of authenticity. OCR does not establish that a document is genuine, that an applicant is currently enrolled, or that a government validity extension applies. Such exceptions require an authorized reviewer to check the supporting evidence and record the basis.

Entry checks the latest license submission, current vehicle authorization and registration validity every time. An older valid license cannot bypass a newer expired/unverified one. Expiry blocks new entry without disabling the account or trapping a vehicle already inside. The normal gate, capacity, RFID issuance and selected-vehicle rules remain in force. Hardware firmware and station processes are unchanged.

Historical records are not bulk-approved, deleted or silently assigned guessed expiry dates. Existing authorization dates remain effective. Subsequent vehicle submissions require current OR/CR and a declared registration period; approved historical vehicles have a renewal action that preserves the same vehicle identity and existing RFID rather than requiring staff to release it first.

The scheduled `registration:remind-renewals` command sends deduplicated in-app reminders 30, 7, 1 and 0 days before expiry, plus an expired reminder, for current verified licenses and latest approved vehicle authorizations with known validity dates, including historical records. It runs at 08:00 Philippine Time. The scheduler must run on the deployed backend. Expiry enforcement does not depend on the reminder job.

For an approved consolidated application, select all affected documents before starting a renewal package. License and OR/CR can be renewed together. The package stays with the owner until every selected section is uploaded; only then does it enter the administrator queue for one decision. Starting renewal pauses new entry until approval; an already parked vehicle can still exit. Unchanged institutional evidence is retained.

## Shared API contract

- `POST /api/registration/sessions/{id}/license-details`: persist confirmed fields against `license_revision`.
- `POST /api/registration/sessions/{id}/vehicle-autofill`: suggestions only, with the registration owner key.
- `POST /api/registration/sessions/{id}/vehicle`: retain the first vehicle and private OR/CR in the same draft.
- `POST /api/register`: `workflow_version=unified-v1`, matching `license_revision`, confirmed license claims and a saved vehicle package.
- `GET /api/registration/application`: the owner’s current application, correction tasks, validity and RFID/vehicle readiness.
- `GET /api/registration/application/prepare` and `POST /api/registration/application/complete`: eligible existing pending signups finish the same account.
- `POST /api/registration/application/correct`: one allowed section and its expected application revision.
- `POST /api/registration/application/start-renewal`: select license and/or vehicle renewal against the approved application revision.
- `GET /api/registration/applications`: paginated administrator queue.
- `POST /api/registration/applications/{id}/review`: one consolidated decision with its expected revision and inspected sections.
- `GET /api/registration/applications/{id}/documents/{kind}`: private original identity, license, OR or CR.
- `POST /api/vehicles/{id}/renew-registration`: historical approved vehicle renewal without changing vehicle identity or releasing its RFID.

Old clients are not silently granted parking access. They retain the legacy pending-account path; the new interface/build is required for the unified workflow. Applications are removed from independent license/authorization review queues so staff do not review the same package repeatedly. Web uses registration change markers plus visible-page refresh; native refreshes while foregrounded and on resume. This is coordinated polling, not instantaneous push.

## Deployment order

1. Deploy the reviewed backend and apply the two additive migrations before exposing the new workflow. On an existing database, these targeted commands apply only this feature's tables:

   ```sh
   php artisan migrate --force --path=database/migrations/2026_12_02_000001_create_unified_registration_applications.php
   php artisan migrate --force --path=database/migrations/2026_12_02_000002_create_registration_application_revisions.php
   php artisan queue:restart
   ```

   Preserve `APP_KEY` and the private disk. Never run `migrate:fresh`, reset databases or rotate encryption keys for this release. Ensure the PHP/request upload limits support both allowed OR/CR images in one request. The existing deployment pipeline's normal migration stage may handle these migrations instead.

2. Verify public `/api/registration/options` reports `workflow_version: unified-v1` and required ID, license, OR and CR. Confirm the Laravel scheduler is running (`schedule:run` from the host scheduler or the project's existing scheduler service).
3. Deploy the matching web commit and refresh the browser.
4. Native app version is **1.1.1**. Build with `npx eas-cli@latest build --platform android --profile preview --clear-cache`, reuse existing signing credentials, and install the new APK. No new APK or OTA deployment is produced merely by pushing source. Expo Go can load the updated source after the backend is deployed.

## Acceptance boundary

Automated checks cover original-document privacy, section-only correction, stale/duplicate decisions, account isolation, expired registration denial with permitted exit, latest-license enforcement, retained CR renewals, preserved RFID assignments and reminder deduplication. Software tests and JS bundle exports do not establish on-device camera/keyboard/upload behavior or verify documents with LTO/school systems.

Before acceptance, exercise one complete registration on the deployed web and APK, confirm the same application reference/status on both, return one section and correct it from the other client, approve once, issue the physical RFID, and check entry/exit. Also test renewal, offline retry and user switching. No production applicant data or physical gate operation was changed by the automated test run.
