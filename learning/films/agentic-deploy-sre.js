LabFilm.kit("agentic-deploy-sre", `
# agentic-deploy-sre | ⛵ | The weatherman / doesn't steer the ship
@title 🌦️ ⛵
- He sees the storm before everybody else. So should he also take the wheel? {hop 1}
@stall
r: At SwiftLaunch, a new version went live at night. Everybody got it at once. {sign 100% of users, at once}
r: One wrong line. Soon the shops of 212 brands showed errors. {sign 212 brands, all with errors}
j: Then give an AI agent the keys! It never sleeps.
p: The radio tells the fisherman about the storm. But the radio doesn't sail. {table 📻⛵}
@place 1 | 🤖 Agent reads | +📏 Code decides | +👩‍💼 Person acts
- So split the work in three. The agent reads everything, explains, and writes drafts. {hot 1}
- Fixed code checks the limits. The same numbers always give the same answer. {show 2} {1>2 numbers}
- And only a person changes the live system. {show 3} {2>3 yes or no}
@map a 👥 Users > b ✅ Old version ; a > c ✨ New version
- The new version first gets a small share of the users. This is called a canary. {a>b most} {a>c a few}
- Too many errors? The code stops it. {no c} {sign Over the limit: stop}
- And the agent explains what went wrong. Most users saw nothing. {ok b} {sign The agent explains why}
@decide 3 at night, the new version fails | 🌙
- Now you. The agent has already written a repair. What do you do?
A Put the repair live now = It's new code, and everybody is tired. C is better: go back first, repair by day.
B Let the agent decide = It can be wrong, and nobody checks it. C is better: a person goes back to the old version.
C* Go back to the old version = Good choice! The old one worked yesterday. The repair waits as a draft for the morning.
@compare 🤖 Agent | 🧑 Person
- The agent is quick with a mountain of alerts. {left Reads 340 alerts} {left Writes a draft}
- You still need somebody who says yes. That takes time. {right Says yes or no} {right Holds the keys}
- So remember who does what. {rule Agents read, code decides, | people change the live system.}
@lesson 🌦️ | Agents read and explain. | Fixed code checks the limits. | People hold the wheel
r: Let the agent read, and let fixed code check.
j: And the keys stay with a person.
p: So listen to the weatherman. But please don't let him steer! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
