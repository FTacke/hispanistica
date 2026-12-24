# Privacy and visit statistics

Technical notes behind the privacy statement (`src/pages/datenschutz.astro`). This is **not legal advice**.

**Controller:** Felix Tacke, as independent operator of this personal academic website (owner's decision, 2026-12-22);
Philipps-Universität Marburg is named as affiliation only. The statement was released by the owner on that day. It has
not been reviewed by a lawyer or a data protection office.

## Current state: no visit statistics

`statistics.mode` in `src/data/privacy.ts` is `off`: no page view is counted and nothing is sent to GoatCounter or any
other analytics service. There is no consent banner (owner's decision).

| Connection of a page view | Recipient | What leaves the browser |
| --- | --- | --- |
| every page | GitHub Pages (host) | the request with IP address and browser headers |

Nothing else is loaded from another host: fonts, images and scripts are part of the site. Stored in the browser:
`hispanistica-theme`, only after the visitor switches the theme. No cookies.

## Why counting is off (assessment of 2026-12-22)

The question was whether GoatCounter can run without consent in a reduced configuration. It could not be established
with sufficient certainty:

* **§ 25(1) TDDDG** requires consent for storing or reading information on the device, personal or not. The exception
  (§ 25(2) no. 2) covers what is strictly necessary for the service the visitor asked for; counting serves the operator.
* The [DSK guidance for digital services](https://datenschutzkonferenz-online.de/media/oh/OH_Digitale_Dienste.pdf)
  (version 1.2, paras. 87–90) deliberately gives no general exemption for audience measurement: a statement is possible
  only for a precisely defined configuration and purpose, and even counting visitors is not per se part of the basic
  service. It names bare counting from log files without personal data, or a plain counting pixel of the service that was
  itself requested, as technically sufficient; GoatCounter is a third-party service.
* The [EDPB Guidelines 2/2023](https://edpb.europa.eu/system/files/2024-10/edpb_guidelines_202302_technical_scope_art_53_eprivacydirective_v2_en_0.pdf)
  (version 2.0, paras. 50–55) treat tracking pixels, including those built by a script, as storage and access under
  Art. 5(3) ePrivacy Directive, and possibly IP-based tracking too. The guidelines do not examine the exemptions.
* GoatCounter recognizes repeat visits from IP address and User-Agent for up to eight hours
  ([sessions](https://www.goatcounter.com/help/sessions)). Its own
  [GDPR note](https://www.goatcounter.com/help/gdpr) considers consent probably unnecessary; that addresses the GDPR and
  is the provider's view.
* **A purely server-side measurement is not available:** GitHub Pages gives the site owner no access logs. It would need
  another host or a proxy with logs, which is a separate decision.

The legitimate-interest basis of the GDPR (Art. 6(1)(f)) does not replace consent under § 25 TDDDG.

## Switching counting on later

Only after a reliable assessment (for example by the university's data protection office): set `statistics.mode` to
`direct`, and have the privacy statement released again, since it then describes GoatCounter (the text for that mode is
in the page). The request sends the page path without query or fragment and the referring host name only; GoatCounter's
script is not loaded; nothing is sent from development or preview. Own visits can be excluded with
`localStorage.setItem('skipgc', 't')`.

In the GoatCounter account (state unknown here; Settings → Data collection): sessions on for visitor counts, individual
pageviews off, referrers and country on, regions, browser/system, screen size and language off. Data are processed by
Martin Tournoij (Ireland) on Hetzner servers in Germany and Finland; no public data processing agreement was found.
The counts collected by the previous site remain in that account until deleted there.

## Open legal points

* The Impressum gives the official address of the institute as the operator's address. A review should confirm that this
  is appropriate for a site operated in a personal capacity, or name another address.
* Retention period of GitHub's logs (not stated by GitHub).
* Since 24 Dec 2026 the Impressum names the person responsible under § 18(2) MStV, as a precaution because of the
  research notes. Whether the site falls under that provision has not been legally reviewed.
* An English summary of the privacy statement, if wanted.

Sources also read: GitHub
[privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement) and
[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages);
[§ 25 TDDDG](https://www.gesetze-im-internet.de/ttdsg/__25.html); [§ 5 DDG](https://www.gesetze-im-internet.de/ddg/__5.html);
GoatCounter [privacy](https://www.goatcounter.com/privacy).
