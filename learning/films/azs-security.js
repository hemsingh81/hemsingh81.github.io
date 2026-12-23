LabFilm.kit("azs-security", `
# azs-security | 🐕 | The dog barks, / the gate stops
@title 🐕 🚧
- A dog barks at night. Did the dog close the gate? {hop 1}
@stall
r: A customer asked HorizonCloud, how do you protect our data? They had 15 working days. {sign 📋 15 working days}
r: The team had a tool called Defender. It finds weak places, and gives alerts. {sign 🔔 Defender gives alerts}
j: Then we're safe. Defender stops everything!
p: My dog barks at everyone. But he can't close the gate. {table 🐕🚧}
@compare 🐕 Defender | 🚧 Azure Policy
- Two Azure tools sound the same, but they do different work.
- Defender for Cloud checks your setup, and watches for attacks. {left Checks and watches}
- Then it tells you. It doesn't stop the change. {left Tells you}
- Azure Policy holds your rules, and can refuse a bad change. {right Can say no}
- You need both. {hot left right}
@map a 🧑 Change > b 🚧 Policy > c 🗄️ Storage > d 🐕 Defender
- Somebody wants to make a storage open for everyone. By mistake. {a>b open?}
- The policy says no, before it happens. {hot b} {no a}
- And Defender still watches, for things that no rule knows. {hot d} {d>c watch}
- That's the pair to remember. {rule Defender detects, | Policy prevents.}
@decide The same alert, every week | 🔔
- Now you. Every week, Defender shows the same weak setting on new storage. What do you do?
A* Add a rule that refuses it = Good choice! Now the weak setting can't come back. First check what the rule would stop.
B Repair it by hand every week = That's kind work, but it never ends. A is better: a rule that refuses it.
C Turn off the alert = Then the problem stays, and nobody sees it. A is better: stop the cause with a rule.
@place | 🚧 The rule | +🔔 The alert | +🧑 The owner
- But this has a price. A strict rule can also stop good work, so test it first. {hot 1}
- And an alert helps only if somebody reads it. {show 2} {show 3}
@lesson 🐕 | Defender finds and tells. | Policy says no. | Keep the dog, and close the gate
r: Defender finds a problem, and tells you.
j: And Policy says no, before it happens.
p: I keep my dog. But at night, I also close the gate! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
