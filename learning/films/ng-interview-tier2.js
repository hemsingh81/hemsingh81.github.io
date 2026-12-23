LabFilm.kit("ng-interview-tier2", `
# ng-interview-tier2 | 🏋️ | The gym / that nobody visits
@title 🏋️ 💸
- One visit in January. And he still pays, every month. {hop 2}
@stall
r: Here's an interview question from real life. A staff page is open all day. After six hours, it crashes. {sign 💥 After six hours}
j: Then we close it at lunch, and open it again!
r: That helps today. But what fills the memory? {sign What fills the memory?}
p: My brother joined a gym. He went once. He still pays, because he never said stop! {table 🏋️💸}
@map a 📡 News > b 🖼️ Screen 1 ; a > +c 🖼️ Screen 2 ; a > +d 🖼️ Screen 3
- A screen says: tell me when there's something new. That's called subscribing. {a>b news}
- The user closes it, and opens the next one. {show c} {a>c news}
- But the first screen never said stop. It stays in memory, and still listens. {show d} {a>b news} {hot b}
@place 🖼️ Open | 🚪 Close | +🛑 Say stop
- A screen opens, and later it closes. Something is missing. {hop 1 2}
- When it closes, it must say: stop, I'm gone. Angular can do that for you. {show 3} {sign takeUntilDestroyed} {ok 3}
@decide Why does the page crash? | 🎓
- Now you. The interviewer asks this. What do you say first?
A* What goes wrong = Good choice! Closed screens still listen. Then you give the fix, and its price.
B The name of a command = Then they ask why, and you stand there. A is better: first say what goes wrong.
C Buy more memory = Then it crashes a bit later. A is better: find out what goes wrong.
@compare 🛑 With a stop | 🧾 It costs
- Now the page can stay open all day. {left Memory stays small} {left Open all day}
- It's one more line each time, and it's easy to forget. {right One more line} {right Easy to forget}
- It's true for screens, and for gyms. {rule What you start, | you must also stop.}
@lesson 🏋️ | Say what goes wrong. | Then the fix, and its price. | Leave the gym
r: Say what goes wrong. Then the fix, and what it costs.
j: And every screen says stop before it goes.
p: My brother left the gym at last. It was his second visit! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
