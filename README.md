# MENA CYBER WIRE (منصة مينا سايبر واير) — COASTAL TECH EDITION

> **"Regional Cyber Intelligence. Real-time Awareness."**  
> *"Know the Threat. Understand the Impact."*

An original, human-designed cybersecurity editorial, intelligence, research, and community platform dedicated to the Middle East and North Africa (MENA), completely redesigned with the **Coastal Tech** visual identity (Pure Light Theme).

---

## 🌊 Coastal Tech Design System & Palette

Designed to look completely different from generic AI dashboards, dark neon hacker templates, and boring corporate admin tables. Coastal Tech is an editorial light theme inspired by coastal modernism, premium digital journalism, and high-trust regional intelligence.

| Token Name | Hex Code | Role in Interface |
| :--- | :--- | :--- |
| **Ice White** | `#F7FAFC` | Primary canvas & background |
| **Pure White** | `#FFFFFF` | Editorial card surfaces & reading cards |
| **Mist Blue** | `#E5F2F5` | Secondary surfaces, section backdrops, sub-panels |
| **Deep Teal** | `#087E8B` | Primary brand, active navigation, key CTAs, active filters |
| **Ocean Blue** | `#183B56` | Editorial headings, primary typography, authority accents |
| **Desert Amber** | `#F2B45B` | Accent highlights, featured badges, intelligence notes |
| **Alert Orange** | `#E45B48` | Breaking news, critical CVE indicators, urgent warnings |
| **Dark Slate** | `#1D2939` | Primary readable body text |
| **Muted Slate** | `#68788A` | Timestamps, metadata, secondary captions |
| **Soft Blue Grey**| `#DCE6EC` | Subtle card & layout borders |

---

## 🎨 Typography System
- **Headings & Investigation Titles**: Newsreader / Source Serif 4 (Editorial Serif)
- **Interface & Feed Controls**: Plus Jakarta Sans / Manrope
- **Body & Threat Summaries**: Inter
- **CVEs & Technical Telemetry**: JetBrains Mono

---

## 🚀 Key Product Features

### 1. Threat-to-Action Protocol
Every verified intelligence piece answers:
- **IMPACT**: Why it matters & potential blast radius
- **ACTION**: Defensive steps for IT teams and users
- **AFFECTED**: Target scope across regional verticals
- **Technical Remediation Checklist**: Actionable mitigation checklist

### 2. Signal vs. Noise Classification
- **SIGNAL**: Corroborated, verified intelligence with confirmed technical indicators.
- **WATCH**: Developing threats actively monitored by regional analysts.
- **UNVERIFIED**: Claims, leak claims, or unconfirmed rumors under verification.

### 3. Interactive MENA Cyber Impact Map
Interactive visualization and dossiers for **13 nations**:
🇦🇪 UAE &middot; 🇸🇦 Saudi Arabia &middot; 🇶🇦 Qatar &middot; 🇪🇬 Egypt &middot; 🇧🇭 Bahrain &middot; 🇰🇼 Kuwait &middot; 🇴🇲 Oman &middot; 🇯🇴 Jordan &middot; 🇱🇧 Lebanon &middot; 🇮🇶 Iraq &middot; 🇲🇦 Morocco &middot; 🇹🇳 Tunisia &middot; 🇩🇿 Algeria

### 4. Regional Cyber Pulse
Light-colored telemetry panel tracking DEFCON posture, targeted critical infrastructure sectors, and active threat actor campaigns (MuddyWater, OilRig, LockBit, DarkBit).

### 5. Social Editorial Feed (Reddit + Instagram Style)
- **Feed Tabs**: Latest Feed &middot; Most Discussed &middot; Trending &middot; My Following
- **Follow Countries**: Users can follow specific countries with real-time feed filtering.
- **Micro-Interactions**: Upvoting, local bookmarks, instant clipboard sharing, threaded comments, and card vs. compact layout toggles.

### 6. Critical CVE Watch & Government Advisories
Direct integration with the National Vulnerability Database (NVD API 2.0) and CISA alerts, color-coded by CVSS severity in Coastal Tech tones.

---

## 🧭 Live Routes

- `http://localhost:3000/` — Coastal Tech Homepage Feed
- `http://localhost:3000/breaking` — Live Urgent Incident Wire
- `http://localhost:3000/threats` — NVD CVE Explorer & CISA Advisories
- `http://localhost:3000/mena` — 13 National Cyber Profiles & Impact Map
- `http://localhost:3000/community` — Practitioner Discussion Forum
- `http://localhost:3000/daily-brief` — Printable Morning Intelligence Digest
- `http://localhost:3000/research` — Adversary Profiles & Whitepapers
- `http://localhost:3000/saved` — Personal Intelligence Vault
- `http://localhost:3000/search` — Multi-vector Search
- `http://localhost:3000/article/[id]` — Editorial Longform Reader

---

## 📰 Central CMS Articles

Articles published for this site in the Central CMS (CMS slug `mena-cyberwire`) appear alongside the live feeds: `/api/news` merges them in by date, each opens at `/article/cms-<slug>` with its own title, description, canonical URL and NewsArticle schema, and they are listed in `sitemap.xml` (and in `news-sitemap.xml` for their first 48 hours).

The Central CMS is our separate CMS for the five news websites. It is not this site's own CMS Admin panel (`/cms-admin`): Central CMS articles never appear in the CMS Admin panel and can't be edited there. Edit them in the Central CMS.

| Variable | Where | Meaning |
| :--- | :--- | :--- |
| `CENTRAL_CMS_URL` | Server only | The Central CMS address, e.g. `https://cms.example.com`. Unset turns Central CMS articles off and the site works as before. Never give it a `NEXT_PUBLIC_` name. |

**To turn it on in production,** add `CENTRAL_CMS_URL` to the site's environment variables in Coolify (as a runtime variable; it is not needed at build time), then redeploy. Locally, put it in `.env.local` (see `.env.example`).

The Central CMS is read from the server with a 3-second timeout and a 60-second cache, so new articles show within a minute, and the site keeps working when the CMS is slow or down. The client (`src/lib/central-cms/cms-client.ts`) is copied unchanged from the Central CMS repo; the mapping lives in `src/lib/central-cms/cms-news.ts` and is tested by `npm test`.
