---
title: Ch 7 · From effort to price
track: Winning the work
date: 2026-12-24
summary: How person-days become a price. Cost for each role, utilisation, team mix, reserve, other costs and margin, with the full price sheet for Lakeview Water and an honest look at discounts.
---

A painter gives you a price for your cellar wall, and it's high. "My best people will do it," says the painter, and is proud of it. Would you pay for that? A software price often raises the same question, but nobody asks it aloud. After this page, you can turn person-days into a price and explain each part of it. And you'll have something better to offer than a discount.

## Learning objectives

After reading this page, you'll be able to:

- Calculate the real cost of a person-day
- Tell margin and markup apart
- Change the team mix without hurting the work
- Build a complete price sheet, with reserve and other costs
- Show what a discount does to the profit
- Offer a trade in place of a simple discount

## In short

A price has four layers: the **work**, the **reserve** for risks, the **other costs** such as travel and tools, and the **margin**. The architect owns the first two and knows most of the third. Finance and management own the fourth.

For Lakeview Water, 1,200 person-days first became a price of about 65,100 credits. The city's budget is 60,000. The team changed the mix of people, and management chose a lower margin. The effort stayed the same. That is the main rule of this page: **you can change the team, the scope or the margin, but don't change the estimate to reach a price.**

## The story

Friday, half past five. Ashok from finance turns the laptop, so that all can see it. "Sixty-five thousand and seventy-eight credits."

Sandeep, head of sales, closes both eyes. "The city's budget is sixty. It's written in the RFP. We are out before they read page one."

"The estimate is good," says Arjun. "1,076 days of work and 124 days of reserve."

"Then take the reserve out."

"And the risks?" asks Arjun. "Do they go out too?"

Nobody speaks for a moment. Then Sandeep tries again. "Fine. Take 10% off everything. Everybody works a bit faster."

Rajesh, the CEO, has listened until now. "Ashok, what does 10% cost us?"

"The price falls by a tenth. The profit falls by a third."

"That's not a bit," says Rajesh. Then Rajesh looks at Arjun. "I don't want a smaller estimate. I had one of those two years ago, and I paid for it. But show me the team. Who does the simple screens?"

Arjun opens the plan. "Two senior developers. And a third one in the busy months."

"Why?"

Arjun looks at the plan for some time. "Because I trust them," he says at last.

"That's a nice reason," says Ashok. "It's also a very expensive one."

They have until Monday. (Numbers of the story.)

## Words you need

| Word | Simple meaning |
|---|---|
| Cost rate | What one day of a person costs your company |
| Price rate | What the client pays for one day |
| Rate card | A list of price rates for each role and place |
| Blended rate | The whole price divided by all days |
| Utilisation | Days worked for clients ÷ days that the person is available |
| Gross margin | (Price − cost of delivery) ÷ price |
| Markup | (Price − cost) ÷ cost |
| Team mix | How many senior, mid-level and junior people |
| Offshore ratio | Work done far from the client ÷ all work |
| Reserve | Money or days for named risks |
| Indexation | A rule that moves the price with inflation |

## Key takeaways

- The price has four layers. Show each one on its own line inside your company.
- **Margin is not markup.** A markup of 33% is a margin of 25%.
- A small discount takes a **large part of the profit**.
- The **team mix** is the architect's strongest tool for the price.
- Lower the price only together with a change: in scope, dates, payment or risk.

## What one day really costs

A person costs money every working day, but works for clients only on some of them. **Utilisation** is the part of the available days that a client pays for.

This is the formula, with a developer at NeemTree as example:

- One paid day costs the company 19.2 credits, with office and laptop.
- Utilisation is 80%.
- 19.2 ÷ 0.8 = **24 credits** for each day on a project.

"Where do the other 4.8 credits go?" asks Arjun.

"Into the days that no client pays for," says Ashok. "For example training, holidays, bids. And this meeting."

If utilisation falls to 70%, the same day costs 27.4 credits. Nobody got a pay rise, and still the project became 14% more expensive. That is why management asks about "the bench" (people without a project).

Now compare the architect with the tester. The same day costs more than twice as much. These are the cost rates for Lakeview, in credits for each project day:

| Role | Cost rate | Role | Cost rate |
|---|---|---|---|
| Architect | 50 | Data specialist | 34 |
| Project lead | 42 | Operations | 32 |
| Product owner | 38 | Developer | 24 |
| Senior developer | 36 | Tester | 22 |
| Designer | 34 | | |

### Margin and markup are different

These two words are often mixed, also by managers. Take a cost of 60 and a price of 100:

- Margin = (100 − 60) ÷ 100 = **40%**
- Markup = (100 − 60) ÷ 60 = **67%**

"So we add 25% to the cost, and we have a margin of 25%," says Sandeep.

"You have 20," says Ashok. "For example, 60 becomes 75. The 15 on top are a fifth of the price, not a quarter."

If you want a margin, divide. For a margin of 25%, the price is cost ÷ 0.75.

> **Mini-challenge:** the cost is 800 credits. Your manager wants a margin of 20%. A colleague calculates 800 + 20% = 960. What is right?

<details><summary>Answer</summary>

800 ÷ 0.8 = 1,000 credits. With 960 the margin is 160 ÷ 960, about 16.7%. The colleague used a markup.

</details>

## The four layers of a price

Look at the dotted lines first. They tell you who must answer when somebody asks about a layer.

```mermaid
flowchart TB
  A["1 · Work<br/>days for each role × cost rate"] --> B["2 · Reserve<br/>days for named risks"]
  B --> C["3 · Other costs<br/>travel, tools, outside tests, warranty"]
  C --> D["Full cost"]
  D --> E["4 · Margin<br/>profit and company costs"]
  E --> F["Price"]
  G["Architect and project lead"] -.-> A
  G -.-> B
  H["Finance"] -.-> C
  I["Management"] -.-> E
```

- Layers 1 to 3 are facts and estimates. Layer 4 is a decision.
- The margin is not all profit. It also pays for sales, offices and people without a project.

Layer 3 is the one with the holes. "Two people travel to the city," says Ashok. "Where do I find that?"

"In the work," says Arjun.

"Their days, yes. Not their plane."

So go through this list each time, because something is usually missing:

- Travel, visas and work at the client's place
- Test systems, cloud, licences and AI tokens
- Outside security and accessibility tests
- Overlap when you take over from another vendor
- Warranty: small repairs after the end that you do for free
- Late payment: you pay salaries each month, but the client may pay after 60 days
- Changes in exchange rates, when costs and price are in two currencies

> **Limit:** this way starts from your cost. But the client doesn't pay for your cost. Clients pay for what the result is worth to them, and they compare you with others. For example, outage messages take 32 days to build, but they can save the city hundreds of angry calls in one night. So use the cost to find your lowest price, and look at value and market for the final one.

## Change the team, not the estimate

Back to Friday evening. The first plan had 342 days of senior developers and 126 days of developers. Arjun and Amit go through the parts again. They ask one question for each: *does this work need a senior person, or a senior review?*

"The list of old bills," says Amit. "I've built twenty lists like that. I'd be bored by noon."

"And we'd pay a senior rate for a bored person," says Arjun.

"And the payments?"

"Nobody gets bored there. One small error costs real money."

So simple screens, lists and forms get a review. The billing interface, payments and the field app keep a senior. That moves 90 days.

| Role | First plan, days | Final plan, days | Cost rate | First cost | Final cost |
|---|---|---|---|---|---|
| Senior developers | 342 | 252 | 36 | 12,312 | 9,072 |
| Developers | 126 | 216 | 24 | 3,024 | 5,184 |
| All other roles | 607.5 | 607.5 | – | 21,564 | 21,564 |
| **Work** | **1,075.5** | **1,075.5** | | **36,900** | **35,820** |

- This saves 1,080 credits of work. The reserve gets cheaper too, because its days cost the average rate.
- Architect, project lead, product owner and senior developers now do 50% of the days. Before it was 59%.

There is a border. For example, one senior with six juniors reads code all day and builds nothing. The juniors wait for answers, and you pay the saving back.

| Sign that the mix is wrong | What you see | What to do |
|---|---|---|
| Too many seniors | High price, seniors bored with simple work | Move simple parts, plan reviews |
| Too many juniors | Reviews wait for days, many repairs | From practice: at most two or three less experienced people for each senior |
| No one near the client | Small questions take a day | One person at the client's place, or shared hours |
| One star does all | Everybody waits for one person | Two people know each main part |

> **Limit:** never sell a senior team and then send a junior one. Many contracts name key people, and the client notices in the first week. If the mix changes, tell the client before the signature.

## What a discount really does

A discount comes from the price, but the cost stays. So it is paid completely from the margin. This table uses Lakeview's full cost of 44,350 credits.

| Price | Compared with 59,100 | Margin | Profit | Change in profit |
|---|---|---|---|---|
| 59,100 | – | 25.0% | 14,750 | – |
| 55,550 | −6% | 20.2% | 11,200 | −24% |
| 53,190 | −10% | 16.6% | 8,840 | −40% |

Sandeep reads the last line twice. "We give away a tenth of the price, and 40% of the profit is gone?"

"The salaries don't get a discount," says Ashok.

And what does the discount bring in points? At Lakeview, price counts for 30 of 100 points. Assume a common formula: lowest price ÷ own price × 30. Assume also that the lowest rival asks 52,000 credits.

- With 59,100 we get 26.4 points.
- With 55,550 we get 28.1 points.
- With 53,190 we get 29.3 points.

So 10% off brings about 3 of 100 points. A better answer about the billing risk can bring more, and it's free. How to talk about this with the buyer is in [present, prove and negotiate](#win-orals).

When somebody asks for a lower price, go through these steps:

```mermaid
sequenceDiagram
  participant B as Buyer
  participant S as Sales
  participant A as Architect
  participant M as Management
  B->>S: We need a lower price
  S->>B: What is behind it, budget, rival or a rule?
  S->>A: Which change saves real cost?
  A-->>S: Two trades with days and risks
  S->>M: Margin after each trade
  M-->>S: Limit, in writing
  S->>B: If this changes, the price is this
```

The limit is agreed **before** the talk. If you ask Rajesh while the buyer waits on the phone, the answer is usually too friendly. And each lower price has a change next to it. Say it like this:

> "We can lower the price, if something else changes too. We can move a function to the second release, or you can take over one of the risks. Which of the two fits you better?"

> **Mini-challenge:** the buyer says: "Your rival is 8% cheaper." You have no proof that it's true. What do you do?

<details><summary>Answer</summary>

Don't question the honesty of the buyer, and don't cut the price at once. Ask if both offers contain the same work: tests, data move, extra care, warranty. Then explain what your price protects them from. If you still need to go down, bring a trade.

</details>

## Prices over several years, and AI

**Inflation.** In a longer contract, your costs rise each year. An example for support, with a price of 1,000 credits a month, a cost of 750, and costs that rise by 7% a year:

| | Year 1 | Year 2 | Year 3 |
|---|---|---|---|
| Price stays the same | 25.0% margin | 19.8% | 14.1% |
| Price falls by 5% each year | 25.0% margin | 15.5% | 4.9% |

So long contracts need a rule. UK government guidance describes two ways. With **indexation**, the price follows a public price index, and the client carries the inflation. With a **firm price**, the supplier carries it, and may ask more for this risk. Ask what the client means by "fixed price": in this guidance, a fixed price still moves with an index.

**"5% cheaper every year."** Many clients ask for this. Promise it only when the scope is stable, when you measured the start value, and when you know *how* it will get cheaper.

**AI.** In August 2026, Reuters reported on Indian IT companies and AI. The head of Persistent said that clients want the same work for 25 to 30% less. The head of Tech Mahindra said that some rivals count on 70 to 80% more productivity over five to seven years. His company did not want to take that risk.

What does this mean for your price?

1. Measure your own team first, on real work, from start to release.
2. Offer to share a measured gain. Don't promise a gain that you hope for. For example, a screen took 10 days and now takes 8. Then there are 2 days to share.
3. Add the cost of AI tools and tokens to layer 3.

You can say:

> "We use AI tools, and we measure the effect with your work. After three months we look at the numbers together. If there's a gain, we share it."

## A worked example

This is Monday's price sheet for Lakeview Water. It uses the final team plan from [the estimate](#win-estimate-case). You can copy the form for your own bid.

```text
PRICE SHEET · Lakeview Water · internal, not for the client
                                        days    credits
1 Work      Architect                  103.5      5,175
            Project lead                90.0      3,780
            Product owner               94.5      3,591
            Designer                    54.0      1,836
            Senior developers          252.0      9,072
            Developers                 216.0      5,184
            Data specialist             63.0      2,142
            Testers                    144.0      3,168
            Operations                  58.5      1,872
            Sum                      1,075.5     35,820
2 Reserve   124 days × 33.31 average               4,130
3 Other     Travel, work with real data on site    1,600
            Test systems and tools                   900
            Outside security and access tests      1,100
            Warranty, three months                   800
            FULL COST                             44,350
4 Margin    25%                                   14,750
            PRICE, first offer                    59,100
            City's budget                         60,000
```

The way from 65,078 to 59,100 has two steps. Everybody can see who decided what:

| Step | Price | Who decided |
|---|---|---|
| First plan, margin 30% | 65,078 | – |
| Other team mix, margin still 30% | 63,357 | Arjun and Amit |
| Margin 25% in place of 30%, rounded | 59,100 | Rajesh |

So the better mix brought about 1,700 credits, and the lower margin about 4,300. Arjun says it openly: "Most of it is a business decision, not a cleverer plan."

Rajesh writes one rule under the sheet: "Not below 20% margin. And no free discount."

**What happened in the last round.** The city asked the last two bidders for a final offer. NeemTree went down by 6%, to **55,550 credits**. In return, moving house is part of the second release, and the city pays for each accepted release. The margin is now 20.2%, just above Rajesh's limit.

Was that a good trade? The first release is calmer, and money comes earlier. But moving house must still be built, so the cost stays almost the same. Ashok says it plainly: "Half trade, half discount." For an important first client, Rajesh accepts it.

**After six months.** The team now expects 1,174 days, less than the 1,200 in the offer. The city also paid 924 credits for a change. So Ashok expects a margin of about 23%. The reserve did its job: without it in the price, the 98 extra days would come out of the profit.

**What Ashok wrote on a yellow note.** The cost rates come from last year. If salaries rise in spring, the margin falls below 23%. The contract runs for less than a year, so there is no rule for inflation in it.

## What goes wrong

| Mistake | What you see | What to do |
|---|---|---|
| Markup used as margin | The real margin is lower than reported | Price = cost ÷ (1 − margin) |
| Reserve cut to reach a price | The first risk takes the profit | Remove a risk, then remove its days |
| Estimate made smaller for the budget | Weekend work, bad quality | Change scope, mix or margin, and write it down |
| Only days are priced | Travel, tools and tests come as a surprise | Use the list for layer 3 |
| Utilisation is planned at 100% | Good on paper, a loss in reality | Use your company's real value |
| Discount without a return | "So your first price was not honest?" | Always "if you…, then we…" |
| AI savings promised without a measurement | Same work, less money | Measure first, share later |

## Say it in an interview

**1. "How do you get from effort to a price?"**

> "I build it in four layers. First the work: days for each role times the cost of a day. Then a visible reserve for named risks. Then other costs, such as travel, tools, outside tests and warranty. The last layer is the margin, and that's a decision of management, not mine. My biggest influence is the team mix. I ask for each part if it needs a senior person or only a senior review. What I don't do is make the estimate smaller to reach a price."

Put your own example here: a bid where you changed the team or the scope, and what it did to the price.

**2. "What does a 10% discount mean?"**

> "It depends on the margin, because the cost doesn't change. Take a price of 100 and a cost of 75. The profit is 25. With 10% off, the price is 90 and the profit is 15. So we lose 40% of the profit. Before I agree, I ask what the discount brings. Then I offer a trade: a smaller first release, faster payment or a longer contract. If management still wants to give it, that's fine, but then everybody knows what it costs."

Put your own example here: a price talk where you offered a trade, or where a discount hurt the project later.

**3. "Clients expect lower prices because of AI. What do you do?"**

> "I take the question seriously, because the pressure is real. But I don't promise a percentage that I haven't measured. The public results are mixed, and coding is only a part of our work. So I offer a fair way. We measure how long similar work takes, for about three months, and we look at quality too. If there's a real gain, we share it with the client. We also show the cost of the tools. That's safer for both than a big promise in the contract."

Put your own example here: a real measurement in your team, also if the gain was small.

## Check your understanding

**1. The cost is 750 credits, and you want a margin of 25%. What is the price?**

<details><summary>Answer</summary>

750 ÷ 0.75 = 1,000 credits. The markup is 250 ÷ 750, about 33%.

</details>

**2. Why does a day on a project cost more than a paid day?**

<details><summary>Answer</summary>

The company pays for all days, but only a part of them is worked for clients. With 80% utilisation, you divide the cost of a paid day by 0.8.

</details>

**3. Sandeep wants to take the reserve out. What is the right answer?**

<details><summary>Answer</summary>

"Which risk goes away?" The reserve can become smaller when a risk is removed, or when the client carries it. If the risks stay, only the money for them disappears.

</details>

**4. The final offer was 6% lower. Where did the money come from?**

<details><summary>Answer</summary>

Mostly from the margin, which fell from 25.0% to 20.2%. The effort and the cost stayed almost the same. In return, NeemTree got a calmer first release and payment for each release.

</details>

## Self-check

- Do I know the cost rate and the utilisation that my company uses for my role?
- Which work in my project is done by a senior person, but needs only a senior review?
- What could I ask for the next time somebody wants 5% off?

Next: who carries the risk after the price is agreed? See [contract models and change](#win-contracts).

## Sources

- Cabinet Office, UK, [Risk Allocation and Pricing Approaches](https://www.gov.uk/government/publications/the-sourcing-and-consultancy-playbooks/risk-allocation-and-pricing-approaches-guidance-note-html), updated November 2026: indexation and firm prices
- Reuters in The Business Standard, [AI reshapes India's IT services sector](https://www.tbsnews.net/world/ai-reshapes-indias-it-services-sector-contracts-clients-demand-more-less-1520956), 21 August 2026
- METR, [update of February 2026](https://metr.org/blog/2026-02-24-uplift-update): the mixed results on AI and coding speed
- The prices, rates and margins are numbers of the story. The formulas are general practice.
