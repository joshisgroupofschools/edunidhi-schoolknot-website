# Edunidhi SchoolKnot website

This public GitHub Pages front end contains no student records, credentials, passcodes, or session tokens. Student data stays in the connected Google Sheet. The website asks the private Apps Script bridge to validate the passcode on the server before it returns data or accepts an update.

The bridge checks the passcode on the server, rate-limits failed attempts, and issues a 12-hour session backed by a hashed server-side record. Login uses a one-time random challenge and a message to the website; session tokens are not accepted from URL fragments. Do not add student data, passcodes, credentials, or tokens to this repository.
