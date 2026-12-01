# Editable registration and Admin review

Institutional ID and driver's license OCR provide suggestions. Applicants can correct the displayed identity and license fields before submission, including when OCR is uncertain or unavailable. Valid images and required field formats are still enforced. Email verification, duplicate identifiers, private uploads, byte-bound receipts, session ownership and stale-run protections still apply.

New regular accounts remain pending. Admin must compare the original license with the entered number, birth date and expiry, confirm identity, and approve the license. Admin then reviews the institutional ID and explicitly approves the account. License approval alone does not activate a new editable registration. Parking Staff can read permitted records but cannot approve these documents.

Vehicle details remain editable after CR autofill. CR is required; an OR image can be attached as optional supporting evidence. Both are retained privately. Clear, mismatched and unavailable OCR results all go to pending Admin review. Admin must inspect the CR and any attached OR before approving, or return the registration with a reason. Account and current verified-license requirements continue to apply. RFID assignment follows approval; physical issuance remains a separate action.

OCR evidence and applicant-submitted corrections are recorded separately. Neither typed values nor OCR alone establish document authenticity. Older saved records retain their history; no bulk approval or data deletion is performed. No database migration is required. Deploy the backend and both clients together; restart backend queue workers after deployment.
