# BeSafe

Quick SOS, timed location sharing and community safety reports for women in Pune.

## Why

- Existing safety apps often bury the SOS button behind multiple taps or require heavy setup.
- Commuters need a quick way to share live location for a fixed trip duration with trusted people.
- Local reports of poor lighting, broken footpaths, or unsafe spots help others stay aware.

## Features

- **SOS**: Hold the red SOS button for 3 seconds to prepare an emergency alert with your location.
- **Emergency contacts**: Save trusted contacts on your device for quick SOS and location updates.
- **Timed location share**: Share your location for 15 minutes, 1 hour, or 2 hours.
- **Community reports**: View and report lighting, harassment, broken footpath, or other issues on the map.
- **Helplines**: One-tap call links for 112 (Emergency) and 181 (Women Helpline).

## Demo

Live demo: https://USERNAME.github.io/BeSafe/

Sample pins shown on the map are demo data and are labeled `DEMO`.

## Run locally

1. Clone this repository or download the ZIP and extract the `BeSafe` folder.
2. Serve the folder over HTTP (for example `python -m http.server 8080`) or deploy it to GitHub Pages, then open `index.html`.
3. Copy `js/config.example.js` to `js/config.js` and add your keys if you want email or Firebase features.

## Setup EmailJS

1. Create a free account at EmailJS and connect an email service to get a Service ID.
2. Create an email template and note its Template ID and your account Public Key.
3. Copy `js/config.example.js` to `js/config.js` if it does not already exist.
4. Replace the `YOUR_` EmailJS placeholders in `js/config.js` with your Public Key, Service ID, and Template ID.

## Important limits

- This app does not guarantee route safety.
- SMS opens in your device messaging app; browsers cannot send SMS automatically without you pressing send.
- Email alerts require valid EmailJS keys in `js/config.js` and an internet connection.
- Not a replacement for official services; in an emergency, call 112.

## Data

Demo reports are hypothetical, inspired by general public patterns, and labeled `DEMO`. Real data comes from user reports that expire after 7 days.

## License

MIT — Copyright (c) Deep Lambhade. See [LICENSE](LICENSE).
