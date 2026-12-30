LabFilm.kit("azs-data", `
# azs-data | 🚪 | Two doors, / one guest list
@title 🚪 📋 🚪
- This house has a very good guest list. At one of its two doors. {hop 2}
@scene office | Shweta, security ; Nisha, data and AI lead
Shweta: Who can read our learners' email addresses? {sign ✉️ Who can read them?}
Nisha: In Databricks? Only the support group.
Shweta: And in Fabric?
- Nisha looks. It takes a long moment. {look nisha}
Nisha: Every analyst. {shake shweta}
@stall
j: So the rule was broken!
p: At a wedding, my front door had a list. But forty hungry people came in through the kitchen. {table 📋🚪🍛}
@map a 📋 Databricks > b 📄 Hand copy > c 📊 Fabric
- In Databricks, the rule works. It hides the addresses. {ok a}
- But a report needed that table. So somebody made a copy by hand. {a>b copy}
- And the copy came to Fabric without the rule. {b>c all of it} {no b}
@place 👥 Same groups | +🧹 Clean table | +🔎 One test
- So now, both doors get the same groups. {hot 1}
- Fabric gets a clean table, without any addresses. {show 2}
- And after each change, somebody tries both doors. {show 3} {rule Rights don't travel. | Set them at both doors.}
@decide A report needs a table with a secret | 📊
- Now you. Fabric can't show a table with such a rule. What do you do?
A Copy it by hand = That's how it all started. The copy doesn't know your rule. C is better: build a clean table.
B Switch the rule off = Then everybody reads the addresses, in both places. C is better: build a clean table.
C* Build a clean table = Good choice! It has only what the report needs. No address, no secret.
@scene office | Shweta, security ; Nisha, data and AI lead
- A few weeks later, Shweta asks the same question. {sign ✉️ Who can read them?}
Nisha: The support group. In both. {hop nisha}
- And this time, she didn't have to look.
@lesson 🚪 | One rule for both doors. | A copy doesn't know your rules. | Who watches the kitchen door?
r: Two platforms are fine. Two answers aren't.
j: And no more copies by hand!
p: My list hangs in the kitchen now, too. {hop thing}
- On the page, you find out why the dashboard sleeps on Mondays.
`);
