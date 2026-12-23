LabFilm.kit("arch-story", `
# The MelaPass story | 🎟️ | One small shop, / 40,000 fans
@title 🎟️ 🏃 🏃
- One small ticket shop, and 40,000 fans in the same minute. Can that work? {hop 2 3}
@stall
r: It's two minutes before ten, on the day of a big ticket sale. {sign 09:58}
r: Nobody in the office talks. Everybody looks at one screen.
j: What can go wrong? Selling tickets sounds easy.
p: Selling tea is easy too. Until a whole train arrives at once. {table 🚆☕☕☕}
@map f 🧑‍🤝‍🧑 Fans > a 🖥️ One app > d 🗄️ Database
- MelaPass starts with one app and one database. {f>a ticket?}
- That's the right first choice. It's small, cheap and easy to change. {ok a d}
- At ten, everybody comes at once. One app, one database, one long queue. {no a d} {shake a}
@place | 🏪 One small shop | 👷 Rebuild it all? | 🧱 Add one thing?
- The shop grows, and the team wants to help. {hot 1}
- Some want to build everything new, with every famous pattern. {cool 1} {hot 2}
- Others want to add one thing, exactly where it hurts. Who is right? {cool 2} {hot 3}
@decide 40,000 fans, one minute | 🎟️
- Now you. The sale was slow, and the next one is bigger. What do you do first?
A Build everything new = That takes very long, and you'd solve problems you don't have yet. C is better: find what hurts, and fix that.
B Change nothing = The next sale is bigger, so the queue gets longer. C is better: find what hurts, and fix that.
C* Find what hurts, fix only that = Good choice! That's how MelaPass grows: one real problem, one pattern.
@compare 👍 It gets better | 👎 It gets harder
- But no pattern is free. Each one makes one thing better, and something else harder.
- More servers carry more fans, but they cost more. {left More fans fit} {right A higher bill}
- More parts can grow alone, but there's more to watch. {left Parts grow alone} {right More to watch}
- There's no always, and no never. It depends. {rule No always, no never. | It depends.}
@lesson 🎟️ | Start small and simple. | Add a pattern when it hurts. | Every pattern has a price
r: Start small and simple.
j: Add a pattern only when a real problem asks for it.
p: And every pattern has a price. Like my second kettle! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
