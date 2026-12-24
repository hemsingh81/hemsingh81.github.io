LabFilm.kit("dp-cheatsheet", `
# dp-cheatsheet | ☂️ | A good umbrella, / a bad storm
@title ☂️ ⛈️
- This umbrella is great in the rain. In a storm, it breaks. Is it a bad umbrella? {shake 1}
@compare 🔁 Retry | ✋ Circuit breaker
- People mix up these two. One calls again. The other stops the calls. {left Calls again} {right Stops the calls}
- A retry is for short trouble. A breaker is for long trouble. {left Short trouble} {right Long trouble}
@scene office | Rohan, junior developer ; Kiran, on call
- The review starts in five minutes. {sign ⏰ 5 minutes left}
Rohan: Our delivery partner ShipWise fails sometimes. So I'll add a retry? {table 📄☕}
Kiran: Does it fail for a second, or for ten minutes? {look kiran}
- Good question. Rohan looks at the paper. Nothing about that. {look rohan}
@map a 🛒 Checkout > b 🚚 ShipWise
- One call gets lost. Call again, and it works. {a>b again} {ok b}
- But now ShipWise is down. Every new call makes it worse. {no b} {a>b again} {shake b}
- So the breaker stops the calls for a while. {cut a>b} {sign Circuit breaker: stop calling}
- Don't only ask what it does. Ask where it stops. {rule Don't only ask what it does. | Ask where it stops.}
@decide ShipWise is down for ten minutes | 🚚
- Now you. The buyers still want to order. What should checkout do?
A* Stop calling, and use a plan B = Good choice! The buyer reads "delivery date to follow". The order goes through.
B Call again, more often = Then ShipWise gets more calls exactly when it's weak. A is better: stop for a while.
C Wait until ShipWise answers = Then every buyer waits too. A is better: stop for a while.
@scene office | Vikram, CTO ; Rohan, junior developer
Vikram: So, what does this breaker do for us? {table 📄☕}
Rohan: It helps in long trouble. Without a plan B, it only fails faster. {sign Its limit: no plan B}
Vikram: You told me the limit before I asked. I like this meeting! {hop vikram}
@lesson ☂️ | Look for the limit first. | Similar names, different problems. | Know your storm
r: Look for the limit first.
j: And similar names can solve different problems.
p: Umbrella for rain. In a storm, close the stall! {hop thing}
- On the page, every pattern has one line, and its limit.
`);
