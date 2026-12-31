LabFilm.kit("py-spark", `
# py-spark | 🐥 | The last / of two hundred
@title 📦 🐥 ❓
- Twenty computers work together. 199 of 200 pieces are finished. And then, nothing happens. Why? {hop 1}
@scene desk | Nisha, data engineer ; Rahul, looks after the cluster
Rahul: It's always the last one. Give it time! {sign 199 of 200}
Nisha: What's in the last one? {look nisha}
Rahul: I've never looked. {shake rahul}
@map a 🎫 Tickets > b 💻 19 computers ; a > c 🖥️ One computer
- Each ticket goes to the computer that its trip chooses. {a>b 1}
- But all the tickets without a trip have a zero. They all go to one place. {a>c 2} {hot c}
@stall
r: Gopal, what if everybody comes at five o'clock?
p: Then one queue is long, and the other stalls are empty. {table 🍵🍵🍵}
j: So another stall doesn't help? {sign Look at the queue}
@decide Who are the people with the zero? | 🎫
- Now you. What should Rahul do?
A* Look at them, and take another way for them = Good choice! They come from the village buses, and nobody writes down a trip there. The price still tells where they got out.
B Throw them out = Then it's fast, and a third of the people is missing. A is better: look first.
C Take a hundred computers = Then 99 of them wait for one. A is better: look first.
@bars How many things are on the list | Without the zero = 1247 = 1,247 | +Two ways = 1900 = 1,900
- Without the zero, the program takes four minutes, and 653 things are gone. {hot 1}
- With two ways, it takes six, and every thing is there. {show 2} {rule What goes in | must come out.}
@lesson 🐥 | Look at the last task | Count before you join | What goes in must come out
r: When one task hangs, I look at its key.
j: And I don't throw away what I don't know!
p: Quiet, please. Somebody's sleeping here. {hop thing}
- On the page, somebody asks for the box.
`);
