LabFilm.kit("og-maintenance", `
# og-maintenance | 🚂 | Train in ten minutes, / station in an hour
@title 🚂 📱
- Your train leaves in ten minutes, says the phone. It's right! But the station is an hour away. {hop 2}
@scene plant | Nikhil, AI models ; James, maintenance manager ; Rohan, junior developer
- An oil field. A computer model watches a big pump. {sign 📈 It shakes more and more}
Nikhil: Our first real warning! One part will fail in about 21 days. {sign ⏳ About 21 days}
Rohan: Then we repair it, and use the second pump.
James: The second pump is open. It waits for a part.
Rohan: Which part?
James: The same one. {look james}
@scene desk | Kavita, staff engineer ; James, maintenance manager ; Nikhil, AI models
Kavita: But the system says: one is in the store! {sign 🖥️ In stock: 1}
- They walk over. Under the label is a very clean, empty place. {sign 🏷️❌ Nothing there}
- Somebody took it at night, and wrote nothing down.
James: And a new one takes ten weeks. {look james}
@bars Now count the days | We have = 21 = 21 days | +The new part needs = 70 = 70 days
- The pump gives us 21 days, perhaps only ten. {hot 1}
- The part needs 70. {show 2}
- The warning was right. And it was too late. {rule How many days do we have? | How many days do we need?}
@stall
j: Then the model must warn earlier!
p: My list says: one bag of sugar. But what does the shelf say? {table 📋🥄}
r: They counted 200 parts. For 23 of them, the list was wrong. {sign 23 of 200 were wrong}
@decide The part takes ten weeks | ⚙️
- Now you. The pump may fail in 21 days. What do you do?
A Build a better model = Then you know the exact day, and the shelf is still empty. C is better: find a part.
B Order one, and wait = It comes on day 70. That's too late. C is better: find a part nearby.
C* Borrow one from another plant = Good choice! An engineer checks that it's really the same.
@time Day 4 📦 Borrowed | +Day 8 ✅ Pump two | +Day 9 🔧 Pump one
- The part comes on day 4. It goes into the open pump, not into the sick one. {hot 1}
- On day 8, this pump takes over. Only then they open the sick one. {show 2 3} {hot 3}
- The part was really damaged! And the plant that helped? No spare part until day 70. {sign 📦 No spare until day 70}
@lesson 🚂 | How many days do we need? | Is the part really on the shelf? | Right warning, missed train
r: First ask how long it takes to act.
j: Then go and look at the shelf.
p: The phone was right. I still waved to the train! {hop thing}
- On the page, you find out why they didn't repair the sick pump first.
`);
