LabFilm.kit("react-state", `
# react-state | 📸 | You can't change / an old photo
@title 📸 🛒
- You take a photo of your shopping basket. Then you put an apple in. Is the apple in the photo? {hop 2}
@stall
r: PulseStream's biggest sale was running. A button should add three things to the cart. {sign 🛒 Button: plus three}
r: People tapped it. Only one thing came in. {num +1 | but it should be +3}
j: But the code says plus one, three times!
p: Three boys see the same photo. Each one says: make it two. What do you get? {table 📸🍎}
@place 1 | 📸 Cart: 1 | +🗒️ Make it 2 | +🗒️ Make it 2 | +🗒️ Make it 2
- In React, every drawing of the screen has its own photo of the data. It never changes. {hot 1}
- Three times, the code looks at this photo. Each time it reads one. {show 2} {show 3}
- So three times it says: make it two. And two is what you get. {show 4} {no 4}
@map a 🗒️ Add one > b 🗒️ Add one > c 🗒️ Add one > d 🛒 Cart: 4
- So don't say the result. Say what to do: take the last value, and add one. {hot a}
- Now each note builds on the one before. {a>b 2} {b>c 3}
- At the end, the cart is right. {c>d 4} {ok d}
@decide The cart shows items and a total | 🧾
- Now you. You already keep the list of items. What do you do with the total?
A* Work it out from the items = Good choice! It can never be wrong, because it always comes from the list.
B Save it next to the items = One day somebody changes only one of the two. A is better: work it out.
C Ask the server every time = It works, but every tap must wait. A is better: work it out from the items.
@compare 📸 A fixed photo | 🧾 It costs
- Nothing changes while your code runs. That's calm, and easy to test. {left Nothing moves} {left Easy to test}
- But you must make a new copy for each change. And the new value comes with the next photo. {right A new copy each time} {right You see it a bit later}
- That's the whole idea. {rule Don't change the photo. | Ask for a new one.}
@lesson 📸 | Each drawing has a fixed photo. | Say add one, not make it two. | Ask for a new photo
r: Every drawing of the screen has its own fixed photo.
j: So I say, add one. I don't say, make it two.
p: In my wedding photo I'm thin. I don't ask for a new one! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
