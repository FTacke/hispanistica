# Privacy and visit statistics

Technical notes behind the privacy statement (`src/pages/datenschutz.astro`). This is **not a legal assessment**.
Sources read on 2026-12-22: GoatCounter [privacy](https://www.goatcounter.com/privacy),
[GDPR note](https://www.goatcounter.com/help/gdpr), [sessions](https://www.goatcounter.com/help/sessions),
[tracking pixel](https://www.goatcounter.com/help/pixel); GitHub
[privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement) and
[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages);
[§ 25 TDDDG](https://www.gesetze-im-internet.de/ttdsg/__25.html), [§ 5 DDG](https://www.gesetze-im-internet.de/ddg/__5.html).

## Connections of a page view (checked in the browser)

| When | Recipient | What leaves the browser |
| --- | --- | --- |
| every page | GitHub Pages (host) | the request with IP address and browser headers |
| live site, after "Allow" | `hispanistica.goatcounter.com` | page path, host name of a referring website, a random cache buster; IP address and User-Agent come with the request |

Nothing else is loaded from another host: fonts, images and scripts are part of the site. Stored in the browser:
`hispanistica-theme` (light/dark) and `hispanistica-statistics` (the answer to the question). No cookies.

## Settings in the repository

`src/data/privacy.ts`

* `statistics.mode`: `consent` (current), `direct` (no question; needs a legal assessment first) or `off`. The privacy
  statement follows the mode.
* `privacyReviewed`: `false` until the statement is released. While false, development shows a draft notice and the
  deployment stops (`scripts/check-release-approval.mjs`).

`src/components/Statistics.astro` requests the count address itself; GoatCounter's script is not loaded. Query
parameters, fragments, page title and screen size are never sent. Nothing is sent on other host names, so not in
development or preview. To exclude your own visits in a browser: `localStorage.setItem('skipgc', 't')`.

## Settings in the GoatCounter account (to be checked by the owner; their current state is unknown here)

Under Settings → Data collection:

| Setting | Intended |
| --- | --- |
| Sessions (visitor counts) | on |
| Individual pageviews | off (GoatCounter's default) |
| Referrers, country | on |
| Regions within a country | off |
| Browser / system (User-Agent), screen size, language | off |

The User-Agent reaches the server with every request; switching the collection off stops the statistics from it, not
the transmission. Also review the data retention setting.

## Established, assumed, open

**Established (sources above):** GoatCounter is operated by Martin Tournoij in Ireland, data are stored at Hetzner in
Germany and Finland; IP address and User-Agent are used in memory for up to eight hours to recognize repeat visits and
are not stored; GitHub logs the IP address of visitors of Pages sites; GitHub states participation in the EU-US Data
Privacy Framework and standard contractual clauses.

**Assumed:** legitimate interest for hosting; consent (Art. 6(1)(a) GDPR, § 25(1) TDDDG) for the statistics as the
cautious choice. GoatCounter itself holds that a consent notice is probably not needed; that is the provider's view.
No cookies alone does not settle § 25 TDDDG.

**Open before release:**

* Who is the controller: Felix Tacke personally or Philipps-Universität Marburg? This decides the wording, the data
  protection officer to be named and the competent supervisory authority.
* Whether a data processing agreement with GoatCounter is needed and can be concluded; no public one was found.
* Whether counting without consent is defensible (then `mode: 'direct'`).
* Retention periods for GitHub's logs (not stated by GitHub) and for the statistics (account setting).
* Impressum (§ 5 DDG): the legal form of the university is not stated; name of the supervisory ministry and postal
  details differ from other university pages; whether a statement under § 18 (2) MStV is needed for research notes.
* An English summary of the privacy statement, if wanted.
