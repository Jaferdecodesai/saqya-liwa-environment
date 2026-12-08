# Saqya (سقيا)

**Early warning for water waste and rising salt on Liwa farms.**
Tatweer Hackathon Edition 2 · **Track 1: Environment** · Team: AqionLabs (solo entry, Mohammed Jafer)

**Live clickable prototype:** https://jaferdecodesai.github.io/saqya-liwa-environment/
**Repository:** https://github.com/Jaferdecodesai/saqya-liwa-environment (public, MIT)

> Status at Check-in 2 (10 Dec 2026): first piece of work, a clickable prototype. It is **not** a finished product, has **no real users yet**, and every reading you see on first load is **SAMPLE DATA**.

![Saqya overview on desktop](docs/screenshots/overview-desktop.png)

## 1. The problem

Al Dhafra's farms run on groundwater. Around Liwa the well water is already salty and the water table is falling, so a farmer has two ways to lose: use too much water, or let salt build up in the root zone until yield drops. Both are slow and hard to see from one irrigation day to the next.

What the public record says (all cited in the app's *Sources and method* page):

- EAD's Soil Salinity Management Plan lists Liwa North well water at ECw about 7,000 µS/cm (7 dS/m) and Liwa South at about 22,000 µS/cm, current average use of 52,000 and 57,000 m³/ha, and recommends all-year crops on drip use no more than 32,000 m³/ha, and a switch from flood to sprinkler or drip.
- FAO Irrigation and Drainage Paper 29 rates irrigation water above 3.0 dS/m as a severe restriction on use, and gives crop-by-crop ECw and ECe values for 100 / 90 / 75 / 50 / 0 % yield.
- Peer-reviewed work in Abu Dhabi reports typical current practice of about 275 L per palm per day and a research benchmark nearer 210 L per palm per day for 5 dS/m water (Al-Muaini et al. 2019).

**What is being protected:** the water and soil of Liwa's farms. **What threatens it:** over-irrigation and rising salinity. **What is missing:** a simple tool that turns a farmer's own numbers into "is something wrong, and what do I do about it", in Arabic and English.

## 2. Target users

- **Primary:** farm owners and farm managers in the Liwa irrigation districts (Liwa North, Liwa South), starting with date palm farms, who already own or can borrow a handheld EC meter and have a water meter or pump log.
- **Secondary:** extension officers and agronomy advisers who want a consistent first screen before a visit.

No user has been interviewed or has tested Saqya yet. The plan to change that is in section 6.

## 3. What exists now (honest list)

| Works today | Not built yet |
|---|---|
| Log readings by form (water m³, days, ECw, soil salinity) with validation, units (dS/m or µS/cm) and EC 1:1 to ECe conversion | Real farmer or adviser testing |
| CSV import (read in the browser, never uploaded) and CSV template | Sensors, IoT, remote sensing, photos |
| Rules engine: FAO water bands, crop yield bands for 6 crops, salt build-up check, leaching requirement, water per hectare vs the EAD Liwa limit, litres per palm per day, 3-in-a-row rising trend with days-to-limit estimate | Accounts, sync, a server, alerts by SMS or WhatsApp |
| Plain "what to do" guidance with the source chip on every warning | Field validation of the thresholds in Liwa conditions |
| Trend charts, accessible data tables, English and Arabic (RTL) | Native-speaker review of the Arabic copy |
| 16 automated tests on the rules, CSV parsing and translations | Offline install (PWA) |

All sample readings are synthetic and labelled `SAMPLE DATA` in the banner, the header pill, the farm name and the readings table. They describe a made-up farm.

**Thresholds.** Every number comes from a cited public source. Saqya adds none of its own. The one non-published rule is the *3 readings in a row, each higher than the last* trend flag, which uses no magnitude, and is labelled that way in the app.

**Not advice.** This is screening guidance. FAO says its guidelines come mostly from Western USA experience and should be applied with caution locally.

## 4. Architecture

```
index.html ── css/app.css  (stylesheet written for this hackathon)
   │
   ├─ js/rules.js   pure functions, no DOM, no network: evaluate(farm, readings) -> findings with source ids
   ├─ js/i18n.js    English + Arabic strings, same keys, tested for parity
   ├─ js/charts.js  dependency-free SVG charts and gauges
   ├─ js/app.js     views, form handling, CSV import, localStorage persistence
   └─ data/sample.js  SAMPLE DATA (synthetic)
tests/              node --test (rules, CSV, i18n)
```

- Static site, no build step, no framework, no backend. Hosted on GitHub Pages from `main`.
- State is stored in the browser (`localStorage`) on the farmer's device. No account, no cookies, no analytics, no network calls and no API keys.
- Fonts (Plus Jakarta Sans, IBM Plex Mono, Noto Sans Arabic) load from Google Fonts and are listed under third-party assets below. A production build would self-host them.
- Every finding carries source ids, so the guidance and its citation cannot drift apart.

Run it locally:

```bash
python3 -m http.server 8080   # then open http://localhost:8080
npm test                      # node --test, no dependencies
```

## 5. Sources

| Source | What Saqya takes from it |
|---|---|
| [FAO Irrigation and Drainage Paper 29 Rev. 1, Table 1](https://www.fao.org/4/T0234e/T0234E01.htm) | Irrigation water salinity bands |
| [FAO 29 Rev. 1, section 2.4 (leaching, Table 4 crop tolerance)](https://www.fao.org/4/T0234e/T0234E03.htm) | Crop ECw/ECe yield values, ECe = 1.5 × ECw, leaching requirement LR = ECw ÷ (5 ECe − ECw) |
| [EAD Soil Salinity Management Plan (2019), Liwa North and South](https://www.ead.gov.ae/-/media/Project/EAD/EAD/Documents/Resources/Soil-Salinity-Management-Plan.pdf) | 32,000 m³/ha drip limit, zone averages, winter leaching, local EC 1:1 factor 3.54 |
| [Al-Muaini et al. 2019, Agricultural Water Management](https://www.sciencedirect.com/science/article/abs/pii/S0378377418307017) | 275 and 210 L per palm per day benchmarks |

## 6. Plan

**Check-in 2 (10 Dec):** this prototype, README and live link.

**Milestone 3, 15 Dec: a working core tested with at least 2 real people (pass or fail).**
Working core = a person enters their own (or their farm's) real readings and gets a correct, understandable warning and next step without help.
Pass = 2 real people (farm owner, farm manager, adviser or agronomy student, named by role only) each complete a log-and-read task unaided and can say in their own words what to do next; no wrong-threshold bug found.
- 8 to 12 Dec: fix usability gaps, add a printable one-page warning card (Arabic and English), add a share-as-text button for WhatsApp (plain `wa.me` link, no API).
- 12 to 14 Dec: recruit two real testers, run a 20-minute observed task each, record pass or fail and what confused them in `docs/TEST-LOG.md`.
- 15 Dec: fix what the tests found and submit the pass/fail record.

**Final MVP, 19 Dec:**
- Offline install (PWA) so it works at the farm gate, native-speaker review of the Arabic copy, self-hosted fonts.
- Evidence section: an arithmetic scenario from the published EAD figures (what moving from the 52,000 m³/ha zone average to the 32,000 m³/ha drip limit would mean per hectare), clearly labelled a scenario, not a measured result.
- Final README, demo script and screenshots; no claim of pilots, partners or measured savings unless a tester gives them.

## 7. Rules compliance

- Built during the hackathon build phase (repository created 7 Dec 2026). Commit history is intact.
- Open source (MIT), as the Tatweer terms require.
- English submission copy; Arabic is an additional interface language.
- **All code in this repository was written during the Tatweer Hackathon, apart from the open-source dependencies listed** in section 9. There are no bundled third-party code libraries.
- No secrets, keys or personal data in the repository. Scanned with gitleaks before publishing.

## 8. Author

Mohammed Jafer, AqionLabs, Dubai. Solo entrant.

## 9. Third-party open-source dependencies and assets

**Code:** none. Saqya has no bundled libraries, frameworks or vendored files. Tests use only the Node.js built-in test runner.

**Third-party assets (web fonts, loaded from Google Fonts, not stored in this repository):**

| Font | Used for | Licence | Source |
|---|---|---|---|
| Plus Jakarta Sans | Interface text and headings | SIL Open Font License 1.1 | https://github.com/google/fonts/tree/main/ofl/Plus+Jakarta+Sans |
| IBM Plex Mono | Numbers and units | SIL Open Font License 1.1 | https://github.com/google/fonts/tree/main/ofl/IBM+Plex+Mono |
| Noto Sans Arabic | Arabic text | SIL Open Font License 1.1 | https://github.com/google/fonts/tree/main/ofl/Noto+Sans+Arabic |

**Pre-existing code remaining:** none. The stylesheet, markup, JavaScript, sample data and tests were written for this hackathon. The earlier stylesheet files that came from a pre-existing design system were deleted on 8 Dec 2026, and `css/app.css` was written from scratch to replace them.
