# BeSafe

A small progressive web app for women's safety on daily journeys: quick SOS, timed location sharing with trusted contacts, and reports of unsafe spots.

Built for PS 01 (SafeRoute theme) with plain HTML, CSS and JavaScript. No framework, no build step.

> This app does not guarantee route safety. In an emergency, call 112.

## Problem

Women travelling alone, especially at night, need a fast way to ask for help, a simple way to let trusted people follow their journey for a set time, and some warning about places others have found unsafe. Most existing options are heavy, need an account, or bury the SOS action behind several taps.

## Features

- **SOS.** Hold the red button for 3 seconds. BeSafe gets your location, emails all contacts that have an email address (through EmailJS), and opens your SMS app with a message and a Google Maps link to every contact. A status panel shows what was sent and lets you reopen the SMS or call 112.
- **Emergency contacts.** Add, edit and delete up to 5 contacts. Name and phone are required and validated. Email is optional and validated if entered. Duplicate numbers and emails are rejected.
- **Timed location share.** Share for 15 minutes, 1 hour or 2 hours. Contacts get an email when sharing starts, at a fixed interval (default every 10 minutes) and when it stops. The session survives a reload and stops by itself when the time ends. A "Send SMS update" button sends the current location by text.
- **Community reports.** Report poor lighting, harassment, a broken footpath or other issues with a location (your GPS position or a point picked on the map) and a note of up to 200 characters. Reports show as coloured pins and in a list. They are deleted after 7 days.
- **Helplines.** 112 (emergency) and 181 (Women Helpline) with direct Call links.
- **Disclaimer on every screen.**
- **Demo data.** 10 demo reports, each labelled DEMO, placed around the map centre. They can be hidden with a checkbox.
- **Works as a PWA.** Installable, with an offline app shell. SOS by SMS and the helpline links still work offline.
- **Accessible.** Labels on all inputs, visible focus outlines, aria-labels on icon buttons, keyboard support for the SOS button (hold Space or Enter), WCAG AA colour contrast, reduced-motion support.

## Limitations

Please read these before relying on the app.

- **No route is guaranteed safe.** Reports are user opinions and may be wrong, out of date or missing.
- **Reports stay on this device.** There is no server. Reports, contacts and settings live in the browser's localStorage. Other users do not see your reports, and clearing browser data deletes everything.
- **SMS needs you to press send.** Browsers cannot send SMS silently. The app opens your SMS app with the message filled in. Group SMS to several numbers works on most Android phones; some iOS versions only fill in the first number.
- **Email needs setup and internet.** Email alerts only work after you add EmailJS keys and only when online. EmailJS has a monthly send limit on its free plan.
- **Background limits.** Phones pause web apps in the background. Timed-share email updates are sent only while the app is open. When you come back to the app, it catches up and sends an update. Sharing still ends at the right time.
- **Location accuracy** depends on the device, GPS signal and permissions. Indoors it can be off by hundreds of metres. If a fresh position cannot be found, the last known position is used and marked as such.
- **Map tiles need internet.** OpenStreetMap tiles are not cached for offline use.
- **Not a replacement for 112** or any official emergency service.

## Project structure

```
BeSafe/
  index.html
  manifest.json
  service-worker.js
  README.md
  LICENSE
  .gitignore
  css/
    style.css
  icons/
    icon-192.png
    icon-512.png
    icon-maskable-512.png
    apple-touch-icon.png
  js/
    config.example.js   template, committed
    config.js           your keys, git-ignored
    storage.js          localStorage wrapper and shared helpers
    seed.js             10 demo reports
    mail.js             EmailJS sending
    loc.js              geolocation helpers
    contacts.js         emergency contacts
    map.js              Leaflet map
    reports.js          community reports
    share.js            timed location share
    sos.js              SOS button
    app.js              navigation and startup
```

Scripts load as plain `<script>` tags in this order: Leaflet, EmailJS, `config.example.js`, `config.js`, `storage.js`, `seed.js`, `mail.js`, `loc.js`, `contacts.js`, `map.js`, `reports.js`, `share.js`, `sos.js`, `app.js`. Each file adds one object to `window.BeSafe`.

## Setup

1. Unzip and open the `BeSafe` folder in your editor (Antigravity, VS Code or similar).
2. Serve it over HTTP. Geolocation and the service worker do not work from `file://`. Pick one:
   - Python: `python3 -m http.server 8080` inside the folder, then open `http://localhost:8080`
   - Node: `npx serve .`
   - Any "Live Server" style extension in your editor
3. To test on a phone, the site must be on HTTPS (or `localhost`). GitHub Pages gives you HTTPS for free (see below).
4. Allow location access when the browser asks.
5. Open the Contacts tab, enter your name, and add at least one contact.
6. Set up EmailJS (next section) if you want email alerts. Without it, SOS and sharing still work by SMS.

### Change the map centre

Edit `MAP_CENTER` in `js/config.js` (and `js/config.example.js` if you deploy without `config.js`). The demo reports move with it. Once the app knows your location, the map opens there instead.

## EmailJS setup

1. Create a free account at https://www.emailjs.com
2. **Email Services > Add New Service.** Connect the email account that will send alerts (for example Gmail). Copy the **Service ID**.
3. **Email Templates > Create New Template.** Set:
   - **To Email:** `{{to_email}}`
   - **From Name:** `{{from_name}}` (or `BeSafe`)
   - **Subject:** `{{subject}}`
   - **Content:**
     ```
     Hi {{to_name}},

     {{message}}

     Map: {{map_link}}
     Sent: {{sent_at}}

     Sent from the BeSafe app. If you think this person is in danger, call them or call 112.
     ```
   Save and copy the **Template ID**.
4. **Account > General.** Copy your **Public Key**.
5. Open `js/config.js` and replace the three placeholders:
   ```js
   EMAILJS_PUBLIC_KEY: 'your public key',
   EMAILJS_SERVICE_ID: 'your service id',
   EMAILJS_TEMPLATE_ID: 'your template id',
   ```
6. Reload the app, add a contact with your own email, and test with a timed share (it sends a "started sharing" email).
7. Recommended: in the EmailJS dashboard, open the security settings and restrict requests to your site's domain if your plan allows it. This stops others from using your public key on other sites.

Template variables sent by the app: `to_name`, `to_email`, `from_name`, `subject`, `message`, `map_link`, `sent_at`.

## Deploy to GitHub Pages

1. Create a new public repository on GitHub, for example `besafe`.
2. In the `BeSafe` folder:
   ```bash
   git init
   git add .
   git commit -m "BeSafe first version"
   git branch -M main
   git remote add origin https://github.com/<your-username>/besafe.git
   git push -u origin main
   ```
3. On GitHub, open **Settings > Pages**. Under **Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`. Save.
4. After a minute the site is live at `https://<your-username>.github.io/besafe/`.

### Email on GitHub Pages

`js/config.js` is in `.gitignore`, so step 2 does not upload it. The live site then runs with the placeholder values from `config.example.js`: SOS and sharing work by SMS, and email is off.

To turn email on for the live site, choose one:

- **Commit the config on purpose.** The EmailJS public key is designed to be used in the browser, so anyone who opens your site can see it anyway. Restrict your EmailJS account to your Pages domain first (step 7 above), then:
  ```bash
  git add -f js/config.js
  git commit -m "Add EmailJS config"
  git push
  ```
- **Or** put the real values into `js/config.example.js` instead and commit that. Same visibility trade-off.

### After updating files

The service worker caches the app shell. When you change files, increase `CACHE_VERSION` in `service-worker.js` (for example `besafe-v2`) so phones pick up the new version on the next visit.

## Testing checklist

- SOS with no contacts shows a clear message and a Call 112 link.
- SOS with contacts opens the SMS app with a Google Maps link.
- Adding a 6th contact is blocked. Invalid phone and email show field errors.
- Start a 15-minute share, reload the page: sharing continues with the same end time.
- Change the system clock forward or wait: sharing stops on its own.
- Save a report, reload: it is still there. Reports older than 7 days are removed on load.
- Turn on airplane mode and reload: the app still opens; the map shows a message if tiles are not available.
- Navigate with the keyboard only: every control is reachable and has a visible focus outline.

## Privacy

Everything is stored in your browser. The only data that leaves your device is what you send: emails through EmailJS to your contacts, SMS through your phone, and map tile requests to OpenStreetMap.

## Credits

- Map: [Leaflet](https://leafletjs.com) and [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors
- Email: [EmailJS](https://www.emailjs.com)
- Font: [Inter](https://rsms.me/inter/)

## License

MIT. See [LICENSE](LICENSE).
