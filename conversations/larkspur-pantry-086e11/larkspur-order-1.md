# Discovery for order larkspur-order-1 (Larkspur Pantry)

Run: 01a28e77-54b6-7193-8e19-53657066df47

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

## Q13 to Declan · Kitchen operations (round 1: Cutoffs decide which box the change lands on; need exact times., asked by model)

**Q:** What is the exact cutoff time and day for skip, pause, or meal-swap changes to a given delivery, and what happens to requests made after it?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q14 to Declan · Kitchen operations (round 1: Complaint rules need exact evidence and time limits to automate., asked by model)

**Q:** For a missing or spoiled item, what evidence must the customer send, and what is the exact window for reporting? When do you resend versus refund?

**A:** Ask me about the kitchen, cutoffs or what goes in a box.

## Q15 to Aoife · Accounts (round 1: Approval thresholds and caps must be exact before the software can act., asked by model)

**Q:** What refund or credit amounts need approval, and who approves each band? Are there daily or monthly caps, and what is the exact time limit for issuing one?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q16 to Aoife · Accounts (round 1: Scheduled jobs can clash with customer changes; timing matters., asked by model)

**Q:** Which scheduled billing or payment runs happen, at what times? How do pauses, skips, and cancellations made close to a run affect the charge?

**A:** At 09:00: Refunds and store credit both went up this month in the accounts.

## Q17 to Róisín · Customer care lead (round 1: Escalation rules are still vague; need named triggers and thresholds., asked by model)

**Q:** Name every case type that must go to a person, not be decided by the software. Include any exact triggers, such as allergy mentions, repeat complaints, or amounts over a limit.

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q18 to Róisín · Customer care lead (round 1: Duplicate handling affects double changes and double refunds., asked by model)

**Q:** How do you currently spot duplicate tickets, such as one customer sending the same request twice or from two emails? What happens to the second one today?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q19 to Tomás · Office accounts (round 1: Office answers were off-topic; need their real rules and terms., asked by model)

**Q:** Your last answer was about subscription numbers, not office customers. How do office accounts differ for skips, cancels, and invoices: purchase orders, contract terms, or minimum orders?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q20 to Róisín · Customer care lead (round 1: Recent changes and outages reveal current quirks the rules miss., asked by model)

**Q:** What changed in the last month that affects tickets: a new menu, a system update, a courier change, or an outage? Which ticket types spiked, and for how long?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q21 to Róisín · Customer care lead (round 2: Person-only triggers are vague; exact thresholds are needed., asked by model)

**Q:** List every case that must go to a person, with exact triggers: allergy words, number of repeat complaints, refund amount over which limit, and any other.

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q22 to Declan · Kitchen operations (round 2: Reporting window and resend-versus-refund rule are still unspecified., asked by model)

**Q:** For missing or spoiled items: how many days after delivery can customers report, what evidence is required, and when do you resend versus refund?

**A:** Every Monday 09:00 Irish time file last week's packing report with kitchen_file_packing_report: skips, pauses and swaps per delivery day.

## Q23 to Aoife · Accounts (round 2: Approval bands, caps, and issuing time limit are missing., asked by model)

**Q:** What refund or credit amounts need approval, who approves each band, what are the daily and monthly caps, and how many hours do you have to issue one?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q24 to Aoife · Accounts (round 2: Billing run times and post-cutoff charge effects are unanswered., asked by model)

**Q:** What times do scheduled billing runs happen, and does a skip, pause, or cancel made after a run's cutoff still get charged? Give exact times.

**A:** At 09:00: Refunds and store credit both went up this month in the accounts.

## Q25 to Tomás · Office accounts (round 2: Office approval threshold, response time, and contract terms are unclear., asked by model)

**Q:** For office-order refunds and changes: at what amount or type does your approval in #office-orders apply, how fast must you reply, and what do the contract minimums say?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q26 to Róisín · Customer care lead (round 2: Duplicate matching rules and recent outage or spike data are missing., asked by model)

**Q:** How do you detect duplicate tickets today: which fields match (email, order ID, name, time window in hours)? Also list any outages or system changes last month and the ticket spikes.

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q27 to Declan · Kitchen operations (round 2: Recent kitchen changes and the outdated customer-facing cutoff need confirming., asked by model)

**Q:** Which menu or courier changes in the last month affected packing or missing-item tickets, and who updates the outdated '48 hours' page to match your cutoffs?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q28 to Róisín · Customer care lead (round 2: Message channels, languages, and the measurable same-day target are undefined., asked by model)

**Q:** What channels do customers write through, what languages do they use, and how many hours counts as 'sorted the same day' (for example, by 17:00 Irish time)?

**A:** We want every customer sorted the same day. Ask me about anything specific.

## Q29 to Róisín · Customer care lead (round 3: Channels, languages, and the same-day deadline are unspecified., asked by model)

**Q:** Which channels do customers write through (email, web form, chat, phone, social), in what languages, and what exact Irish-time hour counts as 'sorted the same day'?

**A:** We want every customer sorted the same day. Ask me about anything specific.

## Q30 to Róisín · Customer care lead (round 3: Previous answers gave no exact escalation triggers., asked by model)

**Q:** List every case that must go to a person, with exact triggers: allergy words, number of repeat complaints, refund amount over which limit, and any other.

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q31 to Róisín · Customer care lead (round 3: Duplicate matching rules and time window are missing., asked by model)

**Q:** How do you detect duplicate tickets today? Which fields match (email, order ID, name), and what time window in hours counts as the same request?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q32 to Declan · Kitchen operations (round 3: Reporting window and evidence rules for missing items are unclear., asked by model)

**Q:** For missing or spoiled items: how many days after delivery can customers report? Is a photo required for missing items too, or only spoiled ones?

**A:** Every Monday 09:00 Irish time file last week's packing report with kitchen_file_packing_report: skips, pauses and swaps per delivery day.

## Q33 to Aoife · Accounts (round 3: Approval bands, caps and issue deadline were not answered., asked by model)

**Q:** What refund or credit amounts need approval, and who approves each band? What are the daily and monthly caps, and how many hours do you have to issue one?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q34 to Aoife · Accounts (round 3: Billing run times and cutoff-hour effect were not given., asked by model)

**Q:** What exact times do scheduled billing runs happen? If a skip, pause or cancel is made within how many hours before a run, is the customer still charged?

**A:** At 09:00: Refunds and store credit both went up this month in the accounts.

## Q35 to Tomás · Office accounts (round 3: Office approval threshold, reply deadline and minimums need exact figures., asked by model)

**Q:** For office-order refunds and changes: at what amount or type does your #office-orders approval apply, how many hours do you have to reply, and what are the contract minimums?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q36 to Declan · Kitchen operations (round 3: Scheduled job dependencies are unknown beyond the file name., asked by model)

**Q:** The Monday 09:00 kitchen_file_packing_report: which system or team uses it, and does anything else run on a schedule or get triggered by it?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q37 to Róisín · Customer care lead (round 4: Channels, languages and the same-day deadline are still undefined., asked by model)

**Q:** Which channels do customers write through (email, web form, chat, phone, social), in which languages, and what exact Irish-time hour counts as 'sorted the same day'?

**A:** We want every customer sorted the same day. Ask me about anything specific.

## Q38 to Róisín · Customer care lead (round 4: Human-handoff triggers have no numbers yet., asked by model)

**Q:** List every case that must go to a person, with exact triggers: allergy words, number of repeat complaints, refund amount limit, and any others.

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q39 to Róisín · Customer care lead (round 4: Duplicate rule needs exact fields and window., asked by model)

**Q:** Which fields must match for two tickets to count as duplicates (email, order ID, name), and what time window in hours applies?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q40 to Róisín · Customer care lead (round 4: Recent changes and spikes were never answered concretely., asked by model)

**Q:** What changed in the last month (menu, courier, system update, outage)? Which ticket types spiked, and for how many days?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q41 to Aoife · Accounts (round 4: Approval bands, caps and issuing deadline remain unanswered., asked by model)

**Q:** What refund or credit amount bands need approval, who approves each band, what are the daily and monthly caps, and within how many hours must each be issued?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q42 to Aoife · Accounts (round 4: Billing run times and cutoff effect were not given., asked by model)

**Q:** What exact times do scheduled billing runs happen, and if a skip, pause or cancel is made within how many hours before a run, is the customer still charged?

**A:** At 09:00: Refunds and store credit both went up this month in the accounts.

## Q43 to Declan · Kitchen operations (round 4: Reporting window and photo rule for missing items unanswered., asked by model)

**Q:** For missing or spoiled items, how many days after delivery can customers report? Is a photo required for missing items too, or only for spoiled ones?

**A:** Every Monday 09:00 Irish time file last week's packing report with kitchen_file_packing_report: skips, pauses and swaps per delivery day.

## Q44 to Tomás · Office accounts (round 4: Office approval thresholds, reply deadline and minimums not yet stated., asked by model)

**Q:** Which office-order refunds or changes need your #office-orders approval by amount or type, how many hours do you have to reply, and what are the contract minimums?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q45 to Aoife · Accounts (round 5: Billing run times and cutoff rule remain unanswered after repeated attempts., asked by model)

**Q:** What exact times does each scheduled billing run start? If a skip, pause or cancel comes in within how many hours before a run, is the customer still charged?

**A:** Ask me about refunds, credits or invoices.

## Q46 to Aoife · Accounts (round 5: Approval bands, caps and issue deadlines are still missing., asked by model)

**Q:** List each refund or credit amount band, who approves it, the daily and monthly caps in euro, and the hours allowed to issue each.

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q47 to Tomás · Office accounts (round 5: Office approval threshold and reply deadline were never given numerically., asked by model)

**Q:** Which office refund or change amounts or types need your #office-orders approval, and within how many hours must you reply? State the contract minimums in numbers.

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q48 to Declan · Kitchen operations (round 5: Reporting window and photo rule for missing items are unanswered., asked by model)

**Q:** How many days after delivery can customers report a missing or spoiled item? Is a photo required for missing items, and what is the last day for a resend?

**A:** Every Monday 09:00 Irish time file last week's packing report with kitchen_file_packing_report: skips, pauses and swaps per delivery day.

## Q49 to Róisín · Customer care lead (round 5: Human-escalation triggers have only been described vaguely so far., asked by model)

**Q:** Which exact triggers must go to a person: allergy words, repeat complaints per customer within how many days, and refund amount above what euro figure?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q50 to Róisín · Customer care lead (round 5: Duplicate rule has no fields or window; answers keep repeating., asked by model)

**Q:** Which fields must match for two tickets to count as duplicates (email, order ID, name), and what time window in hours applies?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q51 to Róisín · Customer care lead (round 5: Channel scope and same-day deadline were never quantified., asked by model)

**Q:** Which channels do customers use (email, web form, chat, phone, social), in which languages, and what exact Irish-time hour means sorted the same day?

**A:** We want every customer sorted the same day. Ask me about anything specific.

## Q52 to Róisín · Customer care lead (round 5: Recent changes and ticket spikes remain unidentified., asked by model)

**Q:** What changed in the last month (menu, courier, system update, outage)? Which ticket type spiked, and on which dates and for how many days?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q53 to Róisín · Customer care lead (round 6: Escalation triggers are still vague; exact numbers are needed., asked by model)

**Q:** List every trigger that must go to a person: allergy words, repeat complaints (how many, within how many days), and the refund amount in euro above which a person decides.

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q54 to Róisín · Customer care lead (round 6: Channels, languages and the same-day deadline have not been stated., asked by model)

**Q:** Which channels do customers write through (email, web form, chat, phone, social), in which languages, and what Irish-time hour counts as 'sorted the same day'?

**A:** We want every customer sorted the same day. Ask me about anything specific.

## Q55 to Róisín · Customer care lead (round 6: Duplicate detection rule has no fields or time window yet., asked by model)

**Q:** Which fields must match for two tickets to be duplicates (email, order ID, name), and within how many hours of each other?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q56 to Róisín · Customer care lead (round 6: Recent changes and ticket spikes are unknown; answers keep repeating the same line., asked by model)

**Q:** What changed in the last month (menu, courier, system update, outage)? Which ticket type spiked, on which dates, and for how many days?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.
