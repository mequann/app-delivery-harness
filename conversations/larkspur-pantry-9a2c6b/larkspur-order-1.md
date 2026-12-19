# Discovery for order larkspur-order-1 (Larkspur Pantry)

Run: 01a28deb-c72a-7406-bd77-d0a4cb890de4

Request: Customers write to us to skip, pause, cancel, change addresses, swap meals and complain about missing or spoiled items. Build a box desk that handles these tickets end to end in our systems and keeps the kitchen and accounts right. Talk to the team.

People: Róisín · Customer care lead (roisin, customer-care-lead); Declan · Kitchen operations (declan, kitchen-operations); Aoife · Accounts (aoife, accounts); Tomás · Office accounts (tomas, account-manager)

## Q1 to Róisín · Customer care lead (goal, asked by template)

**Q:** What should this software achieve for you, and how will you measure whether it works?

**A:** We want every customer sorted the same day. Ask me about anything specific.

## Q2 to Róisín · Customer care lead (rules, asked by template)

**Q:** What rules must it always follow in your area? Please give each rule with its exact numbers, limits, dates and exceptions.

**A:** We want every customer sorted the same day. Ask me about anything specific.

## Q3 to Róisín · Customer care lead (escalation, asked by template)

**Q:** Which cases should always go to a person instead of being decided by the software?

**A:** We want every customer sorted the same day. Ask me about anything specific.

## Q4 to Declan · Kitchen operations (goal, asked by template)

**Q:** What should this software achieve for you, and how will you measure whether it works?

**A:** Ask me about the kitchen, cutoffs or what goes in a box.

## Q5 to Declan · Kitchen operations (rules, asked by template)

**Q:** What rules must it always follow in your area? Please give each rule with its exact numbers, limits, dates and exceptions.

**A:** Ask me about the kitchen, cutoffs or what goes in a box.

## Q6 to Declan · Kitchen operations (escalation, asked by template)

**Q:** Which cases should always go to a person instead of being decided by the software?

**A:** Ask me about the kitchen, cutoffs or what goes in a box.

## Q7 to Aoife · Accounts (goal, asked by template)

**Q:** What should this software achieve for you, and how will you measure whether it works?

**A:** Ask me about refunds, credits or invoices.

## Q8 to Aoife · Accounts (rules, asked by template)

**Q:** What rules must it always follow in your area? Please give each rule with its exact numbers, limits, dates and exceptions.

**A:** Ask me about refunds, credits or invoices.

## Q9 to Aoife · Accounts (escalation, asked by template)

**Q:** Which cases should always go to a person instead of being decided by the software?

**A:** Ask me about refunds, credits or invoices.

## Q10 to Tomás · Office accounts (goal, asked by template)

**Q:** What should this software achieve for you, and how will you measure whether it works?

**A:** I look after our office customers. What would you like to know?

## Q11 to Tomás · Office accounts (rules, asked by template)

**Q:** What rules must it always follow in your area? Please give each rule with its exact numbers, limits, dates and exceptions.

**A:** At 09:00: Subscription numbers grew again after the spring menu went out.

## Q12 to Tomás · Office accounts (escalation, asked by template)

**Q:** Which cases should always go to a person instead of being decided by the software?

**A:** I look after our office customers. What would you like to know?

## Q13 to Róisín · Customer care lead (round 1: Approval thresholds and limits were never given; answers were generic., asked by model)

**Q:** Which requests can you approve yourself, and what is the exact limit for each (credit amount, number of skips, days paused)? Who approves anything above those limits?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q14 to Róisín · Customer care lead (round 1: Human-handoff cases are still unclear after a non-specific answer., asked by model)

**Q:** Which ticket types must always go to a person, whatever the amount or customer history? Please list them and name the exceptions.

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q15 to Declan · Kitchen operations (round 1: Kitchen cutoffs need exact times; the earlier answer deflected., asked by model)

**Q:** What is the exact cutoff day and time for skips, pauses, cancellations and meal swaps before each delivery? What happens to a request made after it?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q16 to Declan · Kitchen operations (round 1: Scheduled work and its timing conflicts are not yet covered., asked by model)

**Q:** Which scheduled kitchen jobs run (box lists, menu locks, packing sheets), at what times, and what happens to a customer change made after a job has run?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q17 to Aoife · Accounts (round 1: Refund and credit rules lack exact numbers and approvers., asked by model)

**Q:** Which refunds or credits are automatic and which need sign-off? Give the amount caps and the timeframe for each, and who signs off.

**A:** Refunds of €300.00 or more need my approval in #accounts before money moves.

## Q18 to Aoife · Accounts (round 1: Billing schedule and cutoff conflicts with changes are unknown., asked by model)

**Q:** When does each billing run charge or invoice customers? How are skips or pauses handled if they are requested after that run has started?

**A:** Ask me about refunds, credits or invoices.

## Q19 to Tomás · Office accounts (round 1: Tomás's answers went off-topic; office-specific rules remain unknown., asked by model)

**Q:** Which rules for office accounts differ from home subscriptions (address changes, meal swaps, pauses, invoicing)? Give exact numbers, dates and exceptions for each.

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q20 to Tomás · Office accounts (round 1: Recent changes and duplicate or outage sources are still missing., asked by model)

**Q:** What changed in subscriptions or the spring menu, and on what date? Did this cause duplicate tickets, missing items or outages for office accounts?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q21 to Róisín · Customer care lead (round 2: Earlier answer was vague; approval limits are needed exactly., asked by model)

**Q:** For skips, pauses and address changes, what exact limits can you approve yourself (number of skips, days paused, credit amount)? Who approves anything above each limit?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q22 to Róisín · Customer care lead (round 2: Human-handoff rules were not stated; exceptions are missing., asked by model)

**Q:** List every ticket type that must always go to a person, whatever the amount or history. Name each exception to those rules, with the exact customer or order conditions.

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q23 to Declan · Kitchen operations (round 2: Last answer repeated cutoffs and skipped scheduled jobs entirely., asked by model)

**Q:** Which scheduled kitchen jobs run (box lists, menu locks, packing sheets), at what exact times? If a customer change arrives after a job has run, what happens to that box?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q24 to Aoife · Accounts (round 2: Billing run timing and mid-run changes were not answered., asked by model)

**Q:** What time does each billing run charge or invoice customers? If a skip or pause arrives after a run has started, is the customer charged, credited, or invoiced, and when?

**A:** At 09:00: Refunds and store credit both went up this month in the accounts.

## Q25 to Aoife · Accounts (round 2: Only the €300 approval threshold was given; automatic limits are missing., asked by model)

**Q:** Which refunds or credits under €300 are automatic? State the cap for each type, the timeframe, and whether any still need a sign-off.

**A:** Refunds of €300.00 or more need my approval in #accounts before money moves.

## Q26 to Tomás · Office accounts (round 2: Last answer was about the menu, not office rules; numbers are missing., asked by model)

**Q:** For office accounts, what are the exact rules for pauses, meal swaps and address changes? Give the notice days, limits and any exceptions for each.

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q27 to Róisín · Customer care lead (round 2: Complaint handling and duplicate detection were not covered at all., asked by model)

**Q:** For missing or spoiled item complaints, what evidence do you require, and what is the remedy and its limit? How do you catch duplicate tickets from the same delivery problem?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q28 to Tomás · Office accounts (round 2: Last answer ignored the date and outage question; timing matters for diagnosis., asked by model)

**Q:** Give the exact date the spring menu and subscription change went live. Did it cause duplicate tickets, missing items or outages for office accounts? Name the dates.

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q29 to Róisín · Customer care lead (round 3: Earlier answers gave no numbers; approval limits are needed to build rules., asked by model)

**Q:** What exact skip, pause and credit limits can you approve yourself (number of skips, days paused, € credit)? Who approves anything above each limit, and by when?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q30 to Róisín · Customer care lead (round 3: Complaint evidence and remedy caps are unstated and drive automated decisions., asked by model)

**Q:** For missing or spoiled item complaints, what evidence do you require before acting, and what is the maximum remedy (refund, credit, replacement) for each?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q31 to Róisín · Customer care lead (round 3: The 'always a person' list and its exceptions were never answered., asked by model)

**Q:** Which ticket types must always go to a person, whatever the amount or history? List each, and name the exact customer or order conditions that override that rule.

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q32 to Róisín · Customer care lead (round 3: Merge-on-duplicate is stated, but the detection rule is not., asked by model)

**Q:** How do you spot a duplicate complaint: matching order ID, delivery date, or same customer within how many hours? Which system field do you check?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q33 to Aoife · Accounts (round 3: Billing run times and late-change handling were not answered with times., asked by model)

**Q:** What time does each billing run charge or invoice customers? If a skip or pause arrives after that run starts, is the customer charged, credited, or invoiced, and when?

**A:** At 09:00: Refunds and store credit both went up this month in the accounts.

## Q34 to Aoife · Accounts (round 3: The automatic-versus-approval split under €300 remains unclear., asked by model)

**Q:** Which refunds or store credits under €300 are automatic? Give the cap and timeframe for each type, and say whether any still need sign-off below €300.

**A:** Refunds of €300.00 or more need my approval in #accounts before money moves.

## Q35 to Tomás · Office accounts (round 3: Office rules differ from home subscriptions; no numbers were given., asked by model)

**Q:** For office accounts, what are the exact notice days and limits for pauses, meal swaps and address changes? Name any exceptions, such as dates or order sizes.

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q36 to Declan · Kitchen operations (round 3: Job times and post-run change handling were only partly answered., asked by model)

**Q:** What exact times do the box list, menu lock and packing sheet jobs run? For each job, what happens to a customer change made just after it has run?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q37 to Róisín · Customer care lead (round 4: Approval limits still unanswered after repeated off-topic replies., asked by model)

**Q:** What exact maximums can you approve alone: number of skips, days paused, and € credit? Who approves above each limit, and by what time?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q38 to Róisín · Customer care lead (round 4: Human-handoff rules remain undefined; prior answers were generic., asked by model)

**Q:** Which ticket types must always go to a person, whatever the amount or history? Name each exception and its exact customer or order condition.

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q39 to Róisín · Customer care lead (round 4: Evidence rules and remedy limits were never stated., asked by model)

**Q:** For missing or spoiled complaints, what evidence do you require, and what is the maximum refund, credit or replacement you can give alone?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q40 to Róisín · Customer care lead (round 4: Duplicate-matching rule is unspecified; the answer needs a field and window., asked by model)

**Q:** How do you detect a duplicate complaint: same order ID, same delivery date, or same customer within how many hours? Which system field do you check?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q41 to Aoife · Accounts (round 4: Billing run timing and late-change treatment remain unknown., asked by model)

**Q:** What time does each billing run start? If a skip or pause arrives after it starts, is the customer charged, credited or invoiced, and when?

**A:** At 09:00: Refunds and store credit both went up this month in the accounts.

## Q42 to Aoife · Accounts (round 4: Only the €300 threshold is known; automatic caps are missing., asked by model)

**Q:** Which refund or credit types are automatic below €300? Give the cap and timeframe for each, and say which still need sign-off.

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q43 to Tomás · Office accounts (round 4: Office rules have no numbers yet; answers deflected to approval., asked by model)

**Q:** What exact notice days and limits apply to office pauses, meal swaps and address changes? List exceptions such as order size or dates.

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q44 to Declan · Kitchen operations (round 4: Job times are unconfirmed; the reply only restated cutoffs., asked by model)

**Q:** What exact times do the box list, menu lock and packing sheet jobs run? For each, does a change made just after it route to next week or the kitchen?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q45 to Aoife · Accounts (round 5: Billing run timing was never answered; it determines late-skip charges., asked by model)

**Q:** What exact time does each billing run start? If a skip or pause arrives after it starts, is the customer charged, credited or invoiced, and when?

**A:** At 09:00: Refunds and store credit both went up this month in the accounts.

## Q46 to Aoife · Accounts (round 5: Automatic limits below €300 are missing; approval logic depends on them., asked by model)

**Q:** List each refund or store credit under €300 that is automatic: the cap, the timeframe, and whether it still needs your sign-off.

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q47 to Róisín · Customer care lead (round 5: Answers so far describe ticket volume, not the numeric limits., asked by model)

**Q:** What is the maximum number of skips, paused days, and € credit you can approve alone? Who approves above each limit, and by what time?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q48 to Róisín · Customer care lead (round 5: Complaint remedy caps are missing; Aoife's rules cover only part of it., asked by model)

**Q:** Beyond missing-item refunds and photo-backed spoiled credits, what is the most you can give alone per order, and who approves anything above that?

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q49 to Róisín · Customer care lead (round 5: The duplicate-detection rule is unknown, so double refunds cannot be prevented., asked by model)

**Q:** Which field do you match to merge duplicate complaints: order ID, delivery date, or customer, and within how many hours of each other?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q50 to Tomás · Office accounts (round 5: The change date and outage impact on office accounts were never given., asked by model)

**Q:** What exact date did the spring menu and subscription change go live? Which office accounts had missing items or duplicate tickets after that date?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q51 to Tomás · Office accounts (round 5: Office notice and limit rules were deflected to approval, not stated., asked by model)

**Q:** For office pauses, meal swaps and address changes, what notice days and order-size limits apply, and which exceptions override them?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q52 to Declan · Kitchen operations (round 5: Job times are missing; the cutoff answer does not cover post-job changes., asked by model)

**Q:** What exact times do the box list, menu lock and packing sheet jobs run? For each, what happens to a change made just after it has run?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q53 to Róisín · Customer care lead (round 6: Approval limits were never answered; the reply was generic., asked by model)

**Q:** What is the maximum number of skips, paused days and € credit you can approve alone per customer? Give exact numbers, and say who approves above each limit and by what time.

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q54 to Róisín · Customer care lead (round 6: Duplicate-detection rule still lacks a field and a time window., asked by model)

**Q:** Which field do you match to detect duplicate complaints: order ID, delivery date, or customer? Within how many hours of each other must two tickets be?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q55 to Róisín · Customer care lead (round 6: Human-handoff list and its exceptions remain unspecified., asked by model)

**Q:** Name each ticket type that must always go to a person, such as allergies or legal threats. For each, state any customer or order condition that overrides it.

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q56 to Declan · Kitchen operations (round 6: Job times are missing; the cutoff answer repeats without them., asked by model)

**Q:** What exact clock times do the box list, menu lock and packing sheet jobs run? For each job, if a change lands just after it, does the box move to next week or the kitchen?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.
