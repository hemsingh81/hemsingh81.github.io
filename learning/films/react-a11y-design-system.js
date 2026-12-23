LabFilm.kit("react-a11y-design-system", `
# react-a11y-design-system | 🚪 | The door that was / only painted
@title 🚪 🎨
- Somebody painted a door on a wall. It looks perfect. But what happens when you push it? {shake 1}
@stall
r: PulseStream had seven weeks before its global launch. Then a check found 212 problems. {sign 🔍 212 problems}
r: Without a mouse, you couldn't even choose a size. {sign ⌨️ No mouse? No hoodie}
j: But our size box looks beautiful!
p: My neighbour painted a window on his wall. Does any air come in? {table 🪟🎨}
@compare 🎨 Painted box | 🔘 Real button
- A clickable box only looks like a button. The mouse works, the keyboard doesn't. {left The mouse works} {left No keyboard}
- The web's own button brings the keyboard with it. {right The keyboard works}
- And a screen reader, a tool that reads pages aloud, knows its name. {right It says its name} {ok right}
@map a 📄 Page > b 🔊 Reader > c 👩 User
- For a real button, she hears its name and its job. {a>b button} {b>c Pay, button}
- For a painted box, she hears only a word. She can't know that it does something. {a>b box} {no b}
- Extra labels, called ARIA, can change the meaning. They never add the behaviour. {sign ARIA: a label, not a motor}
@decide A pop-up window closes | 🪟
- Now you. She works with the keyboard, and she closes a pop-up. Where should the keyboard be now?
A At the top again = Then she must find her place from the beginning. C is better: back where she was.
B Nowhere, she can click = But maybe she can't use a mouse. C is better: back where she was.
C* Back where she was = Good choice! The pop-up gives the keyboard back to the button that opened it.
@place 1 | 🔘 One button | +🌙 Dark mode | +👥 Real people
- Build this button once, and share it with every team. Colours get names, so dark mode is easy. {show 2} {hot 1}
- The price? Tools find a missing label. Only people can say if it makes sense. {show 3} {hot 3}
- So start with the real thing. {rule Use the real button first, | then add the paint.}
@lesson 🚪 | Use built-in parts first. | Give the keyboard its place back. | No painted doors
r: Use the web's own buttons, links and fields first.
j: When something closes, give the keyboard its place back.
p: And I knocked on that painted window for years. Nobody ever opened! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
