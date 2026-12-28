# Faisla

**Know if a car insurance claim is worth it.** Faisla shows Indian vehicle owners, fleets and
workshops what an insurer is likely to pay on a repair, what they will pay, and whether claiming
or paying directly costs less once the No-Claim Bonus is counted.

- Live site: https://insur-trace.vercel.app
- How it is built (interactive): https://insur-trace.vercel.app/system

Faisla is independent: it is not an insurer, it never files or decides claims, and every
figure it shows is an estimate from standard motor-insurance rules.

## What it does

| Feature | Where |
|---|---|
| Claim check: insurer's share, your cost, bonus loss and a verdict, with the working shown | `/decision` |
| Goods vehicles, autos and buses: the parts a commercial policy leaves out (IMT 21), with or without the IMT 23 add-on | claim check, fleet triage |
| Repair or sell: compares repairing, selling as it is, and a total-loss settlement | inside the claim result |
| Drawings to mark the damaged parts: cars, bikes, scooters, autos, trucks and buses | claim check, damage step |
| Read a policy or estimate from a PDF or a photo (OCR), then check the values | `/decision/extract`, policy steps |
| Compare the policy, quote and settlement letter, with the exact line behind each mismatch | `/decision/compare` |
| Repair-quote X-ray for any vehicle: each line split into insurer and owner share | `/xray` |
| Renewal check: which add-ons on a quote pay off, whether the bonus is right, and what to settle from buying to selling (cars, bikes, commercial) | `/renewal` |
| Fleet triage: the claim-or-pay plan with the lowest total cost across vehicles | `/org/fleet` |
| Affected parcels: what a goods vehicle off the road would strand, shown with a sample truck from [Piggyback](https://github.com/Sathvik103/piggyback) | fleet triage |
| Workshop estimates customers can understand | `/org/workshop` |
| Sharing records with a workshop or insurer, time-limited and revocable | `/decision/consent` |
| Sealed records: fingerprints in an append-only hash chain, or Hyperledger Fabric | `/verification` |
| An assistant that takes a side, argues, runs what-ifs and drafts messages | every page |
| Plain-language guide | `/learn` |

## Repository

```
frontend/   Next.js 16 website and app (deployed on Vercel)
backend/    FastAPI API (deployed on Render), document reader, ledger client
  blockchain/   Fabric chaincode, gateway and local network scripts
database/   schema.sql and numbered migrations for Supabase
docs/       architecture.md, deployment.md, ledger.md
render.yaml Render blueprint for the API
```

Start with [docs/architecture.md](docs/architecture.md) for a map of the code.

## Run it locally

```bash
# API on http://localhost:8000 (in-memory demo data)
cd backend
python -m venv venv
venv/Scripts/pip install -r requirements-dev.txt     # macOS/Linux: venv/bin/pip
venv/Scripts/uvicorn main:app --reload

# Website on http://localhost:3000
cd frontend
npm install
echo NEXT_PUBLIC_API_URL=http://localhost:8000 > .env.local
npm run dev
```

The claim check at `/decision` works without an account. To see the rest, choose **Explore with sample data** on the sign-in page. Reading
photos needs [Tesseract](https://github.com/tesseract-ocr/tesseract) installed; PDFs work without it.
To run Hyperledger Fabric locally, see [docs/ledger.md](docs/ledger.md).

## Tests

```bash
cd backend && venv/Scripts/python -m pytest      # API: access rules, ledger states, uploads, OCR handling
cd frontend && npm run test:unit                 # engine parity (409 cases), triage, verdicts, body types, repair-or-sell, renewal, X-ray
cd frontend && npm run lint && npx tsc --noEmit
```

## Contact

Sathvik Kandukuri, [sathvikkandukuri202@gmail.com](mailto:sathvikkandukuri202@gmail.com)
