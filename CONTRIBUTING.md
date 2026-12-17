# Contributing

Two things make this project work: every claim is sourced, and the subjective parts are argued in
public rather than decided in private.

## Adding or correcting a certification

**The easiest route is a form — no account setup, no tooling, no JSON.**

- [Add a certification](../../issues/new?template=new-certification.yml)
- [Correct a field](../../issues/new?template=correction.yml) — price, format, URL, status
- [Dispute a score](../../issues/new?template=level-dispute.yml)

If you would rather edit the data yourself:

1. Open the JSON file for its **issuing body** in `data/certs/` — one file per body, a new body
   gets a new file — and edit it straight in the GitHub web editor.
2. Open a pull request. Include the vendor page you used as a source.
3. CI validates it: schema, duplicate ids, unknown domains, mixed issuing bodies and dead links
   are all caught automatically and reported on the PR. **You do not need to install or run
   anything.**

Files are grouped by issuing body because that is how the data is sourced and how it goes stale —
when GIAC re-prices its catalogue, one file changes. Which **column** a cert appears in comes from
its own `domain` field, never from the filename, so moving a cert between columns is a one-word
edit.

Every field must be traceable to a primary source — the certification body's own page. Blog posts,
training-provider marketing, and aggregator sites are not sources. If you cannot verify a field,
set it to `null`. **A missing price is more useful than a wrong one.**

Set `lastVerified` to the date you actually checked the vendor page, in `YYYY-MM-DD`.

## Scope

This roadmap covers **technical** certifications only.

**In scope:** credentials that require demonstrable hands-on skill — offensive, defensive,
forensic, engineering, cloud, OT, and AI security.

**Out of scope:** governance, risk, compliance, audit, privacy, and project management. CISSP,
CISM, CISA, CRISC, CGRC, CIPP/CIPT, ISO 27001 lead auditor/implementer, PCI QSA, ITIL, PMP, and
TOGAF are deliberately excluded. This is not a judgement about their value — they are simply a
different chart.

**The test:** if more than half of the exam is policy, process, or paperwork, it is out.

**Also out of scope:** training courses, lab subscriptions, and learning paths that do not issue a
credential backed by an assessment.

Submitted work is not the test — **a credential is.** Intel-Ops' *Hunting Adversary Infrastructure*
is the worked example: its nine assignments are real analysis against live adversary infrastructure,
uploaded for review, and the material is excellent. But there is no pass mark, no proctor, and no
certificate; the syllabus calls it a training course and progress is self-marked. Nothing here
ranks it, because a roadmap of certifications has nothing to rank. If a graded credential is added,
it belongs in the chart.

### Columns we deliberately do not have

Red teaming, network security, and identity are real specialisms, but as *columns* they split hairs
that the certification market does not. Adversary-simulation certs sit in **Penetration Testing**;
network and identity engineering certs sit in **Security Engineering & Architecture**. Use
`adjacentDomains` to record the overlap. Proposals to add a column should show at least five
credentials that are a poor fit for every existing one.

## Level scores

`level` is an integer from 0 to 100 describing **the depth a credential demands**. Since December 2026 every
score is built from verified facts with one rubric, and **scored blind**: the scorer never sees an earlier
score, and no third-party roadmap or ranking is an input. Each record's `levelNote` shows the breakdown, so a
score can be checked and disputed term by term.

    level = assessment + course + gating + proctoring − discounts

**Then an expert panel.** A formula applied mechanically to 300 very different exams produces orderings no
practitioner would accept, so every formula score is reviewed by three independent reviewers (offensive, DFIR/SOC,
and engineering/cloud/AppSec backgrounds). Each judges every cert against its column neighbours and the whole list.
The published level is the **median** of the three, so no single reviewer's bias decides it, and wherever they
disagree by more than 6 points the cert is flagged. Each `levelNote` shows the formula score, the panel's scores and
the reason for any adjustment.

**First-hand exam experience outranks the formula.** When someone who has sat an exam reports that the score is
badly wrong, that is evidence. The GIAC Applied Knowledge (GX-) practicals are the worked example: 25 live, timed,
proctored tasks with no question bank to lean on. The formula read them as short exams on essentials material and put
them in the 40s and 50s; a practitioner who has sat them reports they are among the hardest exams there are. Every GX-
exam now sits in the Expert tier, above its base certification.

Tiers: Entry 0–24 · Associate 25–44 · Professional 45–69 · Expert 70–89 · Master 90–100.

### Assessment: what the candidate must demonstrate

One scale for every body. **For knowledge and hybrid exams, the depth of the material examined comes first**, and
format and length only adjust it. An earlier version let format win, which put GSEC (SANS foundations, SEC401)
above GIME (deep specialist Mac and iOS forensics, FOR518). A practitioner who sat GIME rightly called that wrong.

Knowledge and hybrid exams: **depth base + format modifier**.

| Material examined (the body's own course rating is the main evidence; read the syllabus too) | Base |
| --- | --- |
| fundamentals or foundations (SANS foundations such as GFACT, GISF, GSEC) | 16–24 |
| essentials or broad survey | 28–34 |
| intermediate or specialist (deep single-domain courses count here even when short) | 38–44 |
| advanced | 44–50 |

| Format | Modifier |
| --- | --- |
| short proctored paper, 2 hours or less | 0 |
| long: 3 hours or more, 75+ questions | +2 |
| a minority of live hands-on tasks (GIAC CyberLive) | +3 to +5 |
| mostly live hands-on tasks | +6 to +9 |

A credential that examines foundations material stays in Entry or Associate (44 or below) whatever its format. A
body that leaves out hands-on tasks for logistical reasons (macOS VMs for GIME) isn't penalised for it.

Practical exams, positioned within their band by the depth of the tasks:

| Assessment | What it is |
| --- | --- |
| 34–42 | guided or entry practical |
| 42–52 | associate practical: several hosts or artifacts, defined objectives |
| 52–62 | professional practical: realistic environment, independent chains, graded report |
| 60–68 | hard professional practical: large environment, strict cut, professional report; also short, fully hands-on proctored exams built on an advanced syllabus |
| 62–74 | long, peer-reviewed or multi-stage practical with a high pass mark (IACIS-style processes) |
| 68–78 | expert practical: novel or advanced techniques, intense windows, low pass rates |
| 78–88 | elite practical: multi-day advanced exploit development or research-grade work |

### Course weight

The paired course is a large part of what a credential demands, so it carries real weight. Count it **even when
it is optional** (SANS behind GIAC, OffSec's courses, official EC-Council and INE training), because it is the path
most candidates take. GIAC certifications are valued largely because of SANS courses, which are best in class.

Points come from the course's **depth** (the body's own rating) and its **type** (what the course actually is,
not its branding):

| Depth \ type | Light: video, reading or self-study only | Self-paced with substantial hands-on labs (OffSec, HTB Academy, TCM, Altered Security, INE…) | Intensive instructor-led with heavy labs (SANS 5–6 day courses with 25+ labs or a capstone) |
| --- | --- | --- | --- |
| beginner or foundations | +1 | +2 | +4 |
| essentials | +2 | +4 | +7 |
| intermediate | +3 | +6 | +10 |
| advanced or expert | +4 | +8 | +13 |

A SANS course counts as intensive instructor-led even when taken OnDemand: same material, labs and instructor
support. Once the assessment itself reaches 70, the course adds at most +6, because at the top the exam is the
binding constraint. Raw hours aren't comparable across bodies; cite them only as detail.

### Gating

What must be held or proven before sitting: nothing (0), documented experience or a lower practical cert (+2 to +4),
a professional-level cert or several years' experience (+4 to +7), several advanced certs (+7 to +10). A higher cut
on the same exam (scoring 90% on CPENT earns LPT Master) is the base exam plus 2–4, not a second assessment.

### Proctoring

**+3 for any proctored exam**, live or recorded. An unproctored lab or take-home exam can now be investigated
and its report written largely by AI, so a supervised assessment is stronger evidence of the candidate's own skill.
Proctoring and hands-on work are rewarded independently: a GIAC exam with CyberLive earns credit for its live tasks
*and* for being proctored. A proctored knowledge exam may therefore sit level with an unproctored practical; each is
scored on its own merits.

### Discounts

Unproctored: −2 to −5 (at most −2 where independent peer review of the work is the control). Unlimited attempts
or no real time pressure: −1 to −3; a 30-day lab with unlimited flag submissions takes the larger discount. Open
book alone is no discount.

### Portfolios

Credentials awarded for holding a set of others (GSE, GSP, OSCE³, CEH Master, 13Cubed XPFI) score as their strongest
qualifying component, plus **+4 for each further required Expert-tier component** and **+1 for each Professional-tier
one** (cap +20, maximum 97). A portfolio always sits above every certification it is built from. GSE, which demands
four GX practicals on top of six practitioner certifications, lands in the Master tier.

### Reference points

These aren't anchors that other scores are fitted to. They are where the rubric puts some widely known certs,
useful when you argue a score by comparison.

| Level | Cert |
| --- | --- |
| 95 | GSE |
| 90 | OSEE |
| 84 | GSP |
| 83 | OSCE³ |
| 78 | CCIE Security |
| 77 | GX-FA |
| 74 | OSEP |
| 73 | GX-IH |
| 72 | GXPN |
| 67 | GCFA |
| 64 | OSCP |
| 64 | CFCE |
| 62 | CPTS |
| 60 | GIME |
| 57 | BTL2 |
| 55 | GCIH |
| 42 | PenTest+ |
| 42 | GSEC |
| 42 | BTL1 |
| 34 | Security+ |
| 24 | CC |
| 20 | SC-900 |

### Rules that always apply

- **Difficulty, not price, vendor tier names or prestige**, in either direction.
- **Verify the facts before arguing the number.** Whether an exam is proctored, how much of it is hands-on, and the
  body's own rating of its course drive most of the score. For GIAC, check CyberLive against GIAC's filtered
  catalogue, not the generic text on each certification page.
- **Duration is not difficulty.** Ask what the time is spent on.
- **Any deliberate exception carries a note** in `levelNote` saying why.

### Attribution

Every score carries `scoredBy`, shown next to it on the chart and the cert page. The whole
dataset was re-scored blind by **Opus 5.5** in December 2026, and that is stated openly rather than left to look
like received fact. **If you change a `level`, change `scoredBy` to your own name or handle in the same commit** —
otherwise the record credits someone else for your judgement.

### Disputing a score

Open an issue titled `Level: <CERT> <current> → <proposed>`. Make the case term by term against the
rubric: which part of the breakdown is wrong, and what evidence shows it? Arguments that reference exam format, pass rate,
duration, and prerequisites carry weight. Arguments from personal pride do not.

Score changes need a maintainer's agreement plus no unresolved objections after 72 hours. When a
score moves, the reasoning goes in the PR description, so the history of *why* stays readable.

## Domain placement

**The primary domain is the discipline the exam tests, not the terrain it tests it on.** A cloud
penetration-testing credential is a penetration-testing credential examined against cloud, so it is
filed under Penetration Testing with `cloud` adjacent — the same way an Active Directory red-team
cert is not filed under a Windows column. This was inconsistent for a while: GCPN sat in
Penetration Testing while CARTP, CARTE, MCRTA, OAOTC and OGOTC sat in Cloud & Container Security,
which put red-team credentials inside the Platform & Build band and made the cloud column read as
half a defensive discipline. They all follow GCPN now.

**A cert is drawn in every column its exam covers.** `domain` is its main column, the discipline
most of the exam tests, and gets the filled cell. Each of its `adjacentDomains` (no limit) gets an
outlined copy of the same cert in that column, in that column's colour. When covered columns sit side by side, the main cell
instead becomes one straight wide cell across them (GX-FA across Forensics, Incident Response and
Threat Intel); only columns separated by an unrelated one get a separate copy. GX-IH is the worked
example: seven of its nine objectives are attacker technique and the rest is incident handling,
so it has a filled cell under Penetration Testing *and* an outlined one under Incident Response.
Before December 2026 it sat only under Incident Response because of its name, and a reader
scanning the offensive band never saw it. Choosing one column always hides a cert from someone it
is relevant to.

AI/ML Security covers both the security **of** AI and AI **applied to** security work, so a cert
whose objectives are substantially AI-driven automation or AI-assisted offence (GASAE, GOAA)
appears there too, even though it never attacks a model.

Because adjacent domains are drawn, list only columns the exam **genuinely tests**: a real share
of the published objectives, roughly a fifth or more. Don't list a column the course merely
mentions. Duplicate `id`s fail CI; the copies are a rendering of one record, not extra records.

**Argue placement from `topics`.** Every record carries `topics`: what the exam actually tests,
read off the body's published objectives, heaviest first, with weights where published. When the
name suggests a different column than the topics do, say why in `domainNote`. The validator
warns on any active cert without topics, because a placement with no topics behind it is a guess
from the name.

**Spanning cells.** `span` controls how wide the chart draws a credential:

| Value | Effect |
| --- | --- |
| `none` | a single cell in its own column — the default, and correct for almost everything |
| `adjacent` | one wide cell across `domain` + `adjacentDomains`, which must be neighbouring columns; otherwise falls back to separate cells |
| `full` | a band across the whole chart |

Use `adjacent` only when a credential is genuinely **co-equal** across those disciplines rather than
merely touching them: OSCE³ is three certifications covering the entire offensive band, GCFA is
assessed across forensics, incident response, and hunting in one exam, and BTL2 covers incident
response and threat hunting. Use `full` only for portfolio credentials assembled from anywhere in
the catalogue — currently just GSE and GSP.

A `full` cert draws in its own violet, not in the colour of the band its `domain` field points at.
GSE is not a security-engineering credential; it only has to name *some* column, and colouring it
green said otherwise.

**Column counts are what you can count.** The number beside a column heading is the cells drawn in
that column: its own certs, wide cells passing through, and outlined copies of certs that cover it
from elsewhere. The tooltip splits the figure into the two. A figure a reader cannot check by
counting is worse than none.

Wide cells stay explicit rather than inferred from `adjacentDomains`, because inferring them turned
roughly a sixth of the dataset into banners. A cert that covers neighbouring columns without being
co-equal across them gets separate cells, filled in its main column and outlined in the others.

## What gets rejected

- Records without sources.
- Prices copied from a training reseller rather than the issuing body.
- Governance certs, however popular.
- Level scores that aren't argued from the rubric and verified facts.
- Bulk additions of an issuing body's entire catalogue without individual verification.
