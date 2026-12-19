# RBSE Hindi

A working starter MVP for an RBSE Hindi-medium notes website.

## Included
- Public library with classes 9, 10, 11 and 12, search and subject labels.
- Admin login and PDF upload.
- Price per PDF and a subject-package checkout for all PDFs uploaded under the same class + subject.
- Manual payment-proof submission: buyer enters name + UTR and uploads a screenshot; admin reviews and approves/rejects.
- PDFs are stored outside the public folder.

## Important payment limitation
This project does **not** automatically verify UPI payments. A screenshot/UTR is only a claim, not proof of settlement. The adult account holder must independently check the payment in their UPI/bank app before approving. Configure a guardian-controlled UPI ID in the hosting environment. Do not publish a personal UPI ID without permission.

## Run locally
1. Install Node.js 20 or newer.
2. Extract this ZIP.
3. In this folder run `npm install`.
4. Set environment variables from `.env.example` (at minimum `ADMIN_PASSWORD`, `SESSION_SECRET`, `UPI_ID`, `UPI_NAME`).
5. Run `npm start`, then open `http://localhost:3000`.

For Windows PowerShell, set variables for the current terminal:
`$env:ADMIN_PASSWORD="a-long-password"; $env:SESSION_SECRET="a-long-random-secret"; $env:UPI_ID="guardian@upi"; npm start`

## Deploy to Render
1. Extract the ZIP and upload the **contents** (not the ZIP file) to a GitHub repository.
2. In Render choose New > Blueprint and connect the repository. Render reads `render.yaml`.
3. Set `ADMIN_PASSWORD` to a long unique password and `UPI_ID` to an adult-controlled UPI ID. Never share passwords/OTPs in chat.
4. Use a persistent disk. The included blueprint requests one. Hosting providers may charge for persistent storage and uptime; check current pricing before creating a service.
5. Test admin login, upload a sample PDF, and test a small payment workflow before public launch.

## Admin
Open the site and tap Admin. The initial local fallback password is `change-me-now`; set a strong `ADMIN_PASSWORD` before deployment. Change it immediately if you used the fallback.

## Production checklist
This is a functional MVP, not a security-audited commercial platform. Before accepting real public payments, have an adult/qualified developer review it, add rate limiting and CSRF protection, configure automated backups, add rate limiting and CSRF protection, configure automated backups, privacy/terms/refund pages, and arrange secure customer support. Never rely on a screenshot alone to confirm payment.
