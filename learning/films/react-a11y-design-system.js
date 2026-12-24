LabFilm.kit("react-a11y-design-system", `
# react-a11y-design-system | 🚪 | The door that was / only painted
@title 🚪 🎨
- Somebody painted a door on a wall. It looks perfect. Now try to go through it. {shake 1}
@scene office | Simran, designer ; Rajesh, CEO
- The big meeting room. Simran unplugs the mouse. {table 💻🖱️}
Simran: I'd like to buy a hoodie. With the keyboard. {table 💻} {look simran}
- She presses Tab, again and again. 23 times. {sign ⌨️ 23 times}
Simran: Here's the Buy button. And where was the size?
Rajesh: In that box. You jumped over it.
Simran: I didn't. The page did.
- The room goes quiet. {dark}
@map a 👕 Size box > b 🔊 Reader > c 🎧 Tester
- In Madrid, a blind tester wants the hoodie, too. A program reads the page aloud. {a>b size?}
- They hear: Medium, group. Nothing says that you can open it. {b>c Medium, group}
- So they stop. A customer with money leaves the shop. {cut b>c}
@compare 🎨 Painted box | 🔘 Real button
- Our box only looks like a button. The mouse works. The keyboard doesn't. {left Mouse: yes} {left Keyboard: no}
- The web has real ones. They work with both, and they say their name. {right Mouse and keyboard} {right Says its name}
@decide 212 problems, and seven weeks | 🔍
- Now you. What do you do with the painted box?
A Put a label on it = The label says button, but the keyboard still does nothing. B is better: take a real one.
B* Take a real one = Good choice! Keyboard, name and state come with it. And you have less code.
C Buy a tool that hides it = Then a toolbar stands on top of a broken page. B is better: take a real one.
@scene office | Rajesh, CEO ; Simran, designer
- The same room. This time, Rajesh sits at the keyboard. {table 💻}
Rajesh: Tab. Arrow. Medium. Enter. I've bought a hoodie! {hop rajesh}
Simran: Thank you, dear customer. That's 1,299 rupees. {sign 🧾 1,299 rupees}
- {rule Take the real button first, | then add the paint.}
@lesson 🚪 | Use the web's own parts first. | Unplug the mouse, and try it. | No painted doors
r: Use the web's own buttons and lists first.
j: Then unplug the mouse, and buy something.
p: My neighbour painted a window. He still asks why no air comes in! {hop thing}
- On the page, you count what a real button brings you for free.
`);
