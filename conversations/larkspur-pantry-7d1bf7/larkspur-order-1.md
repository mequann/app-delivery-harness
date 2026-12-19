# Discovery for order larkspur-order-1 (Larkspur Pantry)

Run: 01a28da6-39de-70b0-99b6-34318bed74b7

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

## Q13 to Róisín · Customer care lead (round 1: Human handoff boundaries were answered vaguely; exact triggers are needed., asked by model)

**Q:** Which requests must go to a person before anything changes, such as complaints, allergies, or refunds above a set amount? Give the exact triggers.

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q14 to Declan · Kitchen operations (round 1: Cutoffs determine which box a change affects; no numbers given yet., asked by model)

**Q:** What is the exact daily cutoff for skip, pause, cancel, and swap requests for each delivery day, and what happens to requests after it?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q15 to Declan · Kitchen operations (round 1: Scheduled work collides with tickets; not yet covered., asked by model)

**Q:** Which scheduled jobs run (menu lock, packing lists, supplier orders), at what times, and which customer changes do they block?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q16 to Aoife · Accounts (round 1: Approval limits are unspecified and govern autonomous actions., asked by model)

**Q:** What refund or credit amount can be approved automatically, and who must approve anything above it? Give the exact figure.

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q17 to Aoife · Accounts (round 1: Duplicate handling affects accounts; no rules provided., asked by model)

**Q:** How often do duplicate charges or double credits happen, and what is the exact steps to reverse one?

**A:** At 09:00: Refunds and store credit both went up this month in the accounts.

## Q18 to Tomás · Office accounts (round 1: Earlier answer was off-topic; office account rules still missing., asked by model)

**Q:** For office accounts, how do pause, cancel, and address changes differ from consumer boxes? List the exact rules and notice periods.

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q19 to Róisín · Customer care lead (round 1: Recent changes often invalidate old rules; none reported., asked by model)

**Q:** What changed in skip, cancel, or complaint handling in the last three months, and on what date did each change take effect?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q20 to Róisín · Customer care lead (round 1: Outage and duplicate detection needs a defined signal and owner., asked by model)

**Q:** How do you spot missing or spoiled item waves or repeated tickets from one cause, and who is told when that happens?

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q21 to Aoife · Accounts (round 2: Figure never given; approval threshold is needed for automation., asked by model)

**Q:** What exact refund or credit amount can be auto-approved, and who must approve anything above it?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q22 to Aoife · Accounts (round 2: Last answer described trends, not reversal steps or owners., asked by model)

**Q:** What are the exact steps to reverse a duplicate charge or double credit, and in which system?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q23 to Declan · Kitchen operations (round 2: Previous answer repeated cutoffs; job times and blocks are missing., asked by model)

**Q:** List each scheduled job (menu lock, packing lists, supplier orders) with its exact run time and which changes it blocks.

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q24 to Declan · Kitchen operations (round 2: Allergy handling is a mandatory human-handoff rule, still unanswered., asked by model)

**Q:** Which allergy or dietary words or flags must go straight to a person, and what must kitchen confirm before replying?

**A:** Never swap a meal into one that contains an allergen the subscription declares. If the only swap would, refuse the swap and tell the customer.

## Q25 to Róisín · Customer care lead (round 2: Handoff triggers were not stated with exact values., asked by model)

**Q:** What exact triggers send a ticket to a person: complaint keywords, refund amount limit, or repeat-contact count?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q26 to Róisín · Customer care lead (round 2: Recent changes are needed to avoid encoding outdated rules., asked by model)

**Q:** Which skip, cancel, or complaint rules changed in the last three months, and what was the exact effective date of each?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q27 to Róisín · Customer care lead (round 2: Wave detection threshold and alert recipients are still unknown., asked by model)

**Q:** What count or time window of similar tickets signals a missing or spoiled wave, and who is told?

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q28 to Tomás · Office accounts (round 2: Office notice periods and approvers were only partly answered., asked by model)

**Q:** For office- accounts, what notice period applies to pause, cancel, and address changes, and who approves each?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q29 to Róisín · Customer care lead (round 3: Triggers were never given; her answers were generic., asked by model)

**Q:** Which exact words in a customer message send the ticket to a person, and how many repeat contacts on one order trigger that?

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q30 to Róisín · Customer care lead (round 3: Wave threshold and escalation path are missing; 'Sunday evenings' is not a rule., asked by model)

**Q:** How many similar missing or spoiled tickets within what time window count as a wave, and who is told, by which channel?

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q31 to Róisín · Customer care lead (round 3: Recent changes were not answered; she repeated a generic line., asked by model)

**Q:** Which skip, pause, cancel or complaint rules changed in the last three months? Give each change and its exact effective date.

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q32 to Róisín · Customer care lead (round 3: Message wording and required phrasing are unknown; needed to write replies., asked by model)

**Q:** What exact wording must replies use for the cutoff, refused swaps, and photo requests for spoiled items?

**A:** We want every customer sorted the same day. Ask me about anything specific.

## Q33 to Declan · Kitchen operations (round 3: Scheduled jobs and their blocked actions still lack times; the answer repeated the cutoffs., asked by model)

**Q:** What are the exact run times of the menu lock, packing lists and supplier orders, and which customer changes does each block?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q34 to Declan · Kitchen operations (round 3: Only the swap rule was given; flag words and kitchen check are missing., asked by model)

**Q:** Which allergy or dietary words must go straight to a person, and what must kitchen confirm before anyone replies?

**A:** Never swap a meal into one that contains an allergen the subscription declares. If the only swap would, refuse the swap and tell the customer.

## Q35 to Aoife · Accounts (round 3: Reversal steps and frequency were not answered; she described refund volume., asked by model)

**Q:** What are the exact steps and system used to reverse a duplicate charge or double store credit, and how often does this happen?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q36 to Tomás · Office accounts (round 3: Office notice periods are missing; his answer was off-topic and approval timing is unclear., asked by model)

**Q:** For office- accounts, what is the exact notice period for pause, cancel and address changes, and does your approval in #office-orders have a time limit?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q37 to Declan · Kitchen operations (round 4: Only packing cutoffs were given; scheduled job times are missing., asked by model)

**Q:** What exact times do the menu lock, packing lists and supplier orders run, and which customer changes does each one block?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q38 to Aoife · Accounts (round 4: Reversal steps and frequency were never answered; the question was dodged., asked by model)

**Q:** What are the exact steps to reverse a duplicate charge or double store credit, which system do you use, and how many occur per month?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q39 to Róisín · Customer care lead (round 4: Triggers were answered vaguely; no keywords or amount limit given., asked by model)

**Q:** What exact complaint keywords send a ticket to a person, and above what refund amount must a person approve?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q40 to Róisín · Customer care lead (round 4: Wave threshold, window and alert channel remain unspecified., asked by model)

**Q:** How many similar missing or spoiled tickets within what time window count as a wave, and who is alerted, by which channel?

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q41 to Tomás · Office accounts (round 4: Office notice period and approval time limit were not answered., asked by model)

**Q:** What is the exact notice period for office pause, cancel and address changes, and does #office-orders approval expire after a set time?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q42 to Declan · Kitchen operations (round 4: Only the swap refusal rule was given, not the trigger word list., asked by model)

**Q:** List every allergen or dietary word that must go straight to a person, and what kitchen must confirm before replying.

**A:** Never swap a meal into one that contains an allergen the subscription declares. If the only swap would, refuse the swap and tell the customer.

## Q43 to Róisín · Customer care lead (round 4: Recent rule changes with effective dates were repeatedly deflected., asked by model)

**Q:** Which skip, pause, cancel or complaint rules changed in the last three months, and what is each exact effective date?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q44 to Róisín · Customer care lead (round 4: Customer-facing reply wording is needed to build the message templates., asked by model)

**Q:** What exact wording must replies use for the packing cutoff, refused allergen swaps, and photo requests for spoiled items?

**A:** We want every customer sorted the same day. Ask me about anything specific.

## Q45 to Declan · Kitchen operations (round 5: Cutoffs given, but job run times and blocked changes are missing., asked by model)

**Q:** List every scheduled job (menu lock, packing lists, supplier orders) with its exact run time in Irish time, and name each customer change it blocks.

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q46 to Declan · Kitchen operations (round 5: Only the swap rule was given; no word list or confirmation steps., asked by model)

**Q:** List each allergen or dietary word or flag that must go straight to a person. For each, what exactly must kitchen confirm before anyone replies?

**A:** Never swap a meal into one that contains an allergen the subscription declares. If the only swap would, refuse the swap and tell the customer.

## Q47 to Aoife · Accounts (round 5: Reversal steps and frequency were never answered; prior replies were off-topic., asked by model)

**Q:** Which system holds duplicate charges and double credits? Give the exact reversal steps, who signs off, and the monthly count for the last three months.

**A:** At 09:00: Refunds and store credit both went up this month in the accounts.

## Q48 to Aoife · Accounts (round 5: No approval threshold was stated; the price rule has no limit., asked by model)

**Q:** Above what exact refund or credit amount must someone approve, and who approves? Do refunds at the meal's price have any cap?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q49 to Tomás · Office accounts (round 5: Office notice period and approval expiry were never given as numbers., asked by model)

**Q:** What is the exact notice period, in days or hours, for office pause, cancel and address changes? Does your #office-orders approval expire, and after how long?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q50 to Róisín · Customer care lead (round 5: Complaint keywords and repeat-contact count are still unspecified., asked by model)

**Q:** Which exact words or phrases in a customer message send the ticket to a person? How many repeat contacts on one order trigger that handoff?

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q51 to Róisín · Customer care lead (round 5: Wave threshold, window and alert channel were never stated., asked by model)

**Q:** How many similar missing or spoiled tickets within how many hours make a wave? Who is alerted, and through which channel?

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q52 to Róisín · Customer care lead (round 5: Recent rule changes and dates were never answered; the 48-hour page is stale., asked by model)

**Q:** List each skip, pause, cancel or complaint rule changed in the last three months, with its exact effective date and what it replaced.

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q53 to Declan · Kitchen operations (round 6: Run times and blocked changes were never given, only packing cutoffs., asked by model)

**Q:** List each scheduled job (menu lock, packing lists, supplier orders) with its exact Irish-time run time, and name each customer change it blocks.

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q54 to Róisín · Customer care lead (round 6: Wave threshold and alert route are still unspecified; answers were vague., asked by model)

**Q:** How many similar missing or spoiled tickets within how many hours make a wave, and who is alerted by which channel?

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q55 to Aoife · Accounts (round 6: Reversal path, approver and monthly frequency remain unknown., asked by model)

**Q:** Which system holds duplicate charges and double store credits, what are the exact reversal steps, who signs off, and how many occurred in each of the last three months?

**A:** At 09:00: Refunds and store credit both went up this month in the accounts.

## Q56 to Tomás · Office accounts (round 6: Office notice period and approval expiry were asked twice without an answer., asked by model)

**Q:** What is the exact notice period in days or hours for office pause, cancel and address changes, and does #office-orders approval expire after a set time?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.
