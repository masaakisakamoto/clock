# Security and privacy

## Scope

This repository contains a **local demonstration**. The included server binds to IPv4 loopback. Use a dedicated browser profile for testing. Avoid running untrusted local web servers alongside it. Cookies and passkey relying-party IDs are scoped by host, and different localhost ports do not provide separate identities.

Use test data and public HTTPS destinations. Keep credentials, private invitations and customer information out of every field. An HTTPS URL can still lead to unsafe content. Check the destination before scanning or following it.

## What is visible

| Surface | Data handling |
| --- | --- |
| Editor and Preview | The creator can see the complete draft and rehearse the reveal early. |
| Saved viewer | Anyone with access to the local server and the viewing link can see the schedule, message and footer links. The viewing API withholds the QR destination until the scheduled server time. |
| QR and redirect | Once revealed, the destination can be copied. Pausing or deleting the clock disables future server lookups. It cannot retract a URL someone already has. The display duration only controls the image. |
| Draft transfer | AES-GCM with a random key and IV encrypts the draft in the browser. The key stays in the URL fragment. Whoever has the entire link and access to this server can claim the draft once within 15 minutes. Keep it out of chat, screenshots, synced history and clipboard managers. Expired ciphertext is cleaned up lazily. |
| Local storage | The SQLite database holds clock settings in plaintext, public credentials and session records. A new unsigned draft can also remain in browser session storage. It is eligible for restoration for 15 minutes after the last draft checkpoint. |
| Legacy fragments | Old `#time=` and `#clock=` URLs encode settings directly. They provide no secrecy or server-enforced release time. |

## Identity and recovery

Passkey registration requires user verification. Challenges are tied to a browser flow and claimed once. The server validates the expected origin and relying party, checks ownership on writes and rejects stale revisions. Session cookies are host-only, Secure and HttpOnly. A session lasts up to 14 days.

Register a backup passkey before losing the original. No email reset is provided. Losing the local database also loses the connection between credentials and clocks. Do not commit or upload `.clock/`, browser storage, credentials, log files or draft links.

## Hosting

The local server is intended for one trusted development machine. Before exposing any service, review TLS, origin and relying-party configuration, proxy trust, rate limits, destination moderation, recovery, retention, deletion and abuse reporting. Never rely on animation or a hidden button to enforce release time. Protect the destination independently if access must be restricted.

## Reporting

Report suspected security issues privately to the maintainer through [Masaaki Office](https://masaakioffice.com/). Include the version and a minimal example using synthetic data. Please keep private links and credentials out of public issues.
