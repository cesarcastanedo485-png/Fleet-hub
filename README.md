# Fleet Hub

Shared office books for a rental fleet. Everyone signs in with one office password and sees the same renters, cars, weekly rent, tickets, tolls, and files.

The earlier phone-only copy kept a separate encrypted book on each device, so one person's save never reached anyone else. This version stores the books in one database.

## What it tracks

- Companies, and you can add or rename them
- Renters, including phone, lease dates, insurance, and notes
- Cars by year, make, model, plate, and VIN. Make and model can be typed, and saved lists suggest them next time
- Week 1 through week 4 rent for each month, plus what is still owed
- Expenses, with categories you can add
- Tickets and tolls, with the company payment and the renter repayment kept separate
- License, agreement, lease, and receipt files
- Spreadsheet import from a CSV or Excel file, or from a Google Sheets link that anyone with the link can view

Phone, plate, and VIN are optional. Dates are typed, for example `2026-03-01`.

## Run locally

```bash
npm install
npm run dev
```

Open the local address. The sign-in screen shows a password created for that local copy only. The published app uses `ADMIN_PASSWORD`.

## Published use

Set `ADMIN_PASSWORD` to the password the office will share. The published app keeps the books in its own database, so a save from one phone is visible to the next person who opens it.

Sample renters are included so the screens can be tried. Erase them from Today before entering the real fleet.
