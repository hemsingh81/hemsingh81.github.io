LabFilm.kit("services-observability", `
# services-observability | 🐜 | One ant / with a tall hat
@title 🐜 🎩
- Thousands of ants run around. You must follow only one. How? Give it a tall hat! {hop 2}
@stall
r: On a Saturday evening, one family's dinner order failed. {sign 🍛 The order failed}
r: Five teams looked into their logs. Each one said: not us! {sign 🤷 Not us!}
j: Then we need more logs.
p: More ants? I'd rather give one of them a hat. {table 🐜🎩}
@map a 🚪 Front door > b 🛒 Orders > c 💳 Payment > d 🏷️ Coupons
- At the front door, each request gets a number. It's called a trace ID. {hot a} {sign 🎩 One number for the whole trip}
- Every service passes it on, and writes it in its logs. {a>b 🎩} {b>c 🎩} {c>d 🎩}
- Now one search shows the whole trip, from start to end. {hot b} {hot c} {hot d}
@place 📞 Call | +📬 Queue | +🌙 Night job
- A normal call passes the number on. That's the easy part. {ok 1}
- But in a queue, it often gets lost. {show 2} {no 2} {bubble 2 Where's my hat?}
- In a background job too. So test every way. {show 3} {shake 3}
@decide Many red lines in the trip | 🔎
- Now you. You see the whole trip, and many services show errors. Where do you look first?
A At the loudest service = It may only suffer from another one. B is better: find the first failure.
B* At the first step that failed = Good choice! The other errors often only follow from it.
C At all of them together = That takes long, and you lose the way. B is better: find the first failure.
@compare 🎩 One number | 🧾 It costs
- You find the place, and no team must defend itself. {left The whole trip} {left The first failure}
- But all this data costs money. So keep only a part, and no personal details. {right Data costs money} {right No personal details}
- Remember this. {rule One number, | from the door to the end.}
@lesson 🐜 | One number for the whole trip. | Find the first failure. | Don't lose the hat
r: Give each request one number, and pass it on everywhere.
j: Then look for the first step that failed.
p: And the ant? It's in my sugar. The hat looks good! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
