LabFilm.kit("sre-otel", `
# sre-otel | 📹 | The camera was full / before the wedding
@title 📹 💒
- The uncle films everything: the car park, the chairs, the shoes. Then the bride comes. The camera is full! {shake 1}
@stall
r: One night, payments failed at PulsePay. We opened the screen. It showed nothing new. {sign 🖥️ Nothing since 22:41}
j: Did somebody switch it off?
r: No. The team wanted to keep every trace, the full trail of a request. {sign Keep everything!}
r: So the daily limit was reached, and the store closed its door. {sign ⛔ Daily limit reached}
p: Like the uncle! He has two hours of chairs, and no bride. {table 📹🪑}
@map a 📱 Apps > b 📮 Collector > c 🗄️ Store
- Now put a helper in the middle. It's called the Collector. {hot b}
- All apps send their trails there, in one common language: OpenTelemetry. {a>b trails}
- It waits until a request is finished. Then it decides what to keep. {b>c the best ones}
@decide A request has just started | 🎬
- Now you. You can't keep all the trails. When do you decide which ones to keep?
A At the start = You don't know yet which one will fail. B is better: decide at the end.
B* At the end = Good choice! Now you know if it failed or was slow. Those you always keep.
C Stop when the store is full = Then you're blind on the worst night. B is better: decide at the end.
@place ❌ Errors | 🐌 Slow ones | 😀 Normal
- So keep all the errors. {hot 1} {bubble 1 Keep all}
- Keep all the slow ones too. {hot 2} {bubble 2 Keep all}
- And of the normal ones, keep just 1 in 100. {bubble 3 Keep 1%}
- That's only about 2.5% of everything, and nothing important is lost. {num 2.5% | of all trails kept}
@compare 📹 Keep the best | 🧾 It costs
- You pay less, and you see the bad moments. {left A smaller bill} {left All errors are there}
- But you need the helper. And count the requests before you throw trails away. {right One more helper} {right Count first}
- Count everything. Keep what's unusual. {rule Count everything. | Keep what's unusual.}
@lesson 📹 | Decide at the end. | Keep errors and slow ones. | Save room for the bride!
r: Decide at the end, when you know what happened.
j: Keep the errors, the slow ones, and a few normal ones.
p: And tell the uncle: chairs don't get married! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
