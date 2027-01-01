# Examples of the third seal format

Each file holds the rows of a database, the plan of a seal, and the manifest and fingerprint that follow from them. `node verify.mjs`
builds every manifest again from its rows and compares the bytes. The files never change: other bytes are another format
(`docs/adr/0024-third-seal-format.md`).

- **04 to 15 and 17 to 20** are rows that the application wrote in a test database. All names and texts in them are invented.
- **01, 02, 03 and 16** were written by hand, to put rare things side by side. Their ids are short words, several rows share one
  request id, and some columns that no seal reads are empty. The database would refuse some of these rows.
- **16** holds the rows of 03, sealed after the last day of two acceptances.
