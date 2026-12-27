// What Loma may say about BSP Life insurance (insurance.ts). Taken only from BSP Life's website
// (www.bsplife.com.fj): the product brochures there, listed in brochures.ts and checked by eye
// against the printed pages in December 2026, plus the web pages where a brochure is silent.
//
// Rules for changing this file:
//  - Where a web page and the 2026 brochure disagree, the brochure wins (some web pages are older:
//    Premier Care's still has a $20 a day cash allowance; the brochure has $50).
//  - Don't use text hidden inside the PDFs, such as the price lists in the health brochures that
//    aren't on the printed page, unless BSP Life confirms it.
//  - Prices: Value Health Care's come from /value-care-benefits-limits/ (February 2025). Only ages
//    up to 38 are here. For 39 and over that page is lower than the list hidden in the 2026 PDF, so
//    Loma sends people to the quote tool until BSP Life confirms the current rates.
//  - Where a brochure is silent or unclear, say so under NOT STATED, so Loma doesn't fill the gap.
//  - When BSP Life issues a new brochure, update the facts, the edition and the link together.

import { BROCHURES } from './brochures.ts';

// Printed the same in the Delite, Scholar, Prime, Elite and Saver Flexi brochures.
const RIDERS = `Optional rider benefits (extras you can add):
- Accidental Death Benefit Rider: extra payout to the beneficiary if death is due to an accident. Up to four times the base sum insured, capped at $3 million.
- Accidental Death & Disability Waiver Rider (ADDWR): extra payout to the beneficiary for death in an accident. If the person becomes disabled and unable to work, it pays them and waives premiums, keeping the policy active until maturity or death, whichever is first. Capped at $3 million.
- Critical Illness Rider (CIR): lump sum if diagnosed with a critical illness, for example cancer, a heart attack or stroke. Pays the sum insured, capped at $2 million.
- Term Life Rider (TLR): extra payout on death. Up to four times the base sum insured, capped at $10 million.
- Total and Permanent Disability Benefit Rider (TPDR): payout for severe injuries leading to total and permanent disability from an accident, medical condition or sickness. Pays the sum insured, capped at $3 million.
- Waiver due to Death or Disability Rider (WDDR): premiums are waived if the "waiver life insured" dies or becomes disabled and unable to work.`;

// Printed the same in the Scholar, Prime, Elite and Saver Flexi brochures.
const MEDICALS = `To apply:
- Fill in an application form with a licensed advisor. Telling BSP Life any material facts about health is very important.
- Age next birthday 41 to 45 with a sum insured over $200,000: a medical examination and some tests are required.
- Age next birthday 46 to 50 with a sum insured over $180,000: a medical examination and some tests are required.
- Age 50 and over: a medical examination is required.
- Bring a copy of a valid ID card or passport, proof of current residential address, occupation and source of income.
- BSP Life then considers the proposal and advises whether cover will be provided.`;

const CHANNELS = `Ways to pay premiums: internet banking; mobile payment by BSP's SMS Banking, Digicel and Vodafone; standing instructions by bank transfer; at BSP Life Customer Service Centres; salary deduction through an established group scheme.`;

const TERMINAL = `Terminal illness (built in): 50% of the sum insured plus declared bonuses is paid if the life insured is diagnosed as terminally ill with less than 6 months to live. The remaining 50% of the sum insured and declared bonuses is paid on death.`;

const INTERIM = `Interim accident cover (built in): while the application is considered, accidental death cover of $50,000 or the sum insured, whichever is less. It ends after 60 days, or earlier when the application is decided, withdrawn, cancelled or expires.`;

const SECURE_DEATH = (extra: string) => `Death benefit:
- Life insured under 10 years old: premiums are refunded with interest at a rate BSP Life decides at the time.
- Age 10 or over, accidental death on or before maturity: sum insured plus declared bonus plus an additional $50,000, less ${extra}.
- Age 10 or over, death that is not an accident, sum insured of $1,000,000 or less, before the first policy anniversary: only a refund of premiums plus interest at a rate BSP Life decides.
- Same, on or after the first policy anniversary: sum insured plus declared bonus, less ${extra}.
- Age 10 or over, death that is not an accident, sum insured over $1,000,000, on or before maturity: sum insured plus declared bonus, less ${extra}.
Bereavement support (built in): 10% of the total applicable death benefit, to help with the funeral. Not for a life insured under 10 years old, or if claimed within one year of the policy starting.`;

const SECURE_APPLY = `To apply: fill in the form with a BSP Life Insurance Advisor; bring a copy of a valid ID card or passport, and proof of current residential address and occupation. Proof of source of funds is mandatory under the Financial Transactions Reporting Act 2004. BSP Life then advises whether cover will be provided, or whether more information or a medical examination is needed.`;

// Printed the same in the three health brochures.
const FAMILY = `Family rate rules: covers the Primary Insured and their legally married or de facto spouse, or a single parent or legal guardian, with up to 6 dependents. The single rate applies if the family rate would cost more. Rates for ages birth-13 and 14-18 are only for family cover. The 19-23 rates apply to family cover if the Primary Insured is under 19. With more than six children, the six youngest use the family rate and the older ones use the single rate for their age.`;

const HEALTH_AGES = `Who can join: Primary Insured and Insured Spouse aged 18 to 55. Dependents from birth to 17, or up to 23 if a full-time student.
When cover ends: Primary Insured and Insured Spouse on the policy anniversary after their 65th birthday. Dependents on the policy anniversary after their 18th birthday, or 24th birthday for a full-time student.`;

const HEALTH_OPTIONS = `Optional benefits (extra cost, can't be bought alone; choose only one of the two outpatient plans):
1. Outpatient Care Plus: $573.30 per insured per year. 30-day waiting period. You nominate a provider from BSP Health Care's preferred list and pay them a consultation fee of at least $2.50 per visit. Injections, intravenous drips and dressings: 100% back up to $200 a year per insured. On referral from your nominated provider: specialist consultation 100% back up to $500 a year, and diagnostic services 100% back up to $2,000 a year, per insured.
2. Premier Outpatient: $617.74 a year for a single, $1,851.76 a year for a family, per policy. 30-day waiting period. Can only be paid quarterly, half-yearly or yearly. Consultations with any BSP Health Care Approved Medical Provider and prescribed medicine from any Approved Pharmacy: up to $750 a year per policy, with a consultation fee of at least $2.50 per visit paid to the provider. Injections, intravenous drips and dressings: up to $1,000 a year per policy. On referral: specialist consultation 100% back up to $500 a year, and diagnostic services 100% back up to $2,000 a year, per insured.
3. Dental and Optical Care: $69.46 per insured per year. 9-month waiting period. Dental (fillings except gold, diagnostic services, dental maintenance): 80% back up to $250 a year per insured. Optical (optometrist, contact lenses, prescription lenses, frames): 80% back up to $250 a year per insured.
4. Allied Health Care: $46.31 per insured per year. 12-month waiting period. Acupuncturist, chiropractor, dietician, physiotherapist and speech therapist: 80% back up to $50 per visit and $400 a year per insured.`;

const HEALTH_NOTES = `Not covered (BSP Life says this list is not complete; the full one is in BSP Health Care's General Terms and Conditions): all existing medical conditions; all congenital conditions; conditions related to drug and alcohol abuse; conditions related to STIs, HIV infection and AIDS; air ambulance services.
Important: prior approval from BSP Health Care is required to use the hospitalisation benefits. Nothing is paid for conditions sustained during the relevant waiting period. Limits are yearly and per insured unless stated otherwise; "per policy" means the most a family or individual can claim. Treatment not available at an Approved Private Medical Facility is referred to the Local Public Hospital. Only for Fiji residents, including overseas expatriates with a work visa valid for at least 3 years. Dependents must be totally reliant on the Primary Insured, as a biological or adopted child or under legal guardianship, with proof. It is important to disclose any existing medical condition or symptom from before the policy starts. The issuer is BSP Health Care (Fiji) Limited. The information published is not a legally binding document.`;

const PRIVATE_COMMON = `prosthesis $1,000 a year per condition; prosthesis follow-up care $1,000 a year per condition; consultations before and after an operation; transport subsidy up to $150 per trip, 2 trips per hospital stay; ambulance costs reimbursed for hospitalisation or medical emergencies`;
const PUBLIC_COMMON = `single room if one is available; prosthesis $1,000 a year per condition; prosthesis follow-up care $1,000 a year per condition; consultations before and after an operation; cash allowance of $50 a day up to $1,000 per hospital stay, if the stay is more than 48 hours, claimed after discharge; ambulance costs reimbursed for hospitalisation or medical emergencies`;
const WAIT_90 = `Hospital waiting period: one-off 90 days from the start of cover. No waiting period for conditions arising from an accident. BSP Health Care pays the hospital directly or reimburses the cost.`;
const LOYALTY = `Loyalty benefits: funeral assistance of $2,500 per death of the Primary Insured or Insured Spouse, up to $5,000 per policy, after one year of continuous cover. Free medical check-up for the Primary Insured and Insured Spouse at an Approved Private Medical Facility after every two full years of continuous cover, once the third year's first instalment is paid.
Maternity: 80% of charged costs back, up to $3,500 a year per policy, at any registered public or private hospital in Fiji, Australia, New Zealand or India. 12-month waiting period from the start of cover.`;

const VHC_PRICES = `Main premium per year, from the rates on BSP Life's website (optional benefits cost extra; a live quote confirms the current price):
- Birth to 13: $346.60 single rate. 14-18: $377.54 single rate. (Both only as part of family cover.)
- 19-23: $377.92 single, $1,563.47 family.
- 24-28: $374.87 single, $1,557.53 family.
- 29-33: $397.46 single, $1,601.60 family.
- 34-38: $515.72 single, $1,832.20 family.
- 39 and over: the price goes up with age. Don't give a figure; send them to the quote tool or BSP Life.`;

const HEALTH_PAY = `How often you can pay: weekly, fortnightly, monthly, quarterly, six-monthly or yearly are the choices in BSP Life's online quote tool. (Premier Outpatient can only be paid quarterly, half-yearly or yearly.)`;

const FACTS: Record<string, string> = {
  'bula-secure': `Life insurance with one single premium, paid once before the policy starts. Pays cash back in the later years.
Term: 10 years. Sum insured: $20,000 to $2,000,000 (the maximum per life). Age: cover available from birth to age 60. Worldwide cover, 24/7.
No underwriting for sums insured of $1,000,000 or less per life insured.
Payouts: 20% of the sum insured in each of years 6, 7, 8 and 9, then 20% plus declared bonuses at maturity in year 10.
Bonuses: declared bonuses are added on a compounding basis. Policy debts are taken off all payments.
${INTERIM}
${SECURE_DEATH('survival benefits already paid, policy debts and any bereavement support paid')}
${SECURE_APPLY}
NOT STATED: the premium for any age or amount; bonus rates; what happens if you cancel early; exclusions.`,
  'bula-secure-plus': `Life insurance with one single premium, paid once before the policy starts. Pays everything at the end, with no cash back along the way.
Term: 10 years. Sum insured: $50,000 to $2,000,000 (the maximum per life). Age: cover available from birth to age 60. Worldwide cover, 24/7.
No underwriting for sums insured of $1,000,000 or less per life insured.
Payout at maturity: the sum insured plus accumulated bonuses. Bonuses are on a compounding basis.
Price example on BSP Life's website, for a 40-year-old female: $100,000 (100k) sum insured, premium of $76,000 (76k) paid once, and at maturity in the 10th year $100,000 plus an estimated $28,000 (28k) in bonuses. It is only an illustration: bonus rates are not guaranteed. Other ages and amounts have different prices.
Policy debts are taken off all payments.
${INTERIM}
${SECURE_DEATH('policy debts and any bereavement support paid')}
${SECURE_APPLY}
NOT STATED: the premium for other ages or amounts; bonus rates; what happens if you cancel early; exclusions.`,
  'bula-delite': `Life insurance with cash back every 3 years at lower premiums, compared with other BSP Life products that have a shorter premium payment term. BSP Life says it is more suited to job starters, low to middle income earners, and customers adding to an existing policy.
Terms: 15, 18, 21 or 24 years.
Payouts: 10% of the sum insured every 3 years, then the balance plus declared bonuses at the end. The final payment is 60% for the 15-year term (year 15), 50% for 18 years, 40% for 21 years and 30% for 24 years. The total is 100% of the sum insured, with bonuses (if declared) on top.
Bonuses are declared annually and added on a compounding basis. Worldwide cover. Policy debts are taken off all payments.
Spouse (legal or de facto) can be covered as second life insured with a term life rider, and with the accidental death rider.
War zone cover for members of the Fiji armed forces and Fiji Police Force on internationally sanctioned peacekeeping missions.
${INTERIM}
${TERMINAL} Not for a life insured under 10 years old, or an illness declared within two years of the benefit starting.
Bereavement support (built in): $3,000 or 10% of the death benefit, whichever is less, as an early part of the death benefit. Not for a life insured under 10 years old, or if claimed within three years of the benefit starting.
Death benefit: sum insured plus declared bonuses. If the life insured is under 10 years old: total premiums paid plus compound interest at a rate decided at the time.
${RIDERS}
To apply: fill in the form with a licensed insurance advisor; telling BSP Life material facts about health is very important. Bring a copy of a valid ID card or passport, proof of current residential address, occupation and source of income. More information or a medical examination may be required.
How often you can pay: BSP Life's website says its regular-premium life products can be paid weekly, fortnightly, monthly, quarterly, six-monthly or yearly.
NOT STATED: the premium for any age or amount; how many years premiums are paid; minimum or maximum sum insured; age limits to join; bonus rates; cash value; exclusions.`,
  'bula-scholar': `Life insurance and savings designed for periods of education, job search and higher education.
Terms: 15, 20 or 25 years. Premiums are paid for 10 years only.
Payouts: 20% of the sum insured every year in the last 5 years, on policy anniversary dates. The bonus is paid with the last payment, or on death.
Death benefit: the full sum insured plus bonuses, less debt.
${TERMINAL}
${INTERIM}
Cash value: builds up if the policy stays in force for 2 consecutive years and 2 years of premiums are fully paid.
${RIDERS}
${CHANNELS}
How often you can pay: lump sum; yearly, half-yearly or quarterly; monthly or fortnightly.
${MEDICALS}
NOT STATED: the premium for any age or amount; minimum or maximum sum insured; age limits to join; bonus rates; how much the cash value is; exclusions.`,
  'bula-prime': `Life insurance and savings, designed with retirement and other life goals in mind.
Terms: 15, 20 or 25 years. Premiums are paid for the first 10 years only, whatever the term. Bula Prime premiums are fixed and do not increase each year.
Payouts: 20% of the sum insured in each of the last four years before maturity, then 20% plus declared bonuses at the end. For a 15-year term that is years 11, 12, 13, 14 and 15; for 20 years, years 16 to 20; for 25 years, years 21 to 25. BSP Life calls this an illustration only.
Annual bonuses on a compounding basis. BSP Life says the longer the term, the more bonuses build up.
Death: guaranteed payout of 100% of the sum insured plus declared bonuses. Policy arrears are taken off all payments.
Age to join: from 17, up to 59 for the 15-year term, 54 for 20 years and 49 for 25 years. Cover is available up to age 74. Worldwide, 24/7.
Spouse (legal or de facto) can be second life insured with a Term Life rider and/or Accidental Death Benefit rider. BSP Life's example: a 30-year-old female can be added for an extra $100,000 of Term Life cover for less than $6 per week.
${TERMINAL}
${INTERIM}
Cash value: builds up if the policy stays in force for two consecutive years and two years of premiums are fully paid.
${RIDERS}
Premiums depend on your age, the term and the underwriting result. Rider premiums are paid over the benefit term you choose. Certain riders can be level (the premium stays the same and the rider's sum insured reduces each policy anniversary) or stepped (the premium can increase each anniversary and the rider's sum insured stays the same).
${CHANNELS}
How often you can pay: lump sum of the full 10 years in one payment (if death occurs before the 10th year, premiums paid in advance are refunded); yearly, half-yearly or quarterly; monthly, semi-monthly, fortnightly or weekly.
${MEDICALS}
NOT STATED: the main premium for any age or amount; minimum or maximum sum insured; bonus rates; how much the cash value is; exclusions.`,
  'bula-elite': `Life insurance with cash back every 3 years and the full sum insured at the end.
Terms: 15, 21 or 25 years. Premiums for the base cover are fixed and only paid over the first 10 years, whatever the term.
Payouts: 10% of the base sum insured every 3 years, then 100% of the base sum insured plus declared bonuses at the end. Example table (an illustration only), before bonuses: 15 years, 10% in years 3, 6, 9 and 12 and 100% in year 15, total 140%. 21 years, 10% in years 3, 6, 9, 12, 15 and 18 and 100% in year 21, total 160%. 25 years, 10% in years 3, 6, 9, 12, 15, 18 and 21 and 100% in year 25, total 170%.
Death: guaranteed 100% of the base sum insured plus declared bonuses. If total premiums less earlier cash payouts are more than the sum insured, then total premiums less earlier payouts, plus declared bonuses, is paid instead.
Bonuses are declared annually and added on a compounding basis. Worldwide cover, 24 hours a day. Policy debts are taken off all payments.
Spouse (legal or de facto) can be second life insured with a term life rider, and with the accidental death rider.
${TERMINAL}
${INTERIM}
Cash value: builds up if the policy stays in force for 3 consecutive years and 3 years of premiums are fully paid.
${RIDERS}
Premiums depend on your age, the term and the underwriting result. Rider premiums are paid over the benefit term you choose. Certain riders can be level (the premium stays the same and the rider's sum insured reduces each policy anniversary) or stepped (the premium can increase each anniversary and the rider's sum insured stays the same).
${CHANNELS}
How often you can pay: lump sum; yearly, half-yearly or quarterly; monthly or fortnightly.
${MEDICALS}
NOT STATED: the premium for any age or amount; minimum or maximum sum insured; age limits to join; bonus rates; how much the cash value is; exclusions.`,
  'bula-saver-flexi': `A savings plan with life insurance, with a term you choose to suit your needs. The shortest term is 10 years. The oldest age to join is 65 next birthday.
Premiums for the base cover are fixed and paid over the whole policy term.
At maturity: guaranteed payment of the sum insured plus accrued bonuses, less any policy debts.
Death benefit: the beneficiaries receive the sum insured plus accrued bonuses, less any policy debts.
${TERMINAL}
${INTERIM}
Cash value: builds up if the policy stays in force for 3 consecutive years and 3 years of premiums are fully paid.
${RIDERS}
Premiums depend on your age, the term and the underwriting result. Rider premiums stay the same through the term (level premium), and the rider's sum insured reduces on each policy anniversary.
${CHANNELS}
How often you can pay: lump sum; yearly, half-yearly or quarterly; monthly or fortnightly.
${MEDICALS}
NOT STATED: the longest term; the premium for any age or amount; minimum or maximum sum insured; youngest age to join; bonus rates; how much the cash value is; exclusions.`,
  'value-health-care': `Health insurance for individuals, families and group schemes. BSP Life describes it as medical insurance at affordable rates.
${HEALTH_AGES}
${WAIT_90}
${VHC_PRICES}
${HEALTH_PAY}
Approved Private Medical Facility: $20,000 limit per condition per year. Includes day care, hospitalisation and surgery at charged costs under the facility's schedule of fees; ${PRIVATE_COMMON}; 24-hour admission coverage, which covers the admission deposit up to $750 per admission.
Any Local Public Hospital: $20,000 limit per condition per year. Includes ${PUBLIC_COMMON}.
Specialised treatment by BSP Health Care's preferred provider: combined limit of $150,000 per condition. In Fiji if available; if not, in India; if not available in Fiji and you are not in a condition to travel to India, in New Zealand or Australia. Covers treatment, travel, meals and accommodation, and if medically necessary the same for an accompanying person and medical attendant.
Loyalty benefit: funeral assistance of $1,500 per death of the Primary Insured or Insured Spouse, up to $3,000 per policy, after one year of continuous cover.
${FAMILY}
${HEALTH_OPTIONS}
${HEALTH_NOTES}
NOT STATED: the current main premium for age 39 and over; any maternity benefit; any free medical check-up; choosing your own overseas provider.`,
  'premier-care': `Health insurance for individuals, families and group schemes, for hospital treatment in Fiji and overseas.
${HEALTH_AGES}
${WAIT_90}
Approved Private Medical Facility: $120,000 limit per condition per year. Includes day care, hospitalisation and surgery at charged costs under the facility's schedule of fees; ${PRIVATE_COMMON}.
Any Local Public Hospital: $10,000 limit per condition per year. Includes ${PUBLIC_COMMON}.
Specialised treatment by BSP Health Care's preferred provider: combined limit of $300,000 per condition. In Fiji if available; if not, in India; if not available in Fiji and you are not in a condition to travel to India, in New Zealand or Australia. Covers treatment, travel, meals and accommodation, and if medically necessary the same for an accompanying person and medical attendant.
If treatment is available in Fiji but you prefer BSP Health Care's provider in India: 60% of charged costs back, up to $100,000 per condition, treatment costs only.
${LOYALTY}
${FAMILY}
${HEALTH_OPTIONS}
A family member can't have more benefits than the Primary Insured.
${HEALTH_NOTES}
${HEALTH_PAY}
NOT STATED: the main premium for any age.`,
  'premier-plus': `BSP Health Care's top health plan, for individuals, families and group schemes, for hospital treatment in Fiji and overseas.
${HEALTH_AGES}
${WAIT_90}
Approved Private Medical Facility: $120,000 limit per condition per year. Includes day care, hospitalisation and surgery at charged costs under the facility's schedule of fees; ${PRIVATE_COMMON}.
Any Local Public Hospital: $10,000 limit per condition per year. Includes ${PUBLIC_COMMON}.
Specialised treatment by BSP Health Care's preferred provider: combined limit of $300,000 per condition. In Fiji if available; if not, in New Zealand, Australia or India. Covers treatment, travel, meals and accommodation, and if medically necessary the same for an accompanying person and medical attendant.
Specialised treatment by your own provider in New Zealand, Australia or India: if the treatment is available in Fiji, 60% of charged costs back up to $100,000 per condition, treatment costs only. If it is not available in Fiji, 80% of charged costs back up to $150,000 per condition, including travel, meals and accommodation, and if medically necessary the same for an accompanying person and medical attendant.
${LOYALTY}
${FAMILY}
${HEALTH_OPTIONS}
A family member can't have more benefits than the Primary Insured.
${HEALTH_NOTES}
${HEALTH_PAY}
NOT STATED: the main premium for any age.`,
};

/** Everything Loma may use, one <product> per product. */
export const INSURANCE_FACTS: string = BROCHURES
  .map((b) => `<product id="${b.id}" name="${b.name}" type="${b.kind} insurance" edition="${b.edition}">\n${FACTS[b.id]}\n</product>`)
  .join('\n\n');
