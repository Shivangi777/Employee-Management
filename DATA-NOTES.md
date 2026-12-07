# How the sheet was imported

Source: **GTEAMS STAFFS BANK DETAILS.xlsx**, all 4 tabs: Master Sheet, Staffs, AI Interns and Interns Work Information.
Result: **31 people**, one record each, made up of **12 staff** and **19 AI interns**.

## How the tabs were combined
- **Staffs** and **AI Interns** tabs give the main details: account, PAN, citizenship, CIT, bank, start dates, salary, contacts and relation.
- **Interns Work Information**: client, reporting manager, manager email, working hours, working days and location were added to each intern.
- **Master Sheet**:
  - Its account numbers are stored as text, so they were used to restore leading zeros that Excel had dropped (e.g. `008011060010238`).
  - Its "A/C Holders Name" is kept as *Account holder name*.
  - It also adds two people who aren't in the other tabs: Prativa Shrestha (staff) and Tsewang Norbu Gurung (AI intern).
- **Suchit Sainju** appears as an AI intern (25K, from Mar 16, 2026) and as staff (45K, from Aug 3, 2026). He is saved as staff, and the internship is kept in his **Employment history**.
- **Baishali, Jenisha and Shivangi** are listed under "Interns" in the Master Sheet but are in the Staffs tab with the same dates and salary. They are saved as staff, with a note.
- **Names that differ between tabs:**
  - "Shikha Pandey" vs "Shika Pandey" was matched as one person.
  - "Aayush Yadav" vs "Ayush Yadav" was matched as one person.
  - The AI Interns spelling is used, and a note records the other spelling.
- **Other details:**
  - Job titles are the ones you gave me earlier.
  - Employee codes: GTS-001… for staff and GTI-001… for interns, ordered by start date.
  - Salaries are stored as numbers (50K → 50,000). BS dates are stored and shown as e.g. "Jestha 1, 2083".

## Things to check in the sheet
- **Bidhya Sagar Shrestha:** the AD start date (Jan 8, 2026) and BS start date (Mangsir 16, 2082, which is Dec 2, 2025) don't match.
- **Shika Pandey:**
  - Her Machhapuchchhre account `390010021700019` has 15 digits, while others at that bank have 16, so a leading zero may be missing.
  - Her BS start date was blank, so it was calculated from the AD date.
- **Nisha Tandukar:** her phone `98609861062` has 11 digits.
- **Apekshya Thapa:** her contact number and guardian's number are the same.
- **Sabika Maharjan:** has no phone, guardian or CIT number.
- **Prativa Shrestha:** only in the Master Sheet, so she has no start date, PAN, citizenship or contacts.
- **Tsewang Norbu Gurung:** not in the AI Interns tab, so he has no PAN, citizenship or contacts.

The admin dashboard's **Missing details** card lists these gaps, so they can be filled in from each person's page.
