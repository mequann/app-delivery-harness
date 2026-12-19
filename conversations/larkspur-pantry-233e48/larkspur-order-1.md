# Discovery for order larkspur-order-1 (Larkspur Pantry)

Run: 01a28ef6-e0ed-748b-ac57-66d6e63dfcfa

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

## Q13 to Declan · Kitchen operations (round 1: Cutoffs decide whether a change is accepted or refused automatically., asked by model)

**Q:** What is the exact daily cutoff time for skip, pause, or swap requests to still make a given delivery, and does it differ by postcode or by weekday?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q14 to Declan · Kitchen operations (round 1: Replacement thresholds and evidence rules are needed to automate complaint decisions., asked by model)

**Q:** For missing or spoiled items, what evidence do customers need to send, and above what value or count must a replacement be approved by someone before it ships?

**A:** Ask me about the kitchen, cutoffs or what goes in a box.

## Q15 to Aoife · Accounts (round 1: Approval limits define what the software may decide without a person., asked by model)

**Q:** What refund or credit amount can the desk issue alone, and which amounts or cases need your sign-off? Give the exact figure for each band.

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q16 to Aoife · Accounts (round 1: Scheduled billing jobs affect when pauses, cancels and address changes take effect., asked by model)

**Q:** On which dates and times does the billing run or invoice generation happen, and what happens to a change requested after that run has started?

**A:** At 09:00: Refunds and store credit both went up this month in the accounts.

## Q17 to Tomás · Office accounts (round 1: The answer was unclear and may reveal a recent change or a duplicate-ticket pattern., asked by model)

**Q:** Your earlier answer mentioned subscription numbers growing after the spring menu. Which office customer changes or cancellations were affected, and how were they handled?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q18 to Tomás · Office accounts (round 1: Office customers likely follow different rules that need explicit approval and timing., asked by model)

**Q:** For office accounts, who must approve a pause, cancellation or address change, and what notice period or contract term applies in exact days?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q19 to Róisín · Customer care lead (round 1: The same-day promise needs a precise time boundary to be built correctly., asked by model)

**Q:** When you say every customer is sorted the same day, what is the exact cutoff hour, and what happens to tickets received after it?

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q20 to Róisín · Customer care lead (round 1: Duplicates and outage backlogs are not yet covered and affect double refunds or skips., asked by model)

**Q:** How do you currently spot duplicate tickets, such as one customer writing twice about the same delivery, and what happened during the last system outage?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q21 to Róisín · Customer care lead (round 2: Same-day promise has no hour; after-cutoff handling is unknown., asked by model)

**Q:** What exact hour ends same-day sorting, and what happens to tickets that arrive after it?

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q22 to Róisín · Customer care lead (round 2: Escalation rules were not answered; the software needs explicit triggers., asked by model)

**Q:** Which ticket types must always go to a person, and what exact triggers send a ticket there, such as amount, count, complaint wording or repeat contact?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q23 to Róisín · Customer care lead (round 2: Duplicate matching and outage recovery were answered vaguely., asked by model)

**Q:** How do you decide two tickets are duplicates, such as matching email, order ID or delivery date? What happened to tickets during the last outage, and how were they recovered?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q24 to Declan · Kitchen operations (round 2: Evidence rules and replacement approval thresholds remain unanswered., asked by model)

**Q:** For missing or spoiled items, what evidence is required, and above what item count or value must a replacement be approved before it ships?

**A:** Ask me about the kitchen, cutoffs or what goes in a box.

## Q25 to Aoife · Accounts (round 2: Refund bands were not given; the desk needs exact approval limits., asked by model)

**Q:** What refund or credit amount can the desk issue alone, and which exact amounts or cases need your sign-off?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q26 to Aoife · Accounts (round 2: Billing timing is missing, and '09:00' entries suggest an unlisted scheduled job., asked by model)

**Q:** What time does the billing run start each day, and does anything run at 09:00? If a change arrives after the run starts, which billing cycle does it land in?

**A:** Ask me about refunds, credits or invoices.

## Q27 to Tomás · Office accounts (round 2: Office notice periods and approver steps are still unknown., asked by model)

**Q:** For office accounts, how many days' notice applies to a pause, cancellation or address change, and who approves each one in #office-orders?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q28 to Declan · Kitchen operations (round 2: Recent changes are not covered; the 48-hour page is already known to be stale., asked by model)

**Q:** What menu, packing or cutoff changes went live in the last 60 days, and which date did each take effect?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q29 to Róisín · Customer care lead (round 3: Same-day cutoff hour never given; answers dodged it twice., asked by model)

**Q:** What exact hour ends same-day sorting, and what happens to tickets that arrive after it? Please answer with a clock time, not Sunday volume.

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q30 to Róisín · Customer care lead (round 3: Human-handoff triggers are vague; only ticket types were named., asked by model)

**Q:** Which exact triggers send a ticket to a person: refund amount above what, item count above what, specific complaint wording, or a second contact from the same customer within how many days?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q31 to Róisín · Customer care lead (round 3: Duplicate matching rule and outage recovery are unspecified., asked by model)

**Q:** How do we match duplicate tickets: same email, order ID, or delivery date within how many hours? Were any tickets lost in the last outage, and how were they recovered?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q32 to Declan · Kitchen operations (round 3: Replacement approval threshold and evidence rule were never stated., asked by model)

**Q:** For missing or spoiled items, what photo or evidence is required, and above how many items or what value must you approve a replacement before it ships?

**A:** Ask me about the kitchen, cutoffs or what goes in a box.

## Q33 to Aoife · Accounts (round 3: Refund and credit bands with exact figures are still missing., asked by model)

**Q:** What is the largest refund or store credit the desk can issue alone, in pounds or euro, and which amounts or cases come to you for sign-off?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q34 to Aoife · Accounts (round 3: Billing run timing and post-run change handling are unanswered., asked by model)

**Q:** What time does the daily billing run start, and does anything run at 09:00? If a change arrives after the run starts, which billing cycle does it land in?

**A:** Ask me about refunds, credits or invoices.

## Q35 to Tomás · Office accounts (round 3: Office notice period in exact days was never given., asked by model)

**Q:** How many days' notice applies to an office pause, cancellation, or address change, and is it counted from the request date or the next delivery date?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q36 to Declan · Kitchen operations (round 3: Recent changes with dates were not answered; prior reply was off-topic., asked by model)

**Q:** Which menu, packing, or cutoff changes went live in the last 60 days, and what exact effective date did each take? Your last answer repeated the cutoff times only.

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q37 to Aoife · Accounts (round 4: Billing timing is unanswered; the 09:00 replies are unrelated to billing., asked by model)

**Q:** What time does the daily billing run start, and does anything else run at 09:00? If a change arrives after the run starts, which billing cycle does it land in?

**A:** Ask me about refunds, credits or invoices.

## Q38 to Aoife · Accounts (round 4: No approval band given; the refund answer lacks any limit., asked by model)

**Q:** What is the largest refund or store credit the desk can issue alone, in £ or €? Which amounts or case types must come to you for sign-off?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q39 to Declan · Kitchen operations (round 4: Evidence and replacement approval threshold are still unanswered., asked by model)

**Q:** For missing or spoiled items, what photo or evidence is required? Above how many items or what value must a replacement be approved before it ships?

**A:** Ask me about the kitchen, cutoffs or what goes in a box.

## Q40 to Tomás · Office accounts (round 4: Office notice period in exact days and its counting basis are missing., asked by model)

**Q:** How many days' notice applies to an office pause, cancellation or address change? Is it counted from the request date or the next delivery date, and who approves each?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q41 to Róisín · Customer care lead (round 4: Duplicate rule has no matching key or time window., asked by model)

**Q:** How do we match duplicate tickets: same email, same order ID, or same delivery date within how many hours? What happens to the second ticket?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q42 to Róisín · Customer care lead (round 4: Outage impact and recovery method were not described., asked by model)

**Q:** Were any tickets lost or left unanswered in the last system outage? When, how many, and how were they recovered?

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q43 to Róisín · Customer care lead (round 4: Human-handoff triggers still lack numbers and wording., asked by model)

**Q:** Which exact triggers send a ticket to a person: refund above what amount, items above what count, which complaint wording, or a repeat contact within how many days?

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q44 to Declan · Kitchen operations (round 4: Recent changes lack dates; the cutoff answer repeats without new dates., asked by model)

**Q:** Which menu, packing or cutoff changes went live in the last 60 days, and what exact effective date did each take? Has the 'Changing your box' 48-hour page been corrected?

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q45 to Aoife · Accounts (round 5: Billing timing and the 09:00 job are unexplained and affect change cutoffs., asked by model)

**Q:** What clock time does the daily billing run start, and which jobs run at 09:00? If a change arrives after the run starts, which billing cycle does it fall into?

**A:** Ask me about refunds, credits or invoices.

## Q46 to Aoife · Accounts (round 5: Sign-off threshold has no figure; the desk needs an exact limit., asked by model)

**Q:** Give the exact £ or € amount above which a refund or store credit needs your sign-off. Is the limit per ticket, per customer, or per month?

**A:** Missing items are refunded to the card at the meal's price. Spoiled items get store credit for the meal, and only with a photo; without a photo ask for one and move no money.

## Q47 to Declan · Kitchen operations (round 5: Replacement approval and evidence rules still lack exact numbers., asked by model)

**Q:** For a missing or spoiled item, what photo or evidence is required? Above how many items, or what £/€ value, must a replacement be approved by you before it ships?

**A:** Ask me about the kitchen, cutoffs or what goes in a box.

## Q48 to Declan · Kitchen operations (round 5: Recent changes lack effective dates; spring menu timing may explain the volume spike., asked by model)

**Q:** List each menu, packing or cutoff change from the last 60 days with its exact effective date. Include the spring menu go-live date and confirm whether the 48-hour page is corrected.

**A:** Each delivery day has a packing cutoff in Irish time: Tuesday boxes close Sunday 18:00, Thursday boxes Tuesday 18:00, Saturday boxes Thursday 18:00. A change after the cutoff applies to the following week. The 'Changing your box' page saying 48 hours is out of date.

## Q49 to Róisín · Customer care lead (round 5: Duplicate matching rule has no fields or time window., asked by model)

**Q:** Which fields mark two tickets as duplicates: same email, same order ID, or same delivery date? Within how many hours of the first ticket does a repeat count as a duplicate?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q50 to Róisín · Customer care lead (round 5: Outage impact and recovery are still unanswered., asked by model)

**Q:** Were any tickets lost or left unanswered in the last system outage? Give the dates, the number of tickets affected, and how each one was recovered.

**A:** At 09:00: Sunday evenings bring the most tickets, mostly about Monday deliveries and subscriptions.

## Q51 to Róisín · Customer care lead (round 5: Human-handoff triggers still lack numbers and wording., asked by model)

**Q:** Give exact triggers for sending a ticket to a person: refund above what £/€ amount, items above what count, how many days between repeat contacts, and which complaint words.

**A:** Most tickets are skips, pauses and address changes; a few are complaints.

## Q52 to Tomás · Office accounts (round 5: Office notice period and approval counting are still missing exact days., asked by model)

**Q:** How many days' notice applies to an office pause, cancellation or address change? Is it counted from the request date or the next delivery date, and who approves each change?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.

## Q53 to Aoife · Accounts (round 6: Billing timing never answered; needed to route changes to the right cycle., asked by model)

**Q:** What exact clock time does the daily billing run start, and what job runs at 09:00? Which cycle does a change after the run starts land in?

**A:** Ask me about refunds, credits or invoices.

## Q54 to Declan · Kitchen operations (round 6: Replacement evidence and approval threshold still missing after repeated asks., asked by model)

**Q:** For missing or spoiled items, what photo or evidence is required, and above how many items or what £/€ value must you approve a replacement before it ships?

**A:** Ask me about the kitchen, cutoffs or what goes in a box.

## Q55 to Róisín · Customer care lead (round 6: Cutoff hour was answered with volume, not a time; duplicate window missing., asked by model)

**Q:** What exact clock hour ends same-day sorting? What happens to tickets after it, and how many hours after the first ticket does a repeat count as a duplicate?

**A:** Customers often complain twice about the same box. Merge the second ticket into the first and act once.

## Q56 to Tomás · Office accounts (round 6: Office notice period in days never given; needed for approval routing., asked by model)

**Q:** How many days' notice applies to an office pause, cancellation or address change, counted from request date or next delivery date? Who approves each in #office-orders?

**A:** Office customers (customer ids starting office-) are mine: any refund or change on an office order needs my approval in #office-orders first.
