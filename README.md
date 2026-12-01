# Edunidhi SchoolKnot website

This public GitHub Pages front end contains no student records or credentials. Student data stays in the Google Sheet. The public website asks the private Apps Script bridge to validate the passcode on the server before it returns data or accepts an update.

The bridge validates the website origin, checks the passcode on the server, rate-limits failed attempts, and issues a short-lived session. Do not add student data, passcodes, credentials, or tokens to this repository.
