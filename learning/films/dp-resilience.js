LabFilm.kit("dp-resilience", `
# dp-resilience | ☎️ | Please hold / the line
@title ☎️ ⏳
- "Please hold the line." You wait, and wait. Can you do anything else? {shake 1}
@stall
r: One morning, a delivery company needed 30 seconds for each answer. {sign 🚚 30 seconds per answer}
r: And at NexusCommerce, the whole shop stood still. {sign 🛒 Everything stops}
j: But it was only slow! Broken is worse, no?
p: If a man says no, he goes. If he thinks for an hour, my stall is blocked! {table 🧍⏳}
@map a 🛒 Shop > b 🚚 Delivery ; c 📖 Old orders > a
- For each call, one worker in the shop program waits for the answer. {a>b price?}
- The answer doesn't come. So the worker holds the line. {hot b}
- Soon all workers wait. {shake a} {num 11,000 | tasks wait in the queue}
- Now even other pages stand still. {c>a show me} {no a}
@place | ⏱️ Timeout | +🔁 Retry | +✋ Breaker | +🧱 Bulkhead
- First, limit the waiting. That's a timeout. {hot 1}
- Then try again, but later, and only a few times. {cool 1} {show 2}
- If the trouble lasts, a circuit breaker stops the calls for a while. {show 3}
- And a bulkhead gives each partner only a small share of the workers. {show 4}
- Limit the waiting first, then try again. {rule Limit the waiting first, | then try again.}
@decide Time is over, still no delivery price | 🚚
- Now you. The time limit is over. There's no delivery price. What does the buyer see?
A A price of zero = That looks nice, but it isn't true. B is better: an honest estimate.
B* An estimate, and we say so = Good choice! The buyer can go on, and knows it's not final.
C The waiting sign, a bit longer = Then the line stays busy. B is better: an honest estimate.
@compare ⏱️ It helps | 🧾 It costs
- One slow partner can't stop the whole shop now. {left Other pages still work}
- But after a timeout, you don't know if it worked. {right No answer: we don't know}
- And too many retries hurt a tired partner. {right Retries add load}
@lesson ☎️ | Slow is worse than broken. | So limit the waiting first. | Hang up in time
r: Slow can be worse than broken.
j: So limit the waiting, and retry with care.
p: And when nobody answers, hang up. I have customers! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
