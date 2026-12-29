LabFilm.kit("ds-own-keys", `
# ds-own-keys | 🔑 | The neighbour who only / fed the goat
@title 🐐 🔑 🎁
- A neighbour feeds a goat for one weekend. And then he knows too much. {hop 3}
@stall
p: I gave him my keys, so that he can feed Moti. {table 🐐🥬}
j: That was nice of him!
p: All my keys. For the shed, the house, and the cupboard. {sign 🔑🔑🔑 All of them}
p: He was looking for a bucket. He found my wife's birthday present. {table 🪣🎁}
@scene home | Pankaj, looks after two houses ; Kavya, looks after one
- In Chaabi Ghar, a washing plan hangs on the fridge. It should show names and rooms. {table 🧺📄}
Kavya: Why does it say what Radha pays? {sign 📄 Eight columns} {look kavya}
Pankaj: I only asked for the list! {shake pankaj}
- Nobody was curious. The key was too big. {dark}
@map a 👤 Kavya > o 🔑 Office ; b 👤 Pankaj > o ; c 📺 Screen > o ; o > t 🗄️ All tables
- They all use one login. It's called office. {hot o}
- So the database sees one person, and shows everything. {o>t}
- And if you change the password? Then nobody can work. {no a b c}
@decide Pankaj needs names and rooms | 🔑
- Now you. What does he get?
A* His own name, one small key = Good choice! He can do his work, and the secret stays closed.
B The new password, but he promises = He's honest. But he was honest yesterday, too. A is better.
C Nothing at all = Then he knocks at every door, or he finds a way around the lock. A is better.
@place | 👤 Pankaj | 🗝️ Ring: houses | 📋 Rooms | 👛 Rent
- Each person has a name. The work has a ring. On the ring, there are keys. {hot 1} {hot 2}
- This ring opens the rooms. {2>3} {ok 3}
- And the rent? Denied. {no 4} {rule Give what the work needs, | and nothing more.}
@scene home night | Kavya, looks after one house ; Pankaj, looks after two
Pankaj: Shall we test it? I'm asking for the rent. {table 💻}
- One red line comes back. Permission denied. {sign ⛔ Permission denied}
Kavya: I've never been so happy about an error! {hop kavya}
@lesson 🔑 | One name for each person | One ring for each kind of work | Then pull at the door
r: Honest people make mistakes, too. A small key makes them small.
j: So what does your neighbour get next time?
p: The key to the shed. And a present of his own! {hop thing}
- On the page, a new password stops the lunch of a whole house.
`);
