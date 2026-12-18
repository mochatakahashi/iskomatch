# Scholarship leads: the list for you to review

Checked on Dec 10, 2026. The leads came from the Telegram channel "College Scholarships PH
2026-2027" (t.me/tescholarship). The channel reposts third-party blogs, so every fact below
comes from the providers' own pages or from news that quotes them. Only what you approved
went into `site/data/scholarships.json`.

## Decided on Dec 10, 2026

- **PHINMA Hawak Kamay and Tulong Dunong are now in IskoMatch, and the OWWA record is
  filled in**, after reading the official pages again. Gamboa, SIKAP and PCSO stay out, and
  so do EDSP Category 2 and ODSP. IskoMatch now has 31 programs.
- What changed from the list below:
  - Hawak Kamay: the campus pages add HK15 at Saint Jude College Dasmariñas, HK17.5 for
    allied health at Araullo, "50% off" at Saint Jude College Manila, and more service
    hours: 10 hours a week at Saint Jude Manila and 55 hours a semester at Saint Jude
    Dasmariñas. Southwestern's page, from 2022-2023, asks for a qualifying exam. The
    application form linked from PHINMA Laguna's page was still taking answers on Dec 10
    and lists Southeastern College's Pasay campus. The Official page button goes to
    PHINMA's list of schools, because each campus has its own Hawak Kamay page.
  - Tulong Dunong: I read the rules on other aid and on documents myself. Like IskoMatch's
    TES record, it has no grade, age or residence rule, since the guidelines set none; only
    the income limit is unknown. A Grade 12 student gets Kaya pa!, because they can apply
    once they enroll.
  - OWWA: grade (80%) and age (21) are filled in, and the record now says "From news
    reports". The DOST exam (the top 1,000) replaces "OWWA's qualifying exam", and the
    round's opening date, Sept 7, 2026, is added. The record no longer cites WorldNgayon,
    whose figures match Category 2 and ODSP.
  - TES: its note now points to the Tulong Dunong record.
- **The count is now 31** in `README.md`, in four places in the Devpost write-up (including
  the breakdown: 10 from national agencies and 1 from a network of private schools), and in
  both places in the video script, including the narration line you'll record.
- **Two other files changed with it.** In `site/site-actions.js`, `update_envelope` now
  takes as many programs as the data holds; it allowed at most 30. In
  `site/tests/agentified.test.mjs`, the filter test now expects Hawak Kamay among the open
  programs that don't fit the sample student, and Tulong Dunong in Silipin muna.

## At a glance

| Lead | What it turned out to be | Suggestion |
| --- | --- | --- |
| PHINMA Hawak Kamay | A set low fee at PHINMA's 12 private colleges for incoming freshmen from low-income families. Open now. | Add |
| CHED Tulong Dunong (TDP) | A national grant of PHP 7,500 a semester for enrolled students in need. Calls come through legislators, cities and schools. | Add, with a caution |
| Simplicio Gamboa Sr. Foundation | A real foundation, but its 2026-2027 call is only on blogs, and it's closed. | Leave out for now |
| CHED SIKAP | A graduate scholarship for college teachers and staff. | Leave out |
| PCSO Educational Assistance | Not a scholarship: aid that PCSO's board grants case by case, with no published rules. | Leave out |
| OWWA's school year | IskoMatch's record is right. Its category was for 2027-2028; the channel's post was about two others. | Fill in the record's rules; the other two are your call |

Each program you add also changes the count of 29 in `README.md`, in the Devpost write-up's
pitch, and twice in the video script, once in the narration you'll record.

## 1. PHINMA Hawak Kamay Scholarship (recommended)

**What it is.** PHINMA Education's own scholarship at its 12 colleges in the Philippines. A
scholar pays a set amount for tuition and miscellaneous fees each semester, and the amount
stays the same until they finish their program. It isn't the PHINMA National Scholarship
that IskoMatch already lists: that one is the PHINMA Foundation's.

| Tier | A scholar pays each semester | Courses |
| --- | --- | --- |
| HK5.5 | PHP 5,500 | Business and education, and Criminology at UPang |
| HK7.5 and HK10 | From PHP 7,500 or PHP 10,000 | Other courses |
| HK12.5 | From PHP 12,000 to 12,500 | Listed at Cagayan de Oro, UPang and Iloilo |

Books and uniforms aren't included.

**Round.** Open. Registration for school year 2027-2028 opened on Oct 13, 2026, with no
deadline published. Students apply at the school's Marketing Department or through its
registration form.

**Who can apply.**
- Incoming first-year college students only.
- From a low-income family. No peso limit is published.
- At one of the 12 schools: PHINMA Araullo University, Cagayan de Oro College, University of
  Pangasinan (UPang), UPang College of Urdaneta, University of Iloilo, Southwestern
  University, Saint Jude College Manila, Saint Jude College QC, Rizal College of Laguna,
  Union College of Laguna, Saint Jude College Cavite (Dasmariñas) and Southeastern College.
- Any course. No grade to keep.
- **The rules differ by campus.** Laguna's page says there's no entrance exam, but Cagayan
  de Oro and UPang ask applicants to pass a scholarship exam, and Iloilo asks for a poverty
  survey. Cagayan de Oro asks scholars for 80 hours of service a semester, and Iloilo for 90
  or 180.
- 4Ps families: not required. In CALABARZON, DSWD and PHINMA run a separate registration
  for 4Ps families at three of the schools: Rizal College of Laguna, Union College of
  Laguna and Saint Jude College Dasmariñas.

**How the record would read.** Official. Open, with no deadline. For incoming freshmen at
the 12 private PHINMA schools, any course. Grade, income limit, residence, age and other
scholarships: unknown. Because it's limited to its own schools, the page would always give
Silipin muna and ask the student to check the school's page, which fits a program whose
rules differ by campus.

**Against the channel.** The channel says there's no entrance exam, which isn't true at
every campus, and it leaves out the service hours. "Open to all courses" is right, but the
price depends on the course.

**Sources.**
- laguna.phinma.edu.ph/scholarship: the tiers, freshmen only, no exam and no grade to keep
  (PHINMA Laguna, official).
- coc.phinma.edu.ph/scholarships, up.phinma.edu.ph/scholarships and
  ui.phinma.edu.ph/scholarships: each campus's rules and documents (official).
- phinma.edu.ph/article/phinma-education-launches-5-5k-peso-scholarship-program: HK5.5
  (PHINMA Education, June 11, 2024, official).
- phinma.edu.ph: the list of schools (official).
- fo4a.dswd.gov.ph/2026/10/phinma-opens-college-scholarship-opportunities-for-4ps-beneficiaries-in-calabarzon:
  the 2027-2028 registration (DSWD Field Office IV-A, Oct 13, 2026).

## 2. CHED Tulong Dunong Program (recommended, with a caution)

**What it is.** A national grant from CHED and UniFAST for Filipino students in need, in
their first undergraduate degree, at public or private colleges that have an agreement with
CHED-UniFAST. It gives PHP 7,500 a semester, or PHP 15,000 a year.

**The caution: there's no national application period.** Slots come through legislators'
offices, local governments and schools, often first come, first served, and each sets its
own dates and limits. For example, the City of Malabon University opened applications on
Sept 24, 2026 with Senator JV Ejercito's office, for the first 200 qualified students. So the
record couldn't give dates. It would tell students to ask their school's scholarship office
or their city or town hall.

**Who can apply**, per UniFAST Memorandum Circular No. 02, series of 2026, the revised
guidelines for school year 2026-2027 onward:
- Filipino citizens.
- Enrolled in their first undergraduate degree, in any year. Incoming freshmen apply after
  they enroll.
- At a public or private college that has an agreement with CHED-UniFAST.
- Any course.
- A certificate of indigency from their barangay. No peso limit is published.
- Not together with other national government aid, except free higher education.
- Documents: the TDP application form, a certificate of registration or enrollment, and the
  certificate of indigency.

The guidelines are a scanned PDF. I read the parts on who it covers, who can apply and the
amount myself. The rules on other aid and on documents come from the research's
page-by-page reading, and I'd read them again before writing the record.

**How the record would read.** Official. No dates. Filipino, 1st to 5th year, public or
private school, any course. Grade, income limit, residence and age: unknown. Because it
doesn't allow other national government aid, the page would warn students who already have
a scholarship. It would give Silipin muna at best, because the income rule is unknown.

**It would also fix a note in another record.** IskoMatch's record for the Tertiary
Education Subsidy (TES) says Tulong Dunong couldn't be confirmed because the UniFAST PDF
wouldn't open. The 2026 guidelines settle that.

**Against the channel.** "500 slots" appears in no official source. The Oct 20 and Nov 19
deadlines were single schools' calls, not CHED's.

**Sources.**
- unifast.gov.ph/assets/pdf/guidelines/revised-tdp-pr.pdf, listed on
  unifast.gov.ph/guidelines.html (UniFAST, signed June 3, 2026, official).
- cityofmalabonuniversity.edu.ph/2026/09/24/call-for-applications-tulong-dunong-program-tdp:
  a school's call (City of Malabon University, Sept 24, 2026).

## 3. Simplicio Gamboa Sr. Foundation (leave out for now)

- The SGS Foundation, funded by the Hexagon Group, gives college scholarships to poor but
  deserving students through partner schools: about 140 college scholars, per its own page
  (hexagon.com.ph/sgs-foundation).
- Its 2026-2027 call (PHP 17,500 a semester, for incoming 2nd or 3rd year students) appears
  only on blogs. They say it was only for three programs at Adamson University, and they
  disagree on the deadline: Oct 2 or Oct 30. The foundation's own page has no rules, dates
  or way to apply, and its Facebook page needs a login. The form the blogs link no longer
  accepts responses.
- A record would be "unofficial", with almost every rule unknown, so it couldn't tell a
  student anything useful. It's worth another look when the foundation posts its next call.

## 4. CHED SIKAP (leave out)

SIKAP, the Scholarship for Instructors' Knowledge Advancement Program, is CHED's
scholarship for college teachers and staff taking master's or doctoral degrees (CHED
Caraga, Aug 6, 2025). It isn't for undergraduates.

## 5. PCSO Educational Assistance (leave out)

- It isn't a scholarship program. PCSO's website lists no education program. Its 2023
  Citizen's Charter lists educational assistance only under donations and grants: a
  student sends a request letter to PCSO's chairman, general manager and board, with proof
  of enrollment, a statement of school fees, a student ID and a photo, and PCSO's officials
  approve an amount on the letter. There are no eligibility rules, amounts or application period, so there's
  nothing IskoMatch could check a student against.
- A caution: Rappler found in December 2025 that viral "PCSO scholarship" registration
  links led to phishing sites, and that PCSO hasn't endorsed any outside registration
  site. The channel's PCSO posts send readers to a blog, not to PCSO.

**Sources.** pcso.gov.ph, including its 2023 Citizen's Charter (official).
rappler.com/newsbreak/fact-check/pcso-scholarship-application-reel-fake-redirects-phishing-websites
(Rappler, Dec 4, 2025, news).

## 6. OWWA: which school year was the September 2026 round for?

**IskoMatch's record is right.** OWWA's scholarship portal splits its Education for
Development Scholarship Program (EDSP) in two: Category 1 for incoming first-year college
students, and Category 2 for students already in their 2nd to 5th year. In the September
2026 round:

| Program | School year | Closed |
| --- | --- | --- |
| EDSP Category 1 | 2027-2028 | Sept 24, 2026, after an extension from Sept 17 |
| EDSP Category 2 | 2026-2027 | Sept 27, 2026 |
| OFW Dependent Scholarship Program (ODSP), both categories | 2026-2027 | Sept 27, 2026 |

ODSP's school year comes only from OWWA Region IV-A's announcement of its qualifiers, as the
channel reposted it. The other school years and all the dates come from news reports.

IskoMatch's record covers only Category 1, so its "2027-2028" is right. The post the
channel shared was about Category 2 and ODSP, which IskoMatch doesn't list.

**What this could change.**

1. **Fill in the record's unknown rules (recommended).** OWWA's portal confirms up to PHP
   60,000 a school year until graduation, and that freshmen are chosen through the DOST
   exam (the top 1,000). The research read two more rules in the portal's requirements
   pop-up: age 21 or younger, and a general weighted average (GWA) of at least 80%. A news
   report gives the same two. I couldn't open the pop-up myself. That's enough to fill in
   grade and age, and to move the record from "unofficial" to "news". It also likely
   explains the conflict the record mentions: the GWA of 85% and the PHP 20,000 that one
   site gave match Category 2 and ODSP.
2. **Add EDSP Category 2 and ODSP (your call).** IskoMatch has no OWWA option for OFW
   dependents who are already in college. Category 2 is for 2nd to 5th year students aged
   30 or younger, with a GWA of at least 85% and no failing grades, and has no exam. It
   gives up to PHP 60,000 a year. ODSP gives PHP 20,000 a year to dependents of OFWs earning
   up to US$1,000 a month, with a GWA of at least 75%. OWWA sets that salary limit again
   each round. Both would be "news" for now, like the record above.

**Sources.** scholarship.owwa.gov.ph (OWWA, official). Read on Dec 10, 2026, it gave the
categories, the amounts and the DOST exam.
pilipinosakuwait.com/2026/09/15/owwa-nagbukas-ng-scholarship-programs-para-sa-mga-ofw-at-kanilang-dependents
(Pilipino sa Kuwait, Sept 15, 2026, news): each category's school year, age and GWA.
The Global Filipino Magazine, Sept 7 and Sept 21, 2026 (news): the dates and the extension.

## If you approve any of these

For each one, I'd read its official pages again, write the record, run `npm run data` and
`npm test`, and update the count of 29 wherever it appears. Nothing is committed until you
say so.
