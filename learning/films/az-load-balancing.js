LabFilm.kit("az-load-balancing", `
# az-load-balancing | 🍕 | The phone book / brings no pizza
@title 📒 🍕
- You're hungry. The phone book knows every pizza shop. But it brings nothing. {hop 1}
@scene desk | Geeta, planner in Rotterdam
- Rotterdam, 08:40. It rains, and Geeta looks for her containers. {table 💻📋} {sign ☔ 40 containers to find}
Geeta: One pin on the map. One! Where are the others? {look geeta}
- She waits. One. Two. Three. Four. {num 4 | seconds for one map}
Geeta: I'm writing to them. "It's always fast when you show it in Manchester."
@bars The same page | Manchester = 1 = under 1 second | +Rotterdam = 4 = 4 seconds
- She's right. In Manchester, it's there at once. {hot 1}
- In Rotterdam, it isn't. {show 2} {hot 2}
@map a 👩 Geeta > b 📒 Phone book ; a > c 🖥️ Near copy > d 🗄️ Far data
- So the company builds a copy near her, and adds Traffic Manager. {hot c}
- That's a phone book. It gives her an address, and no more. {a>b where?} {b>a there!}
- And the copy asks the data in England, 40 times for one map. {c>d 40 times} {hot d}
@decide What stands in front? | 🌍
- Now you. Users sit in many countries. What do you put in front?
A* A door near every user = Good choice! It's called Front Door. It's close to her, and it reads and carries the request itself.
B A better phone book = You get a better address. But a book never carries a request. A is better: a door near every user.
C One big gate in England = It reads the request, but Geeta's way stays long. A is better: a door near every user.
@map a 👩 Geeta > b 🚪 Front Door > c 🖥️ Near copy > +d 🗄️ Near data
- Now her request enters in Amsterdam. {a>b my map?} {b>c my map?}
- And a copy of the data, for reading, moves close too. {show d} {c>d}
- Both were needed. {ok d} {rule A near door is half the way. | The data must be near too.}
@scene desk | Geeta, planner in Rotterdam
Geeta: Forty pins. Forty! I'm writing to them again. {table 💻📍📍📍}
Geeta: This time, I only write: thank you. {hop geeta}
@lesson 🍕 | Where are the users? | Who carries the request? | Then choose
r: First ask where the users are.
j: Then ask who really carries the request. The name doesn't tell you.
p: And if you're hungry, call the boy with the bicycle! {hop thing}
- On the page, a second quick fix locks the front, and leaves a side door open.
`);
