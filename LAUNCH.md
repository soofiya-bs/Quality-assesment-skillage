# Launch guide: 300 students

## 1. Choose where it runs

| | Online (recommended) | Academy Wi-Fi |
|---|---|---|
| Students can answer | Anywhere, on mobile data too | Only on the academy's Wi-Fi |
| Cost | About $7.25 a month on Render (0.5 CPU server plus 1 GB disk; prices checked 24 Nov 2026) | None |
| Needs | A Render account with a card, a GitHub account | One computer that stays on, with the app running |
| Connection | Encrypted (https) | Not encrypted (http) |

### Online, on Render

1. Put this folder in a **private** GitHub repository. `.gitignore` keeps the database and passwords out.
2. On [render.com](https://render.com): **New → Blueprint**, choose the repository. `render.yaml` sets up a server in Singapore with a disk for the database.
   Check on Render's pricing page that the workspace plan you choose covers an organisation, not only personal projects.
3. When it is live, open **Environment** in Render and copy `SETUP_KEY`.
4. Open `https://<your-site>/admin` at once and create the first admin account with that key.
5. Run exactly one copy of the service. Do not turn on scaling: the database is a file on its disk.

### Academy Wi-Fi

1. On the computer, run `npm start`, open http://localhost:3000/admin and create the admin account. Stop it with Ctrl+C.
2. Run `npm run start:wifi` and allow Node.js in the Windows Firewall question (Private networks).
3. Try the printed address on a phone. If it does not open, the Wi-Fi probably blocks devices from reaching each other ("client isolation"); ask whoever runs it.
4. In the router, reserve this computer's address so the link does not change. Turn off sleep in Windows.

## 2. Before students get the link

- [ ] **Team:** one account per staff member who needs it. Faculty who are being rated should not have one.
- [ ] **Batches:** add every batch, so students choose from a list and nobody can invent one.
- [ ] **Faculty** and **Questions:** check names and wording. Close the levels not in use this round.
- [ ] **Form settings:** tell students in the introduction whether feedback is anonymous, who reads it, and what it is used for.
      Note that the Initial Level asks for a signature, so it is not anonymous.
- [ ] **Pilot:** ask one class to submit on their own phones. Check the rows in Excel, then delete the pilot responses.

## 3. During the round

- Share each batch's own link (**Batches → Copy link**). A link with `?batch=` cannot be sent in for another batch by mistake.
- Close each batch when its class is done. That is the main protection against extra submissions: the form has no student login,
  so anyone with an open batch's link can submit, more than once. The same device gets a warning, not a block.
- **Responses** updates every 20 seconds; **Batches** shows how many of each batch have answered.

## 4. Backups

- The app copies its database once a day into `backups` next to it and keeps 30.
- Those copies are on the same disk. After each feedback day, use **Responses → Download backup** and **Download Excel**, and store both elsewhere.
  Treat them as confidential.
- **To restore:** stop the app, replace `skillage.db` with a backup renamed to `skillage.db`, delete `skillage.db-wal` and `skillage.db-shm`, start the app.

## 5. What it was tested with

Full submissions on one Windows computer, with each student opening the form and sending a complete level (33 to 143 answers):

| Test | Result |
|---|---|
| 300 students in the same instant, four times in a row | 1,200 of 1,200 saved, slowest 7.1 seconds |
| 300 students over 30 seconds, four times in a row | 1,200 of 1,200 saved, 95% within 28 milliseconds |

A small hosted server is slower than that computer. To test a server before launch, use an empty test database, never the real one:
`node tests/load.mjs https://<test-site> 300 12 60`

Limits: 1,500 submissions from one internet connection and 3,000 in total, per five minutes.
