LabFilm.kit("og-maintenance", `
# og-maintenance | 🚂 | Train in ten minutes, / station in an hour
@title 🚂 📱
- Your train leaves in ten minutes, says the phone. It's right! But the station is an hour away. {hop 2}
@stall
r: A computer model watched a big oil pump. It said: one part will fail in about 21 days. {sign ⏳ About 21 days}
j: Super! Repair it, and use the second pump.
r: The second pump was already open. It was waiting for the same part. {sign Two pumps, no part}
p: My list says: one bag of sugar. But what does the shelf say? {table 📋🥄}
@place 🖥️ In the system | 🗄️ On the shelf
- The system said: one part is here. {hot 1} {bubble 1 Stock: 1}
- But somebody took it at night, a year ago, and wrote nothing down. {no 2} {bubble 2 Empty!}
- A new part takes ten weeks. The warning was right, and it didn't help. {num 70 | days for the part, only 21 left}
@decide The part takes ten weeks | ⚙️
- Now you. The pump may fail in 21 days, or even in 10. What do you do?
A Build a better model = Then you know the exact day, and the shelf is still empty. C is better: find a part.
B Order one, and wait = It comes on day 70. That's too late. C is better: find a part nearby.
C* Borrow one from another plant = Good choice! It came on day 4. An engineer checked that it's really the same.
@map a 📦 Part > b 🔧 Pump B > c ⚙️ Pump A
- They repaired the open pump first. On day 8, it took over. {a>b day 4} {ok b}
- Only then they stopped the sick one. The part inside was really damaged. {b>c day 9} {hot c}
@compare 🧠 A better model | 📦 A fuller shelf
- A better model warns you earlier. That's slow and hard work. {left Warns earlier} {left Slow, hard work}
- Parts on the shelf cost money, and somebody must count them. But you can act. {right Costs money} {right You can act}
- So compare two numbers. {rule How many days do we have? | How many days do we need?}
@lesson 🚂 | How many days do we need? | Is the part really on the shelf? | Right warning, missed train
r: First ask how long it takes to act.
j: Then go and look at the shelf.
p: The phone was right. I still waved to the train! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
