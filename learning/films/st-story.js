LabFilm.kit("st-story", `
# st-story | 🚪 | Two times / on a label
@title 🚪 🏷️ 🏷️
- Behind a small door, there's a shelf. On each thing, there's a label with two times. {hop 1} {hop 2}
@scene office | Asha, sells kulfi ; Sonu, drives the ice van
- Asha puts kulfi sticks on the table. On each one, there's a temperature. {table 🌡️🌡️🌡️}
Asha: Say *now* when the box is getting warm. {look asha}
Sonu: Minus 8. Now!
Asha: Wrong. Somebody only opened the lid. {sign ❄️ Cold again} {shake sonu}
Sonu: And what comes next?
Asha: I don't know. It hasn't happened yet. {look asha}
@place | 🌡️ One | 🌡️ Two | 🌡️ Three | 🚐 Five: go!
- That's a stream. You only see what has come so far.
- One warm reading means little. {hot 1}
- Five in a row mean: drive! So the rule needs a memory. {hot 4} {sign Count to five}
@stall
p: I taste the milk before I sell the tea. The next morning, it doesn't help me! {table 🥛☕}
r: That's the question. Until when can you still do something? {sign Until when?}
@map a 🌡️ Box > b 📡 Sender ; b > c 📒 Log ; c > d ⚙️ Program ; d > e 📱 Message ; e > f 🚐 Help
- From the warm box to the bag of ice, there are six stations. {hot a} {a>b}
- At each one, time can get lost. {b>c} {c>d}
- And often, there is no message about it. {cut d>e}
@decide An alarm didn't reach anybody | 🔕
- Now you. Where do you look first?
A Into the program = Perhaps nothing ever came in there. C is better.
B Into the phone = That's the very end. There are five stations before it. C is better.
C* Into the log = Good choice! Is the event there, and in time? Then the trouble comes after it.
@time 14:20 🌡️ Warm | 15:30 🍦 Soup | +6:00 📄 Report
- One label is from cart 17. At 14:20, its box gets warm. {hot 1}
- At half past three, everything is soup. {hot 2}
- And the report comes the next morning, at six. {show 3} {rule When did it happen? | And when did somebody know it?}
@lesson 🚪 | You only see what has come so far | Look into the log first | Two times on each label
r: In a stream, you decide before you know everything.
j: And if nobody can do anything any more?
p: Then a report is enough, and you can sleep! {hop thing}
- On the page, you turn over the sticks yourself.
`);
