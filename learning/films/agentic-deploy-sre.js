LabFilm.kit("agentic-deploy-sre", `
# agentic-deploy-sre | ⛵ | The weatherman / doesn't steer the ship
@title 🌦️ ⛵
- He sees the storm before everybody else. So should he also take the wheel? {hop 1}
@scene home night | Vikram, co-founder
- 01:07. A warning goes out. The shops of 212 brands show errors. {table 📱} {sign 📩 01:07, a warning}
- It goes into a folder that the team reads on Mondays. {dark}
- At 06:52, Sunita calls. A customer has sent eleven messages. {dark off} {sign ☎️ 06:52, Sunita}
Vikram: Eleven? How long has it been broken? {shake vikram}
- Almost six hours. And it was nobody's job to look. {num 6 | hours, and nobody looked}
Vikram: We're six people. Can an AI agent be our night watch? {look vikram}
@stall
j: Yes! Give it all the keys. It never sleeps.
p: The radio tells the fisherman about the storm. But the radio doesn't sail. {table 📻⛵}
@place 1 | 🤖 Agent reads | +📏 Code decides | +🧑 Person acts
- So they cut the night watch into three. The agent reads everything, and explains. {hot 1}
- Fixed code checks the limits. The same numbers always give the same answer. {show 2} {1>2 numbers}
- And only a person changes the live system. {show 3} {2>3 yes or no}
@decide 3 at night, the new version fails | 🌙
- Now you. The agent has found the cause, and a repair is possible. What do you do?
A* Go back to the old version = Good choice! The old one worked yesterday. The repair can wait for the morning.
B Put a new repair live = It's new code, and everybody is tired. A is better: go back first, repair by day.
C Let the agent decide = It can be sure and still be wrong. A is better: a person goes back to the old version.
@time 01:02 📈 Trouble | +01:05 📱 Ritu's phone | +01:12 🤖 A report | +01:16 ✅ Quiet
- The same night, played again. Now only 10% of users get the new version. {hot 1}
- And now it's somebody's week. Ritu's phone rings. {show 2} {shake 2}
- Seven minutes later, the agent names the change that did it. {show 3} {hot 3}
- Ritu taps one button, and sleeps again. {show 4} {ok 4} {sign 11 minutes, not 6 hours}
- So everybody has one job. {rule Agents read, code decides, | people change the live system.}
@lesson 🌦️ | Agents read and explain. | Fixed code checks the limits. | People hold the wheel
r: Let the agent read, and let fixed code check.
j: And it must be somebody's job to look.
p: Listen to the weatherman. But please don't let him steer! {hop thing}
- On the page, both nights run again, minute by minute.
`);
