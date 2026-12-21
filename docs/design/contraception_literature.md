# Contraception and conception: literature review for the fertility pack

Compiled 2026-12-01 for the life sim's family-planning systems. Every number is labeled with how it was verified.
Verified = read from the primary table by a fetch this session. Search-snippet = seen in a search result, not read in full.
Unverified = my recollection of the literature, to be checked before shipping; marked UNVERIFIED.

## 1. First-year unintended pregnancy by method (US)

Source (verified): CDC, U.S. Selected Practice Recommendations, Appendix D, "Contraceptive Effectiveness"
(https://www.cdc.gov/mmwr/preview/mmwrhtml/rr6304a5.htm), adapted from Trussell J, Contraceptive Technology, 20th ed.
(2011); also Trussell, "Contraceptive failure in the United States", Contraception 2011 (PMC3638209). Values are percent
of couples with an unintended pregnancy in the first year. Typical use = as people really use it. Perfect use =
consistent and correct. The no-method row is 85% (typical and perfect alike); the page notes populations not using
contraception show about 89% pregnant within one year.

| method | typical | perfect | continuing at 1 yr |
|---|---|---|---|
| no method | 85 | 85 | n/a |
| spermicides | 28 | 18 | 42 |
| fertility awareness (all) | 24 | see below | 47 (UNVERIFIED cell; the page layout was ambiguous) |
|   standard days | 5 | n/a | |
|   two-day | 4 | n/a | |
|   ovulation (mucus) | 3 | n/a | |
|   symptothermal | 0.4 | n/a | |
| withdrawal | 22 | 4 | 46 |
| sponge, parous | 24 | 20 | 36 (UNVERIFIED cell) |
| sponge, nulliparous | 12 | 9 | |
| female condom | 21 | 5 | 41 |
| male condom | 18 | 2 | 43 |
| diaphragm (with spermicide) | 12 | 6 | 57 |
| pill (combined or progestin-only) | 9 | 0.3 | 67 |
| patch | 9 | 0.3 | 67 |
| vaginal ring | 9 | 0.3 | 67 |
| injectable (DMPA) | 6 | 0.2 | 56 |
| copper IUD | 0.8 | 0.6 | 78 |
| levonorgestrel IUD | 0.2 | 0.2 | 80 |
| implant | 0.05 | 0.05 | 84 |
| female sterilization | 0.5 | 0.5 | 100 |
| male sterilization | 0.15 | 0.10 | 100 |
| emergency contraception, LAM | no percentage printed on the CDC page | | |

Other verified or snippet points:
- A 2006 to 2010 US survey analysis (search snippet) found typical-use failure of about 1% for IUDs and implants, 13% for
  condoms and 20% for withdrawal; survey-based, so do not mix with the Trussell column.
- NHS (UK, search snippet) typical-use figures: injection 94% effective, combined pill 91%, male condom 82%, implant over
  99%. These agree in direction with the US table.
- The "perfect use" gap is the lesson for gameplay: the pill is 0.3% perfect but 9% typical; condoms 2% versus 18%.
  Most failures come from inconsistent use, which is a modeled behavior, not a flat dice roll.

Footnotes that matter: condom figures are without spermicide; diaphragm with spermicide; LAM needs exclusive
breastfeeding, no menses and a baby under 6 months (as printed); EC works best soon after, up to 120 hours for the
listed products (labels say 72 hours).

## 2. Natural fertility without contraception

- 85% pregnant within 12 months with no method (verified, table above) is a population figure that includes couples
  with lower fecundability; per-cycle this corresponds to about 13.6% average per cycle if the hazard were constant
  (1 - 0.15^(1/13)); real fecundability varies by couple, so early cycles are higher than late ones.
- Cumulative probability of conception in 12 cycles (search snippet): 73% under age 30, 61% age 30 to 34, 54% over 34.
- Age effect (search snippets): fecundability ratios relative to women 30 to 31 were 0.86 at 34 to 35, 0.81 at 36 to 37 and
  0.70 at 38 to 39; at age 40 a couple's fecundability is about half of that at 30. The decline is stronger in
  nulliparous women.
- Fertile window (UNVERIFIED, from memory of Wilcox et al., NEJM 1995, and Dunson et al., 2002): conception is possible
  only on the 6 days ending on the day of ovulation; the probability per day of intercourse rises from about 0.1 five
  days before ovulation to about 0.3 on the day before and the day of ovulation. Peak per-cycle conception for healthy
  young couples is about 0.2 to 0.25 (UNVERIFIED). The fetch of these papers was blocked by access walls; verify against
  the original papers before treating these as anchors.
- Age 18 to 25 couples: about 20 to 25% per cycle is an UNVERIFIED round number; use the verified 73% over 12 cycles
  (about 10% to 11% per cycle if constant) as the conservative anchor and document the discrepancy.

## 3. Converting the annual table into per-cycle simulation

The annual percentage p is a cumulative first-year probability over 13 cycles. The per-cycle hazard is
h = 1 - (1 - p)^(1/13) (a constant-hazard approximation; real hazard declines for each user as the highly fertile
users get pregnant early, so this overstates late-year risk for typical users). Examples:

| method | p (typical) | per-cycle h |
|---|---|---|
| no method | 0.85 | 0.136 |
| spermicide | 0.28 | 0.025 |
| withdrawal | 0.22 | 0.019 |
| male condom | 0.18 | 0.015 |
| pill | 0.09 | 0.0073 |
| injectable | 0.06 | 0.0047 |
| copper IUD | 0.008 | 0.0006 |
| implant | 0.0005 | 0.00004 |

Implementation guidance: pick the typical or perfect column from a behavior state, not a flat flag. Example: the pill's
per-cycle risk uses the perfect-use rate (0.3%) on cycles where the player took every dose, and rises toward the
typical rate when doses are missed, because the typical-use number already contains missed pills. Condoms: use the
perfect-use rate when used every time and correctly, the typical rate for the pooled population, and the no-method rate
for acts without one. Combining methods multiplies the risks only approximately; the table gives no joint figure, so
mark combined-method values "no anchor" and document the assumption.

## 4. Things the table does not cover (design notes, no number claimed)

- Condoms are the only listed method that also reduces sexually transmitted infections; the table is silent on that.
  The STI model needs its own anchored source (not reviewed here).
- Drug interactions, vomiting after a pill, and weight effects on some methods exist in the clinical literature but
  were not reviewed; do not model them without a source.
- Sterilization failure over longer horizons exceeds the first-year figure; first-year values only.
- Emergency contraception has no percentage on the CDC page; leave its efficacy as "no anchor" until a source is added.

## 5. Sources

- CDC MMWR RR-63(4), Appendix D: https://www.cdc.gov/mmwr/preview/mmwrhtml/rr6304a5.htm
- Trussell J. Contraceptive failure in the United States. Contraception 2011: https://pubmed.ncbi.nlm.nih.gov/21477680/
  and https://pmc.ncbi.nlm.nih.gov/articles/PMC3638209/
- Guttmacher fact sheet (search result, not read): https://www.guttmacher.org/node/28078
- Fecundability and age (search results, not read in full): https://pmc.ncbi.nlm.nih.gov/articles/PMC3672329,
  https://pubmed.ncbi.nlm.nih.gov/14704244/, https://pubmed.ncbi.nlm.nih.gov/12923157/
- NHS contraception effectiveness: https://www.nhs.uk/contraception/choosing-contraception/how-well-it-works-at-preventing-pregnancy/
