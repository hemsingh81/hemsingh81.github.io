LabFilm.kit("sd-consistency", `
# sd-consistency | 👟 | Minus 340 / pairs of shoes
@title 👟 ❓
- Two shops, one basket. Both count correctly, and still the number is wrong. How? {hop 1}
@place 1 | 🏬 India | +🏬 Singapore
- Two regions sell the same 5,000 pairs of sneakers. {show 2} {sign 👟 5,000 pairs, on both screens}
- After each sale, one tells the other. {1>2 sold one}
- Then the line between them breaks, for 89 seconds. {sign 📡 89 seconds of silence}
- Both hear nothing. And both keep selling. {bubble 2 Sold!} {hot 1 2}
@scene control night | Suresh, keeps the site up ; Rajesh, founder ; Meera, CTO
- The line is back, and all the lights are green. {sign 🟢🟢 All green}
Rajesh: So, how many pairs are left? {look rajesh}
Suresh: Minus 340. {num −340 | pairs left}
- Nobody says a word. {dark}
Meera: Nobody counted wrong. We never told them what to do in the silence. {dark off} {look meera}
@stall
p: My brother and I sell from one basket. What if our phone is dead? {table 🧺📵}
@compare ✋ Stop and wait | 🏃 Keep selling
- One of you can stop. Then the number is right, but some people must wait. {left The number is right} {left Some people wait}
- Or you both go on. Everybody gets an answer, and perhaps no shoes. {right Everyone is served} {right Maybe no shoes}
@decide The line breaks. Shoes and likes are both counted | 👟❤️
- Now you. The two regions can't talk. What do you do with shoes, and with likes?
A* Strict for shoes, relaxed for likes = Good choice! An old like count hurts nobody. A missing shoe does.
B Strict for both = Then even a like must wait, or fail. A is better: be strict only where a mistake hurts.
C Relaxed for both = Then you sell shoes that don't exist. A is better: be strict with the shoes.
@scene home night | Priya, creator
- The next sale. The line breaks again, and this time Singapore waits. {table 🎨👟}
Priya: Last time, I said sorry to 340 people. Tonight, I say sorry to nobody. {look priya}
- Her page may show an old number. The checkout may not. {rule What you show can be old. | What you decide must be fresh.}
@lesson 👟 | The line will break one day. | Choose for each kind of data. | Decide with fresh numbers
r: One day, the line will break. So choose before that day.
p: And my brother asks me before he sells the last pair! {hop thing}
- On the page, each number in the company must answer one question: how old may you be?
`);
