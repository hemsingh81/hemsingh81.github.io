LabFilm.kit("ng-a11y-i18n", `
# ng-a11y-i18n | 🚪 | The door / painted on the wall
@title 🎨 🚪
- It looks like a door. It even has a sign. But it doesn't open. {hop 2}
@stall
r: Our shop was going to launch in Europe. Some screens worked only with a mouse. {sign 🖱️ Only with a mouse}
j: Some people can't use a mouse, or can't see the screen. Let's add labels for them!
r: A label says what a thing is. It doesn't make it work. {sign A label only describes}
p: My nephew painted a door on the wall. Very beautiful. I hurt my nose! {table 🚪🎨}
@map a 📄 Page > b 🌳 Second tree > c 🔊 Reader
- From each page, the browser makes a second picture. It's the accessibility tree. {a>b page}
- A screen reader is a program that reads it aloud. It never sees your colours. {b>c Buy, button} {hot b}
- So this second tree must be right. Plain buttons fill it in for you. {ok b}
@place 🎨 Painted box | +🔘 Real button
- This box looks like a button. But on the keyboard, nothing happens. {no 1}
- A real button works with the keyboard, and the reader knows it. {show 2} {ok 2}
@decide The Buy box needs a mouse | 🖱️
- Now you. The launch is in six weeks, and Buy works only with a mouse. What do you do?
A Add a label to the box = Then the reader says button, but the keyboard still does nothing. C is better: a real button.
B Build a second, special shop = Then you look after two shops, and one gets old. C is better: one shop for everybody.
C* Use a real button = Good choice! Mouse, keyboard and screen reader all work, and you write less.
@compare 🔘 You get free | 🧭 You decide
- Plain buttons and fields bring a lot with them. {left Keyboard works} {left Reader knows it}
- But some work stays. When a small window opens, where does the user go? {right Where the focus goes} {right What is read aloud}
- So keep this order. {rule Plain buttons and fields first, | labels only describe.}
@lesson 🚪 | Take the real button. | Decide where the focus goes. | No painted doors
r: Take the real button. It already works.
j: And when the page changes, I decide where the user goes next.
p: And my nephew now paints windows. There, nobody hurts his nose! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
