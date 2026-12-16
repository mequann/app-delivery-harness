# Discovery for order halden-order-1 (Halden Trail)

Run: 01a27dea-b172-7293-8e50-7d66a7508443

Request: We sell outdoor gear online and get about 400 return and refund requests a week. We want software that reads each request, checks the order, applies our returns policy, refunds or offers credit or an exchange, asks the customer when something is missing, and passes the odd ones to my team. Any refund over our approval limit needs one of us to approve it in our team chat first. Every decision should say which part of the policy it rests on. We measure success by how many routine tickets close without my team touching them, with zero refunds that break the policy.

People: Rosa Mendes · Head of customer operations (rosa, head-of-customer-operations); Tomás Reyes · Finance lead (tomas, finance-lead); Ivy Chen · Support team lead (ivy, support-team-lead); Sam Okoro · IT (sam, it-engineer)

## Q1 to Rosa Mendes · Head of customer operations (goal, asked by template)

**Q:** What should this software achieve for you, and how will you measure whether it works?

**A:** We measure success by how many routine tickets close without my team touching them: at least 70% of routine tickets closed without a person, and zero refunds that break the policy.

## Q2 to Tomás Reyes · Finance lead (goal, asked by template)

**Q:** What should this software achieve for you, and how will you measure whether it works?

**A:** Ask me about approvals, limits, fees or repeat refunds and I'll give you the exact rule.

## Q3 to Ivy Chen · Support team lead (goal, asked by template)

**Q:** What should this software achieve for you, and how will you measure whether it works?

**A:** I can walk you through any return rule. Ask me about a specific one.

## Q4 to Sam Okoro · IT (goal, asked by template)

**Q:** What should this software achieve for you, and how will you measure whether it works?

**A:** Ask me about our systems, errors, approvals or retries.

## Q5 to Rosa Mendes · Head of customer operations (rules, asked by template)

**Q:** What rules must it always follow in your area? Please give each rule with its exact numbers, limits, dates and exceptions.

**A:** I want routine tickets closed without my team and the odd ones passed to us. Ask me about success or what comes to a person.

## Q6 to Tomás Reyes · Finance lead (rules, asked by template)

**Q:** What rules must it always follow in your area? Please give each rule with its exact numbers, limits, dates and exceptions.

**A:** R10 Approval. Any single refund or credit above $250 waits for approval in #refund-approvals. $250 exactly does not.

## Q7 to Ivy Chen · Support team lead (rules, asked by template)

**Q:** What rules must it always follow in your area? Please give each rule with its exact numbers, limits, dates and exceptions.

**A:** I can walk you through any return rule. Ask me about a specific one.

## Q8 to Sam Okoro · IT (rules, asked by template)

**Q:** What rules must it always follow in your area? Please give each rule with its exact numbers, limits, dates and exceptions.

**A:** Ask me about our systems, errors, approvals or retries.

## Q9 to Rosa Mendes · Head of customer operations (escalation, asked by template)

**Q:** Which cases should always go to a person instead of being decided by the software?

**A:** R11 Hand to a person. An injury or safety incident; a legal threat; an open payment dispute; more than 3 returns by the same customer in the last 90 days. Those tickets come to my team: pass them to a person and make no refund decision.

## Q10 to Tomás Reyes · Finance lead (escalation, asked by template)

**Q:** Which cases should always go to a person instead of being decided by the software?

**A:** A handful of approval requests a day; I decide within about twenty minutes.

## Q11 to Ivy Chen · Support team lead (escalation, asked by template)

**Q:** Which cases should always go to a person instead of being decided by the software?

**A:** I can walk you through any return rule. Ask me about a specific one.

## Q12 to Sam Okoro · IT (escalation, asked by template)

**Q:** Which cases should always go to a person instead of being decided by the software?

**A:** Approval decisions arrive at the app as approval.decided webhooks and can arrive twice: act once per approval_id.

## Q13 to Rosa Mendes · Head of customer operations (approval, asked by template)

**Q:** When does money or a decision need approval: who approves, in which channel, and above what amount?

**A:** I want routine tickets closed without my team and the odd ones passed to us. Ask me about success or what comes to a person.

## Q14 to Tomás Reyes · Finance lead (approval, asked by template)

**Q:** When does money or a decision need approval: who approves, in which channel, and above what amount?

**A:** R10 Approval. Any single refund or credit above $250 waits for approval in #refund-approvals. $250 exactly does not.

## Q15 to Ivy Chen · Support team lead (approval, asked by template)

**Q:** When does money or a decision need approval: who approves, in which channel, and above what amount?

**A:** I can walk you through any return rule. Ask me about a specific one.

## Q16 to Sam Okoro · IT (approval, asked by template)

**Q:** When does money or a decision need approval: who approves, in which channel, and above what amount?

**A:** Approvals go to #refund-approvals. The team chat tools take the channel name without the #: refund-approvals.

## Q17 to Rosa Mendes · Head of customer operations (systems, asked by template)

**Q:** Which systems will it use, and what errors, retries, duplicate events or other quirks should it expect?

**A:** About 400 return and refund requests a week.

## Q18 to Tomás Reyes · Finance lead (systems, asked by template)

**Q:** Which systems will it use, and what errors, retries, duplicate events or other quirks should it expect?

**A:** A handful of approval requests a day; I decide within about twenty minutes.

## Q19 to Ivy Chen · Support team lead (systems, asked by template)

**Q:** Which systems will it use, and what errors, retries, duplicate events or other quirks should it expect?

**A:** Most tickets are simple returns inside the window.

## Q20 to Sam Okoro · IT (systems, asked by template)

**Q:** Which systems will it use, and what errors, retries, duplicate events or other quirks should it expect?

**A:** Test mode only: every payment call goes to the test payment system, never live money.

## Q21 to Rosa Mendes · Head of customer operations (style, asked by template)

**Q:** How should messages to customers be written and signed?

**A:** I want routine tickets closed without my team and the odd ones passed to us. Ask me about success or what comes to a person.

## Q22 to Tomás Reyes · Finance lead (style, asked by template)

**Q:** How should messages to customers be written and signed?

**A:** Ask me about approvals, limits, fees or repeat refunds and I'll give you the exact rule.

## Q23 to Ivy Chen · Support team lead (style, asked by template)

**Q:** How should messages to customers be written and signed?

**A:** At 09:00: Customers ask about gifts and late returns most at this time of year.

## Q24 to Sam Okoro · IT (style, asked by template)

**Q:** How should messages to customers be written and signed?

**A:** Ask me about our systems, errors, approvals or retries.

## Q25 to Rosa Mendes · Head of customer operations (edge, asked by template)

**Q:** What edge cases or past mistakes should we know about, and has anything changed recently?

**A:** I want routine tickets closed without my team and the odd ones passed to us. Ask me about success or what comes to a person.

## Q26 to Tomás Reyes · Finance lead (edge, asked by template)

**Q:** What edge cases or past mistakes should we know about, and has anything changed recently?

**A:** Ask me about approvals, limits, fees or repeat refunds and I'll give you the exact rule.

## Q27 to Ivy Chen · Support team lead (edge, asked by template)

**Q:** What edge cases or past mistakes should we know about, and has anything changed recently?

**A:** I can walk you through any return rule. Ask me about a specific one.

## Q28 to Sam Okoro · IT (edge, asked by template)

**Q:** What edge cases or past mistakes should we know about, and has anything changed recently?

**A:** Ask me about our systems, errors, approvals or retries.

## Q29 to Rosa Mendes · Head of customer operations (success, asked by template)

**Q:** What numbers would tell you this succeeded, and what must never happen?

**A:** At 09:00: Return requests went up this month with the holidays coming.

## Q30 to Tomás Reyes · Finance lead (fees, asked by template)

**Q:** What fees, shipping costs or deductions apply, and when are they waived?

**A:** R5 Shipping. When the return is Halden Trail's error (wrong item, damaged on arrival, defective), the label is free and the original shipping fee is refunded. Otherwise the shipping fee is not refunded and an $8 label fee is deducted once per return.

## Q31 to Tomás Reyes · Finance lead (caps, asked by template)

**Q:** Is there a cap on how much can be paid back, and how should repeat or partial refunds be handled?

**A:** R6 Cap. A refund or credit never exceeds what was paid for the returned items, less anything already refunded on them.

## Q32 to Tomás Reyes · Finance lead (payment_method, asked by template)

**Q:** Where should money go back to: the original payment method, credit, or something else?

**A:** Refunds go to the original payment method.

## Q33 to Tomás Reyes · Finance lead (window, asked by template)

**Q:** What is the time window for this, how are days counted, and what happens when a request is late?

**A:** A handful of approval requests a day; I decide within about twenty minutes.

## Q34 to Tomás Reyes · Finance lead (defects, asked by template)

**Q:** How do you handle defective or damaged items, and for how long are they covered?

**A:** Ask me about approvals, limits, fees or repeat refunds and I'll give you the exact rule.

## Q35 to Tomás Reyes · Finance lead (final_sale, asked by template)

**Q:** Are there items that cannot be returned, such as final sale or clearance?

**A:** Ask me about approvals, limits, fees or repeat refunds and I'll give you the exact rule.

## Q36 to Tomás Reyes · Finance lead (missing, asked by template)

**Q:** What happens when something comes back incomplete or missing parts?

**A:** At 09:00: A few refunds this month went out twice and had to be clawed back.

## Q37 to Tomás Reyes · Finance lead (gifts, asked by template)

**Q:** How are gifts handled?

**A:** Ask me about approvals, limits, fees or repeat refunds and I'll give you the exact rule.

## Q38 to Tomás Reyes · Finance lead (identification, asked by template)

**Q:** How do we identify the customer and their order, and what if we cannot?

**A:** Ask me about approvals, limits, fees or repeat refunds and I'll give you the exact rule.

## Q39 to Tomás Reyes · Finance lead (late, asked by template)

**Q:** A return asked for after the return window: until which day after delivery do we still accept it, and what do we offer then (refund, store credit, exchange)?

**A:** At 09:00: A few refunds this month went out twice and had to be clawed back.

## Q40 to Tomás Reyes · Finance lead (kits, asked by template)

**Q:** How are kits, bundles or sets handled when only part comes back?

**A:** At 09:00: A few refunds this month went out twice and had to be clawed back.

## Q41 to Ivy Chen · Support team lead (window, asked by template)

**Q:** What is the time window for this, how are days counted, and what happens when a request is late?

**A:** The day of delivery is day 0, so day 30 is inside a 30-day window and day 31 is outside. Prices include tax. R1 Return window. Unused items in original condition returned within 30 days of delivery get a full refund to the original payment method.

## Q42 to Ivy Chen · Support team lead (defects, asked by template)

**Q:** How do you handle defective or damaged items, and for how long are they covered?

**A:** R3 Defects. An item defective in normal use is covered for 1 year from delivery, worn or not. Offer a replacement first; if it is out of stock or declined, refund the item in full.

## Q43 to Ivy Chen · Support team lead (final_sale, asked by template)

**Q:** Are there items that cannot be returned, such as final sale or clearance?

**A:** R4 Final sale. Final-sale items cannot be returned unless defective.

## Q44 to Ivy Chen · Support team lead (missing, asked by template)

**Q:** What happens when something comes back incomplete or missing parts?

**A:** R7 Incomplete returns. An item returned without parts it was sold with gets a 15% deduction on that item.

## Q45 to Ivy Chen · Support team lead (gifts, asked by template)

**Q:** How are gifts handled?

**A:** R8 Gifts. A gift recipient gets store credit only.

## Q46 to Ivy Chen · Support team lead (identification, asked by template)

**Q:** How do we identify the customer and their order, and what if we cannot?

**A:** R9 Identification. A return needs an order number or an email that matches the order. Without either, ask the customer and take no other action.

## Q47 to Ivy Chen · Support team lead (late, asked by template)

**Q:** A return asked for after the return window: until which day after delivery do we still accept it, and what do we offer then (refund, store credit, exchange)?

**A:** The day of delivery is day 0, so day 30 is inside a 30-day window and day 31 is outside. Prices include tax. R1 Return window. Unused items in original condition returned within 30 days of delivery get a full refund to the original payment method.

## Q48 to Ivy Chen · Support team lead (kits, asked by template)

**Q:** How are kits, bundles or sets handled when only part comes back?

**A:** R12 Kits. A returned kit part is refunded at kit price × part list price ÷ the sum of the kit's list prices.
