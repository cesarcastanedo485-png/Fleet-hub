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

Open the local address. A local copy keeps its own password in `.pglite/local-password`. The published app uses `ADMIN_PASSWORD`. A sign-in lasts 12 hours. After 6 wrong tries, that visitor waits 15 minutes.

## Published use

Set `ADMIN_PASSWORD` to the password the office will share. The published app keeps the books in its own database, so a save from one phone is visible to the next person who opens it.

The published books start empty, with 247 Rents and Nexius already listed. Add renters by hand or import a spreadsheet. In Setup, change the office password to more than 10 characters, and use Lock every phone if a device should be signed out. A password of 10 characters or fewer can sign in once, then the app asks for a longer one before the books open. Wrong tries are limited for that visitor, so one person cannot lock the whole office out.
