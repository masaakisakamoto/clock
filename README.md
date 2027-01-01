# CLOCK

**What if time itself could become a link?**

<p align="center">
  <a href="https://github.com/masaakisakamoto/clock/raw/refs/heads/main/media/clock.mp4">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="media/clock.png">
      <img src="media/clock.gif" width="360" alt="At midnight in Tokyo, the digits of a clock dissolve into particles that assemble into a scannable QR code.">
    </picture>
  </a>
  <br>
  <a href="https://github.com/masaakisakamoto/clock/raw/refs/heads/main/media/clock.mp4">Download the film · 40 seconds · MP4</a> · <a href="media/clock.png">View a still</a>
</p>

For New Year’s Day 2027, I wanted everyone watching the same clock to have something to open together. The film begins at midnight in Tokyo. Thirty-five seconds later, the digits and dots have become a QR code.

CLOCK lets you choose the moment and the destination. A musician could reveal a new track at the end of a show. A speaker could leave the clock on screen and let the audience scan it for the slides. The code in this film opens [clock.masaaki.ai](https://clock.masaaki.ai/).

## The clock is the interface

Tap the date or time to schedule the reveal. Tap the center to set an HTTPS destination. Edit the message and both footer links directly on the clock.

Press **Preview** to rehearse the last 35 seconds. Choose **Last 5 s** to jump straight to the transformation. You can also click the finished QR code if you’re using a single device.

## Run it locally

Use Node.js 24.2 or later and a current browser. No API key or cloud account is required.

```sh
npm ci --ignore-scripts
npm start
```

- Open [the editor](http://localhost:3000/create) or [replay the New Year sequence](http://localhost:3000/#2027). Both work without signing in.
- Select **Save** to register a passkey, then use [My clocks](http://localhost:3000/admin) to edit a saved clock, pause sharing or add a backup passkey.
- Open the viewing link on the **same computer**. When the code settles, a phone can scan the HTTPS destination directly.

This edition runs on loopback and stores its own data in `.clock/`. Use `localhost` consistently. Passkeys and clocks from another installation do not carry over.

## Three design decisions

**Make every frame a function of time.** The [renderer](clock/engine.js) derives the scene from a timestamp. If the tab goes to sleep, the clock resumes at the right point. Reduced motion skips the particles. The [scheduler](clock/core.js) rejects skipped or repeated local times at daylight saving transitions instead of guessing which instant you meant.

**Separate the animation from the release.** The animation starts 35 seconds before the chosen time. The [viewing API](api.mjs) withholds the QR destination until the server reaches that time. The message and both footer links are visible from the start. Keep the surprise out of those fields.

**Preserve the draft when sign-in gets in the way.** On my iPhone, the first passkey attempt stopped before the server received a response. Saving worked in Safari. That experience led to [a one-use draft transfer](clock/continuity.js). The browser encrypts the draft, and a second browser on the same installation can claim it within 15 minutes. The transfer never signs anyone in.

## Verify the implementation

```sh
npm test
npm run test:qr
```

The Node suite exercises rendering, scheduling, ownership, passkey flows with a simulated authenticator, and persistence across a server restart. The optional QR suite requires Python 3 and the ZBar shared library. It reads the generated symbols with an independent decoder, including cases with all three logo backings.

You can also test the media in this README. With FFmpeg and ZBar installed, run `python3 -B clock/tests/media_decode.py`. It checks a settled frame of each file at native width and at 480, 360 and 320 pixels. All 12 checks decoded `https://clock.masaaki.ai` in the January 1 build. Camera performance also depends on the screen, lighting and viewing distance.

See [security and data handling](SECURITY.md) before using real destinations.

## January 1, 2027

This is the first entry in my daily engineering practice. I want to make useful things, test them in the real world and share what I learn.

I designed the interaction, supplied the original film and marks, and tested saving in Safari on iPhone. I used OpenAI Codex to help reconstruct the motion, implement the application, write tests and prepare this release.

**Masaaki Sakamoto** · [masaaki.ai](https://masaaki.ai/) · [masaakioffice.com](https://masaakioffice.com/)

[Rights and usage](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
