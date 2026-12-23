LabFilm.kit("dp-cheatsheet", `
# dp-cheatsheet | ☂️ | A good umbrella, / a bad storm
@title ☂️ ⛈️
- An umbrella is good in the rain. In a storm, it breaks. Is it a bad umbrella? {shake 1}
@stall
r: In a design meeting, somebody wants to add a clever new pattern. {sign A clever new pattern}
j: A pattern is a known good answer, right? So more of them is better!
p: My umbrella is good for rain. In a storm, I close the stall. {table ☂️⛈️}
r: Exactly. Every pattern has a limit. After that, it isn't worth it. {sign Where does it stop?}
@map a 📱 App > b 💳 Payment
- Take the retry. It means: call again. If the trouble is short, that works. {a>b again}
- But now the payment service stays broken. Every new call only adds load. {no b} {a>b again} {shake b}
- So a circuit breaker stops the calls for a while. {cut a>b} {sign Circuit breaker: stop calling}
@compare 🔁 Retry | ✋ Breaker
- The two look alike. But their limits are different.
- A retry is for short trouble. {left Short trouble} {left Try again, later}
- A breaker is for long trouble. {right Long trouble} {right Stop for a while}
- Don't only ask what it does. Ask where it stops. {rule Don't only ask what it does. | Ask where it stops.}
@decide A small shop wants to split its app | 🛒
- Now you. A team wants to split one app into many services. Nobody can name the problem. What do you do?
A Split it now, to be ready = Then you run many parts, and nobody knows why. C is better: keep it simple.
B Split only half of it = That's still work without a reason. C is better: first a problem, then a pattern.
C* Keep it, add one timeout = Good choice! One app is enough. Only the payment call gets a limit for waiting.
@place | 🧩 One pattern | +🧩 Two patterns | +🥵 Tired team
- Each pattern is one more part to run and to understand. {hot 1}
- Two are fine. But a team can only carry so many. {show 2} {show 3}
@lesson ☂️ | Look for the limit first. | Similar names, different problems. | Know your storm
r: Look for the limit first.
j: And similar names can solve different problems.
p: Take the umbrella for rain. For a storm, close the stall! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
