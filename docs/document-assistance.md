# Document assistance

PASS uses its existing OCR engine and explicit comparison rules to explain document readings. This release adds no generative AI service, paid API, new environment variable or external transmission of document images. It does not verify LTO records, current school affiliation, document authenticity or ownership permission.

## Where it appears

- Registration: the final review shows institutional ID, license, CR and OR readings alongside the applicant's details.
- Vehicle and OR/CR form: CR suggestions fill only blank vehicle fields. Existing typed/corrected values are retained. After choosing the OR, **Read OR suggestions** is optional. **Use suggestion for …** explicitly replaces a selected field; OR validity is never silently accepted.
- My registration and renewals: the saved document assistance report accompanies the canonical application status.
- Administrator consolidated review: the same report highlights differences, unavailable/limited readings, missing fields and past dates. Original document inspection and the single Admin decision remain required; the report creates no additional approval step.

## Meaning of the findings

**Text extracted / Text agrees** means OCR extracted text or that its normalized text agrees with the submitted field. It does not mean verified, approved or authentic. **Compare with original** identifies a difference; OCR may be wrong. An unavailable reader is shown separately from a document mismatch. A low OCR confidence or a small photo generates an advisory to check focus, framing and glare; it is not a diagnosis that a photo is blurred.

License expiry and explicitly read OR coverage can generate past-date warnings. Invalid OCR calendar dates are not offered as suggestions. A CR issue date is never converted into CR expiry. A new submitted date does not erase an older date read from the evidence. Existing backend validation and entry/exit eligibility remain authoritative.

The final review compares currently edited claims; the saved tracker and reviewer compare persisted claims. Replacing an institutional ID clears obsolete OCR from the previous photo. Older records without recorded readings are labeled accordingly and are not re-read merely by viewing the page. Reports use stored readings, with no extra OCR jobs or schema migration for viewing them.

## Privacy and release

`document_assistance` is an additive, advisory-only response field on owner-protected registration drafts and owner/Admin application payloads. Reports whitelist field comparisons and messages; they do not expose raw OCR bodies, storage paths or document bytes. Existing private-document access rules still apply.

Deploy the backend and matching website, then build/install the updated APK using the existing preview profile. The application version remains 1.1.0 with the existing EAS build-number increment. This source change does not publish a website, APK or OTA update. The earlier unified-registration migrations must already be deployed; this addition requires no new migrations.

Acceptance: upload unclear photos and confirm manual completion remains possible; replace CR and confirm typed fields are preserved; request an OR reading and explicitly choose a suggestion; compare a past OCR date with a corrected future claim; replace an institutional ID and verify old OCR disappears; open the same application on web/mobile and Admin review. Test the actual deployed website and APK before acceptance.
