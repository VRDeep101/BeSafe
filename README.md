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
| Email alerts | Email delivery can be enabled with valid EmailJS configuration and internet access. | Configuration-dependent |
| SMS alerts | Opens the device's messaging application; the user must review and send the message. | User-assisted; not silent auto-SMS |
| Automated priority calling | Automatically call the first two priority contacts after a timeout. | Future scope; not claimed as live |
| Automatic one-minute escalation | Detect no acknowledgement and escalate automatically after one minute. | Future scope; not claimed as live |
| AI safe-route scoring | Recommend safer routes using verified, current risk signals. | Future scope |

> **Implementation transparency:** A visible interface, a configured integration, and a production-verified service are not the same thing. Email delivery depends on valid EmailJS credentials. SMS is user-assisted through the device messaging app. Automated calling and timed escalation are roadmap items unless separately implemented and tested.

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

The following diagram describes the **logical product flow**. It is intentionally technology-neutral where the public implementation does not establish a specific internal service boundary.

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
    ALERT --> DELIVERY["Configured Alert Channels"]
    DELIVERY --> EMAIL["EmailJS (when configured)"]
    DELIVERY --> SMS["Device Messaging App (user sends)"]

    DATA --> CLOUD["Optional Firebase / Firestore Features"]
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
| Alert integrations | Supports configured email delivery and user-assisted SMS composition. |
| Firebase / Firestore configuration | Provides the project's configured cloud-data path where enabled. |

## 🧰 Technology and project structure

The repository is a lightweight web application with browser-based frontend assets and configuration for optional cloud functionality.

### Technologies and services

| Layer | Technology / service | Role |
|---|---|---|
| Frontend | HTML5 | Application structure |
| Styling | CSS3 | Responsive interface and visual presentation |
| Client-side logic | JavaScript | SOS, contacts, location, reports, and interface behaviour |
| Cloud data | Firebase / Cloud Firestore configuration | Optional cloud-backed data workflows |
| Email integration | EmailJS | Email alerts when valid credentials are configured |
| Location | Browser Geolocation API | User location access, subject to permission |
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
├── tests/
│   └── validate.test.js    # Validation tests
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
- Optional: Firebase and EmailJS accounts/credentials if you want to configure those integrations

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

### EmailJS (optional)

Email alerts require valid EmailJS credentials and an internet connection.

1. Create an EmailJS account.
2. Connect an email service.
3. Create an email template for the alert.
4. Obtain the Service ID, Template ID, and Public Key.
5. Copy `js/config.example.js` to `js/config.js` if the example file exists in your checkout.
6. Replace the relevant `YOUR_` placeholders with your own EmailJS values.
7. Test delivery with non-emergency sample data before relying on the integration.

**Never commit private credentials, passwords, or service secrets to a public repository.** Review the configuration file and repository history before pushing changes.

### Firebase (optional)

The repository includes Firebase configuration files:

- `firebase.json`
- `firestore.indexes.json`
- `firestore.rules`

Configure your own Firebase project and verify the rules against the exact data flows you intend to deploy. Do not assume that the presence of configuration files alone means every cloud workflow is enabled in a deployed environment.

## 🔒 Privacy, safety and limitations

Safety applications handle sensitive information. BeSafe should be used with a clear understanding of what the current implementation does and does not guarantee.

- **Location permission:** Location-based features depend on browser/device permission and location availability.
- **User control:** Location sharing is started by the user, has a selected duration, and can be stopped manually.
- **Limited sharing:** The product describes contact and location sharing as visible to the user and the people they add.
- **Report retention:** Community reports are designed to expire after seven days.
- **Demo content:** Sample map pins are hypothetical demo data and should be identified as `DEMO`.
- **SMS behaviour:** The browser opens the device messaging app; the user must press send. The app does not silently send SMS.
- **Email behaviour:** Email alerts require valid EmailJS configuration and an internet connection.
- **Network dependency:** Cloud-backed and delivery features may not work without connectivity.
- **Route safety:** A map or route display is not a guarantee that a route is safe.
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
- Optional EmailJS and Firebase configuration paths.

### Planned enhancements

| Priority | Enhancement | Intended value |
|---|---|---|
| High | Response acknowledgement | Let contacts indicate that an alert has been seen or accepted. |
| High | Escalation workflow | Define what happens when no trusted contact responds. |
| High | Priority-based automated calling | Attempt calls to selected priority contacts after a configured timeout, subject to provider support and consent. |
| High | Delivery status and retries | Make alert delivery state and failures more observable. |
| Medium | Safer-route recommendations | Explore route suggestions using reliable, current safety signals; never label a route guaranteed safe. |
| Medium | Responder location / ETA | Let a responding contact optionally share their progress. |
| Medium | Nearby emergency resources | Surface nearby hospitals, police stations, and verified services. |
| Medium | Offline-aware emergency UX | Improve graceful behaviour during weak or unavailable connectivity. |
| Medium | Voice-activated SOS | Provide an additional accessible way to initiate an alert. |
| Long term | Wearable integration | Support supported devices and emergency triggers. |
| Long term | Multilingual interface | Improve accessibility across languages. |
| Long term | Official service integrations | Explore authorised integrations through partnerships and approved interfaces. |
| Long term | Reliability and scale | Evaluate queues, rate limits, monitoring, load balancing, backups, and high availability. |

### Why acknowledgement and escalation matter

An alert being sent does not necessarily mean that someone has seen it or can respond. A future acknowledgement layer could represent states such as:

```text
CREATED → SENT → DELIVERED → ACKNOWLEDGED → ASSISTANCE IN PROGRESS
                     └────→ NO RESPONSE → ESCALATION
```

This is a **proposed workflow**, not a claim that all of these delivery states or automatic escalation transitions are currently implemented.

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
