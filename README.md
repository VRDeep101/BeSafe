<div align="center">

# BeSafe
### Your safety. Your trusted circle. Your location. One connected experience.

**A personal safety web platform for faster SOS access, time-bound location sharing, and community-powered safety awareness.**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Open%20BeSafe-16B8A6?style=for-the-badge)](https://vrdeep101.github.io/BeSafe/)
[![GitHub](https://img.shields.io/badge/Source-GitHub-111827?style=for-the-badge&logo=github)](https://github.com/VRDeep101/BeSafe)
[![License: MIT](https://img.shields.io/badge/License-MIT-2563EB?style=for-the-badge)](LICENSE)

**Built for Pune Hacks by Nerds Room**

</div>

---

## Table of Contents

- [The idea](#-the-idea)
- [The problem](#-the-problem)
- [Our solution](#-our-solution)
- [What makes BeSafe different](#-what-makes-besafe-different)
- [Features](#-features)
- [How it works](#-how-it-works)
- [System design](#-system-design)
- [Technology and project structure](#-technology-and-project-structure)
- [Run BeSafe locally](#-run-besafe-locally)
- [Configuration](#-configuration)
- [Privacy, safety and limitations](#-privacy-safety-and-limitations)
- [Current implementation vs. roadmap](#-current-implementation-vs-roadmap)
- [Use cases and impact](#-use-cases-and-impact)
- [Testing](#-testing)
- [Contributing](#-contributing)
- [Team](#-team)
- [License](#-license)

---

## 💡 The idea

An emergency is not the right moment to search through contacts, type a long message, explain where you are, or figure out which safety tool to open.

**BeSafe is designed to reduce that friction.** It brings a quick SOS entry point, a trusted-contact circle, time-limited location sharing, community safety reports, and direct emergency helpline access into one accessible web experience.

The goal is simple: help people communicate a need for assistance, share useful location context, and make local safety information easier to access.

> **BeSafe is not just about sending an SOS. It is about making the first steps after an SOS clearer and easier to coordinate.**

## 🚨 The problem

Personal safety incidents can happen while commuting, walking alone, travelling through unfamiliar areas, or moving around a city late at night. In those moments, several practical problems can appear together:

| Challenge | Why it matters |
|---|---|
| Too many steps to ask for help | Stress can make it harder to navigate multiple screens or manually contact people. |
| Location is difficult to explain | A message without usable location context can delay a responder's understanding. |
| Location sharing is often temporary by nature | People may want to share their trip or journey for a defined period—not indefinitely. |
| Local safety information is fragmented | Poor lighting, harassment reports, and damaged footpaths can affect how people assess an area. |
| Emergency resources are not always at hand | Important helpline numbers should be easy to find when time matters. |

### The opportunity

A useful safety tool should make essential actions discoverable, keep the flow understandable, and give users control over when their location is shared.

## 🛡️ Our solution

BeSafe combines five connected parts:

1. **Quick SOS access** — a deliberate 3-second hold interaction helps reduce accidental activation while keeping the emergency action prominent.
2. **Trusted contacts** — users can maintain a small circle of up to five people who can receive SOS and location context.
3. **Timed live location sharing** — users choose a sharing duration of 15 minutes, 1 hour, or 2 hours, and can stop sharing earlier.
4. **Community safety reports** — users can view and submit reports about lighting, harassment, broken footpaths, and other local concerns.
5. **Emergency helplines** — direct call access to India's 112 emergency number and 181 Women Helpline.

**Live application:** https://vrdeep101.github.io/BeSafe/

## ✨ What makes BeSafe different?

Many safety tools focus on one action: pressing an SOS button or sharing a location link. BeSafe brings several practical safety workflows together in one interface.

### 1. A deliberate SOS interaction

The SOS control uses a **3-second hold** rather than a casual tap. This adds a small intentional action to help avoid accidental triggers while keeping the emergency action easy to locate.

### 2. A trusted circle, not a public broadcast

The product is organised around trusted contacts. Users can save up to five people and use the platform's SOS and location-sharing workflows to provide relevant context to people they know.

### 3. Time-bound location sharing

Location sharing is designed around a defined time window:

- 15 minutes
- 1 hour
- 2 hours

Sharing can also be stopped manually. This gives users a clear start and end to a location-sharing session.

### 4. Safety awareness beyond the individual SOS

Community reports extend the concept from an individual emergency action to shared local awareness. Reports can cover lighting, harassment, broken footpaths, and other unsafe conditions. Reports are time-bounded and expire after seven days.

### 5. Emergency access remains visible

The interface keeps direct access to 112 and 181 available. BeSafe is intended to complement—not replace—official emergency services.

### Our core differentiation

**Quick SOS + trusted contacts + time-limited location sharing + community safety reports + direct helpline access** in one focused experience.

This combination is the product's current value proposition. It is not a claim that every other safety application lacks these individual capabilities.

## 🚀 Features

| Feature | What it does | Current status |
|---|---|---|
| 3-second SOS | Hold the SOS control for three seconds to initiate the SOS flow. | Implemented in the product UI |
| Trusted contacts | Save and manage up to five trusted contacts. | Implemented |
| Location permission | Requests browser location access for location-related workflows. | Implemented |
| Timed location sharing | Start a live location link for 15 minutes, 1 hour, or 2 hours; stop manually. | Implemented |
| Safety map | Provides a map area for location context and safety information. | Implemented |
| Community reports | Submit and view reports for lighting, harassment, broken footpaths, and other issues. | Implemented |
| Report expiry | User reports are intended to remain visible for seven days. | Implemented product behaviour |
| Emergency helplines | Direct call links for 112 and 181. | Implemented |
| Guest access | Allows users to continue without creating an account. | Implemented |
| Settings and privacy controls | Exposes location permission, alert preferences, and data controls. | Implemented |
| Emergency email and acknowledgement | Server sends location-aware emails with one-time, expiring acknowledgement links. | Firebase Functions and SendGrid configuration required |
| SMS alerts | Opens the device's messaging application; the user must review and send the message. | User-assisted; not silent auto-SMS |
| Priority-based automated calling | Starts calls to the first two priority contacts after 60 seconds; failed calls advance to the next eligible contact. | Firebase Functions and Twilio configuration required |
| Emergency dashboard | Live SOS, location, email, acknowledgement, call, countdown and timeline states. | Firebase Functions configuration required for server states |
| Nearby emergency facilities | Lists nearby police, hospital, fire and ambulance facilities from OpenStreetMap. | Online lookup; listings are not independently verified |
| Route comparison | Shows OSRM driving alternatives and ranks nearby saved hazard reports before distance. | Online lookup; routes remain unverified and accessibility data is unavailable |

> **Implementation transparency:** Server-backed alerts, acknowledgement and automated calls only operate after Firebase Functions, SendGrid and Twilio are configured and deployed. If that backend is unavailable, the app clearly reports that automatic escalation is not active and retains the existing configured EmailJS/SMS fallback. OpenStreetMap facility data and OSRM routes are never represented as verified or guaranteed safe.

## 🔄 How it works

### User journey

```mermaid
flowchart TD
    A["Open BeSafe"] --> B["Allow location access when needed"]
    B --> C["Set up trusted contacts"]
    C --> D{"What does the user need?"}
    D --> E["Trigger SOS"]
    D --> F["Share live location"]
    D --> G["Report an unsafe spot"]
    E --> H["SOS flow prepares alert and location context"]
    H --> I["Trusted-contact assistance workflow"]
    F --> J["Choose 15 min / 1 hour / 2 hours"]
    J --> K["Share live location link"]
    K --> L["Sharing ends automatically or manually"]
    G --> M["Choose report type and location"]
    M --> N["Submit community report"]
    I --> O["Use official emergency services when required"]
    O --> P["Call 112"]
```

### SOS flow

1. The user opens BeSafe and holds the SOS control for three seconds.
2. The application initiates its SOS workflow using the available user/contact and location context.
3. The configured alert mechanism can prepare the relevant contact communication.
4. Trusted contacts can use the available location context to understand where assistance may be needed.
5. In an immediate emergency, the user should contact official emergency services at **112**.

### Timed location-sharing flow

1. The user opens **Share**.
2. The user selects 15 minutes, 1 hour, or 2 hours.
3. The user starts sharing and receives a live tracking link.
4. Sharing stops when the selected duration ends or when the user presses **Stop sharing**.

### Community reporting flow

1. Open **Reports**.
2. Select a report category: Lighting, Harassment, Broken Footpath, or Other.
3. Set the report location using the current location or map selection.
4. Optionally add a short note.
5. Submit the report so the community can become more aware of reported local concerns.

## 🧩 System design

The following diagram describes the implemented client and cloud-service boundaries. Optional server-backed emergency delivery and escalation require the configuration described below.

```mermaid
flowchart TB
    U["User / Browser"] --> UI["BeSafe Web Interface"]
    UI --> SOS["SOS Interaction"]
    UI --> CONTACTS["Trusted Contacts"]
    UI --> LOC["Location & Sharing"]
    UI --> REPORTS["Community Reports"]
    UI --> HELP["Emergency Helplines"]

    SOS --> ALERT["Alert Preparation"]
    CONTACTS --> DATA["Contact Data"]
    LOC --> GEO["Browser Geolocation"]
    GEO --> SESSION["Time-Bound Location Session"]
    REPORTS --> REPORTDATA["Report Data"]
    ALERT --> DELIVERY["Firebase Cloud Functions"]
    DELIVERY --> EMAIL["SendGrid alert and acknowledgement"]
    DELIVERY --> CALLS["Twilio priority calls and status callbacks"]
    EMAIL --> ACK["One-time acknowledgement endpoint"]
    ACK --> CLOUD["Private emergency document / live dashboard"]
    ROUTES["OpenStreetMap + OSRM"] --> UI

    DATA --> CLOUD["Firebase / Firestore"]
    SESSION --> CLOUD
    REPORTDATA --> CLOUD
```

### Main logical components

| Component | Responsibility |
|---|---|
| Web interface | Presents the SOS, contacts, sharing, reports, settings, and profile experiences. |
| SOS interaction | Handles the deliberate SOS hold interaction and starts the alert workflow. |
| Trusted-contact management | Maintains the user's selected safety circle. |
| Geolocation layer | Requests browser location permission and provides location context to supported features. |
| Location-sharing session | Supports a user-selected sharing duration and manual stop control. |
| Community reporting | Captures report category, location, and optional note. |
| Emergency Functions | Validates and rate-limits SOS requests, sends server-side email, schedules the 60-second task, tracks Twilio calls, verifies acknowledgements, and updates the owner's private emergency record. |
| Route assistance | Looks up OpenStreetMap facilities and OSRM driving alternatives; locally saved hazard reports influence ranking, but no safety or accessibility guarantee is made. |
| Firebase / Firestore | Stores contacts and private emergency state. Live tracking links use high-entropy IDs; collection listing and unauthenticated writes are denied. |

## 🧰 Technology and project structure

The repository is a lightweight web application with browser-based frontend assets and configuration for optional cloud functionality.

### Technologies and services

| Layer | Technology / service | Role |
|---|---|---|
| Frontend | HTML5 | Application structure |
| Styling | CSS3 | Responsive interface and visual presentation |
| Client-side logic | JavaScript | SOS, contacts, location, reports, and interface behaviour |
| Cloud data | Firebase / Cloud Firestore configuration | Optional cloud-backed data workflows |
| Emergency backend | Firebase Cloud Functions (Node.js 20) | Authenticated emergency records, acknowledgements, escalation and call callbacks |
| Email / telephony | SendGrid and Twilio | Server-side emergency emails, acceptance updates and priority calls |
| Location and routing | Browser Geolocation, OpenStreetMap Overpass, OSRM | Nearby facility lookup and driving route alternatives |
| Hosting | GitHub Pages | Public live demo |
| Tests | Node.js built-in test runner | Repository validation test script |

### Repository structure

```text
BeSafe/
├── .github/
│   └── workflows/          # GitHub workflow configuration
├── css/                    # Application styles
├── icons/                  # Application icons
├── js/                     # Client-side JavaScript modules
├── functions/              # Firebase Cloud Functions backend
├── tests/
│   ├── validate.test.js    # Input validation tests
│   └── route-safety.test.js # Route hazard ranking tests
├── index.html              # Application entry point
├── manifest.json           # Web app manifest
├── service-worker.js       # Service worker
├── firebase.json           # Firebase project configuration
├── firestore.indexes.json  # Firestore index configuration
├── firestore.rules         # Firestore security rules
├── package.json            # Project scripts and metadata
├── LICENSE                 # MIT License
└── README.md
```

## 💻 Run BeSafe locally

### Prerequisites

- Git
- Python 3 (for a simple local static server), or another local HTTP server
- A modern browser
- Optional for server-backed emergency response: Firebase, SendGrid and Twilio accounts/credentials

### 1. Clone the repository

```bash
git clone https://github.com/VRDeep101/BeSafe.git
cd BeSafe
```

### 2. Start a local web server

Using Python:

```bash
python -m http.server 8080
```

### 3. Open the application

Visit:

```text
http://localhost:8080
```

> Use a local HTTP server rather than opening `index.html` directly. Browser APIs such as geolocation and service workers have secure-context requirements; localhost is treated as a secure context by modern browsers.

## 🔐 Configuration

### Firebase Functions, SendGrid and Twilio (server-backed SOS)

The source includes a real Firebase Functions backend. It is not active on the hosted static site until deployed and configured. Guest SOS uses Firebase Anonymous Authentication; enable the Anonymous provider in Firebase Authentication. Existing guest contacts remain in local storage and are submitted only for that user's SOS.

1. Install the Firebase CLI and select the correct Firebase project.
2. Enable Firebase Authentication (Anonymous provider) and add the deployed web origin to Authorized domains.
3. Configure a verified SendGrid sender and a Twilio voice-enabled number.
4. Set server-only secrets (never put these in `js/config.js`):

   ```sh
   firebase functions:secrets:set SENDGRID_API_KEY
   firebase functions:secrets:set TWILIO_ACCOUNT_SID
   firebase functions:secrets:set TWILIO_AUTH_TOKEN
   ```

5. Set the non-secret sender/caller-ID parameters when prompted during deployment, or use an ignored `functions/.env.<project-id>` file:

   ```text
   EMAIL_FROM=verified-sender@example.com
   TWILIO_PHONE_NUMBER=+15551234567
   APP_ORIGIN=https://your-hosted-origin.example/
   ```

6. Deploy the backend and Firestore access controls:

   ```sh
   firebase deploy --only functions,firestore:rules,firestore:indexes
   ```

Cloud Functions deployment requires a billing-enabled Firebase project and Cloud Tasks access for the 60-second escalation queue. Configure Twilio geographic permissions and follow local calling/consent requirements. The client calls Functions in `us-central1`; change `FUNCTIONS_REGION` in `js/config.js` if you deploy elsewhere.

The static site still needs the public Firebase web-app configuration in `js/config.js`. Firebase web API keys are identifiers, not server secrets; restrict them to the intended web domains and Firebase APIs. The EmailJS public key is also intentionally client-side and is used only by the legacy fallback; it cannot provide secure acknowledgement or automated calls.

### Legacy EmailJS fallback (optional)

EmailJS can still send a basic alert when the server backend is not deployed. Those legacy messages do **not** contain secure acknowledgement links and do not trigger automated calling. Configure its public key/service/template in `js/config.js` and keep any private email-provider credentials out of the browser.

## 🔒 Privacy, safety and limitations

Safety applications handle sensitive information. BeSafe should be used with a clear understanding of what the current implementation does and does not guarantee.

- **Location permission:** Location-based features depend on browser/device permission and location availability.
- **External routing lookups:** During an SOS, the browser sends coordinates to the public OpenStreetMap Overpass and OSRM services to find facilities and routes. Review their usage policies; these public services are not a production availability guarantee.
- **User control:** Location sharing is started by the user, has a selected duration, and can be stopped manually.
- **Limited sharing:** Emergency documents are readable only by the Firebase owner UID. Live-share links are bearer links: anyone with the high-entropy link can read the current active location; stopped or expired sessions are denied.
- **Report retention:** Community reports are designed to expire after seven days.
- **Demo content:** Sample map pins are hypothetical demo data and should be identified as `DEMO`.
- **SMS behaviour:** The browser opens the device messaging app; the user must press send. The app does not silently send SMS.
- **Email and call behaviour:** Secure acknowledgement and automatic calls require deployed Firebase Functions plus SendGrid/Twilio credentials. The app does not claim delivery when those services are unavailable.
- **Network dependency:** Cloud-backed and delivery features may not work without connectivity.
- **Route safety:** Facility listings come from OpenStreetMap and are not independently verified. Hazard reports are local and unverified. OSRM alternatives are driving routes; route accessibility is not assessed, and no route is guaranteed safe.
- **Emergency services:** BeSafe is not a replacement for police, ambulance, or official emergency response systems.

**If you are in immediate danger in India, call 112. Women Helpline: 181.**

## 🗺️ Current implementation vs. roadmap

We distinguish shipped product behaviour from planned work so that users, reviewers, and contributors can evaluate the project honestly.

### Current product capabilities

- 3-second SOS interaction.
- Trusted-contact management (up to five contacts).
- Browser location permission and location-aware workflows.
- Time-limited live location sharing (15 minutes, 1 hour, 2 hours).
- Community reports with categories and location selection.
- Emergency call links for 112 and 181.
- Guest access and settings/privacy interface.
- Secure server-backed acknowledgement, email delivery status, 60-second escalation and Twilio call status (when deployed and configured).
- Nearby OpenStreetMap facilities and OSRM driving alternatives, explicitly labelled unverified.
- Local EmailJS/SMS fallback when the server backend is not available.

### Planned enhancements

| Priority | Enhancement | Intended value |
|---|---|---|
| Medium | Verified safety data | Integrate authoritative, maintained hazard and emergency-facility sources before any verified status can be shown. |
| Medium | Walking/accessibility routing | Add a provider with pedestrian routes and route-level accessibility attributes. |
| Medium | Responder location / ETA | Let a responding contact optionally share their progress. |
| Medium | Offline-aware emergency UX | Improve graceful behaviour during weak or unavailable connectivity. |
| Medium | Voice-activated SOS | Provide an additional accessible way to initiate an alert. |
| Long term | Wearable integration | Support supported devices and emergency triggers. |
| Long term | Multilingual interface | Improve accessibility across languages. |
| Long term | Official service integrations | Explore authorised integrations through partnerships and approved interfaces. |
| Long term | Reliability and scale | Evaluate queues, rate limits, monitoring, load balancing, backups, and high availability. |

### Why acknowledgement and escalation matter

An alert being sent does not necessarily mean that someone has seen it or can respond. The deployed backend records states such as:

```text
CREATED → SENT → DELIVERED → ACKNOWLEDGED → ASSISTANCE IN PROGRESS
                     └────→ NO RESPONSE → ESCALATION
```

These state transitions are active only after the Firebase backend and provider credentials have been deployed. Email provider delivery status does not guarantee that a contact read the message or can respond.

## 🌍 Use cases and potential impact

BeSafe is designed for situations where a person may want quick access to trusted people, location sharing, or local safety information.

- **Late-night commuters:** Share a journey location with trusted contacts for a selected duration.
- **Students:** Keep a small trusted circle available while travelling between campus, accommodation, and transit points.
- **Solo travellers:** Share a time-bound location link with people they trust.
- **Women and other vulnerable commuters:** Access SOS, trusted contacts, community reports, and helpline shortcuts in one place.
- **Residential communities:** Build awareness of reported local issues such as poor lighting or damaged footpaths.

### Intended impact

BeSafe aims to:

- Reduce the number of steps involved in starting a safety workflow.
- Make location context easier to share with trusted contacts.
- Encourage time-bounded rather than indefinite location sharing.
- Make community-reported safety concerns more visible.
- Keep official emergency helpline access easy to find.

These are intended benefits. Actual response-time improvements and safety outcomes require field testing and should not be assumed or presented as guaranteed.

## 🧪 Testing

The repository defines a validation test script using Node.js:

```bash
npm test
```

This runs:

```bash
node --test tests/validate.test.js
```

For manual verification, test the following with non-emergency sample data:

- SOS hold interaction and accidental-release behaviour.
- Location permission granted and denied.
- Contact creation, editing, and removal.
- Location-sharing start, duration, and manual stop.
- Report creation, category selection, and location selection.
- Guest access and account flows.
- Email configuration success and failure paths.
- SMS message composition on supported devices.
- Offline and poor-network behaviour.
- Mobile viewport layout and keyboard accessibility.

Do not test emergency notifications by contacting real people without their knowledge and consent.

## 🤝 Contributing

Contributions that improve accessibility, reliability, privacy, usability, and documentation are welcome.

1. Fork the repository.
2. Create a focused branch.
3. Make a small, reviewable change.
4. Run the available tests.
5. Test the affected flow in a browser.
6. Open a pull request describing the problem, implementation, and validation performed.

For safety-critical changes, explain failure cases and privacy implications—not only the happy path.

## 👥 Team

**Project:** BeSafe  
**Event:** Pune Hacks by Nerds Room  
**Project lead / repository owner:** Deep Lambhade

Add the complete team roster and individual responsibilities here before final event submission.

## 📄 License

This project is licensed under the **MIT License**. See [LICENSE](LICENSE) for details.

---

<div align="center">

### BeSafe — Make asking for help simpler. Make location context clearer. Build safer awareness together.

[**Try the Live Demo**](https://vrdeep101.github.io/BeSafe/) · [**Explore the Source Code**](https://github.com/VRDeep101/BeSafe)

*Built with a focus on practical safety, user control, and honest engineering.*

</div>
