LabFilm.kit("az-ops-hybrid", `
# az-ops-hybrid | 🪴 | The plant / that everybody watered
@title 🪴 💧
- Everybody thought that somebody waters the plant. How is the plant? {shake 1}
@stall
r: AetherCorp tested its backups. A backup is a safe copy of a server. {sign Backup test}
r: 23 live servers had no backup at all. {sign 23 without a backup}
j: Someone forgot to click. We must remind people!
p: Our street has one plant. Everybody thought the neighbour waters it. {table 🪴💧}
@map a 👷 Person > c 🖥️ Server > d 💾 Backup ; +b 🤖 Pipeline > c
- Before, a person made each server by hand in the Azure portal. {a>c make}
- There was a small box: enable backup. People clicked it, from habit. {c>d copy} {ok d}
- Then a pipeline, an automatic helper, made the servers. Good and fast. {show b} {b>c new}
- But nobody told it about the habit. {no d} {hot b}
@place | 🖥️ New server | +📏 Rule | +💾 Backup
- So don't remind people. Give the habit to a rule. {hot 1}
- Azure Policy looks at every new server. {cool 1} {show 2} {1>2 new}
- No backup? The rule adds it, on day one. {show 3} {2>3 add}
- The same way works for updates and logs. {rule An old habit goes away? | Write a rule for it.}
@decide How do you know every server has a backup? | 💾
- Now you. The boss asks: does every server have a backup? How do you answer?
A Ask every team = Each team thinks that it's fine. They thought so before. B is better: ask Azure itself.
B* Ask Azure with a query = Good choice! A query is a question to the system. You get a list of the servers without a backup.
C Trust the new rule = The rule is good, but old servers may need a repair run. B is better: ask, and see the list.
@compare 👍 You get | 🧾 You pay
- Now the protection is there from the first day. {left Safe from day one}
- But copies cost money, and the rule needs an owner. {right Copies cost money} {right A named owner}
- The old servers in Leeds can join too, with Azure Arc. {left Leeds joins too}
@lesson 🪴 | Safe from the first day. | Prove it with a query. | One name per job
r: Protection must be there from the first day.
j: Prove it with a query, and give every job one owner.
p: The plant is mine now. It has a name too! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
