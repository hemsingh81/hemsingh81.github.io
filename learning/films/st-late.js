LabFilm.kit("st-late", `
# st-late | 🧊 | The van / that waited for one man
@title 🚐 🧊 🐦
- An ice van must leave at four. But one man is still missing. {hop 1}
@scene office | Kiran, operations ; Rahul, data ; Sonu, ice van
- Four o'clock in Jaipur, and it's hot. There isn't enough ice for all forty carts. {sign 🧊 Who gets the ice?}
Rahul: The list is ready! Three carts were too warm this hour. {table 📋🧊}
Sonu: Good. Three stops, and then I'm back. {hop sonu}
- Half an hour later, a phone rings. It's Babu. {sign 📱 Where's my ice?}
Kiran: His line says three warm minutes. He says fifteen! {shake kiran}
@time 15:45 📵 No signal | 16:00 📋 The list | +16:05 📨 20 readings
- Babu was under a bridge. His readings couldn't get out. {hot 1}
- At four, the program closed the hour without them. {hot 2}
- They came five minutes later, and nobody was waiting any more. {show 3} {hot 3}
@stall
p: Then wait for him! Every evening, I also wait for my last guest.
j: And the others? Their tea gets cold!
r: That's the price, Neha. Early or complete. {table 🫖⏳}
@scene warehouse | Sonu, ice van ; Kiran, operations
- So on Friday, the program waits 20 minutes. {sign ⏳ 20 minutes}
Sonu: Your list is eating my ice. {look sonu}
Kiran: And today, Babu wasn't even missing! He was back before four. {shake kiran}
- {rule You never know that all are here. | You decide not to wait any longer.}
@decide One of forty is often late | 🚐
- Now you. What do you do?
A* Each cart gets its own hour = Good choice! Then only Babu's result waits for Babu.
B Wait until all are there = One goes home early, and you wait forever. A is better.
C Forget the late ones = Then you always forget the same man. A is better.
@lesson 🧊 | Waiting has a price | Measure who comes late | Let only one wait
r: Waiting has a price. Ask who pays it.
j: And look at who comes late. It's often the same one!
p: My last guest is always late. I know why. {hop thing}
- On the page, Rahul finds Babu a better place. And Babu says no.
`);
