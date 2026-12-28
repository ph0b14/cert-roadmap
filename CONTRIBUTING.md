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

`level` is an integer from 0 to 100 describing **the knowledge needed to pass the exam, adjusted for the conditions
it is sat under**. Every score is built from verified facts and **scored blind**: the scorer never sees an earlier
score, and no third-party roadmap or ranking is an input. Each record's `levelNote` shows the breakdown, so a score
can be checked and disputed term by term.

    level = knowledge examined + reference access + pressure

Tiers: Entry 0–24 · Associate 25–44 · Professional 45–69 · Expert 70–89 · Master 90–100.

### Knowledge examined

How deep and how broad the material is that the exam actually tests. This is a judgement and it carries most of the
score. The evidence, in order: the body's published exam objectives, the syllabus of the paired course or required
path and the body's own rating of it, and the exam format (whether answers are recognised or have to be produced
hands-on, and how much of the syllabus the exam can reach). One scale for every issuing body.

A credential is placed by what its exam tests, not by its name or the tier label its vendor gives it.

### Reference access (−4 to +3)

What the candidate may consult during the exam.

| Condition | Points |
| --- | --- |
| closed book with nothing of your own, or only the official documentation | +1 to +3 |
| closed-book multiple choice (answers are recognised, not produced) | +2 |
| GIAC Applied Knowledge (GX) practicals: hard-copy books and notes only, with little time to open them | +2 |
| GIAC papers: open book in hard copy only, no electronic materials and no internet | 0 |
| the vendor's documentation open during the exam | 0 |
| open book with online resources, but proctored and with AI chatbots banned | −1 |
| open book with online resources and AI chatbots allowed, but proctored | −2 |
| open to any reference with no proctoring, or with the internet and AI tools allowed | −3 |
| an online paper taken from the candidate's own account with no proctoring described, or AI agents doing much of the work | −4 |

### Pressure (−6 to +6)

The clock, the proctor and how the work is scored.

| Condition | Points |
| --- | --- |
| 25 hands-on tasks in four hours under a proctor (GX practicals) | +6 |
| a short proctored run of live tasks or exploits where one stuck stage ends the attempt | +5 |
| a fixed clock under a live proctor from start to finish | +4 |
| proctored and timed, with some answers produced hands-on (GIAC CyberLive); a long proctored sitting | +3 |
| a proctored, timed paper | +1 to +2 |
| a single unproctored sitting of a day or less | +1 |
| a window of days rather than hours | 0 |
| five days or more | −1 |
| pausable, long take-home windows, or retakeable without limit | −2 |
| no time limit at all | −5 |
| no exam: a long lab window with unlimited flag submissions | −6 |

**Exam length alone adds nothing.** A multi-day engagement is not harder for its days; a few proctored hours with
no internet can be much harder.

### Portfolios

Credentials awarded for holding a set of others (GSE, GSP, OSCE³, CEH Master, 13Cubed XPFI) have no exam of their
own. They are placed directly, by the knowledge their required certifications add up to, and always sit above every
certification they are built from.

### What does not move a score

- **Candidate reviews.** How hard an exam felt depends on who sat it. Reviews are read for facts about the exam
  (format, what is allowed, what is asked for), not for a difficulty rating.
- **Price, prestige and vendor tier names**, in either direction.
- **Course hours.** Raw hours aren't comparable across bodies; cite them only as detail.

### Stating exam rules

State only what the issuing body states. Quote or closely follow its wording for what may be consulted and whether
the exam is proctored. Where the body publishes no rule, write that it publishes none; do not infer "open book" or
"unproctored" from the format. Mark a fact that comes from candidates and not from the body as candidate-reported.
For GIAC, check CyberLive against GIAC's filtered catalogue, not the generic text on each certification page.

### Reference points

These aren't anchors that other scores are fitted to. They are where the method puts some widely known certs,
useful when you argue a score by comparison.

| Level | Cert |
| --- | --- |
| 90 | GSE |
| 89 | OSEE |
| 84 | OSCE³ |
| 79 | GSP |
| 79 | CCIE Security |
| 75 | GX-FA |
| 72 | OSEP |
| 67 | GX-IH |
| 67 | GXPN |
| 65 | GCFA |
| 64 | OSCP |
| 62 | CFCE |
| 62 | CPTS |
| 60 | GIME |
| 55 | BTL2 |
| 51 | GCIH |
| 44 | GSEC |
| 41 | PenTest+ |
| 40 | BTL1 |
| 35 | Security+ |
| 23 | CC |
| 18 | SC-900 |

### Rules that always apply

- **Difficulty, not price, vendor tier names or prestige**, in either direction.
- **Verify the facts before arguing the number.** What the exam tests, what may be consulted, whether it is
  proctored and how it is timed drive the whole score.
- **Duration is not difficulty.** Ask what the time is spent on.
- **Any deliberate exception carries a note** in `levelNote` saying why.

### Attribution

Every score carries `scoredBy`, shown next to it on the chart and the cert page. The whole
dataset was re-scored blind by **Fable 5.2** in December 2026, and that is stated openly rather than left to look
like received fact. **If you change a `level`, change `scoredBy` to your own name or handle in the same commit** —
otherwise the record credits someone else for your judgement.

### Disputing a score

Open an issue titled `Level: <CERT> <current> → <proposed>`. Make the case term by term: which of the three terms
in the breakdown is wrong, and what evidence shows it? Arguments from the exam's objectives, what may be consulted,
proctoring and timing carry weight. Arguments from personal pride do not.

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
- Level scores that aren't argued from the scoring method and verified facts.
- Bulk additions of an issuing body's entire catalogue without individual verification.
