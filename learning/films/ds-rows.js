LabFilm.kit("ds-rows", `
# ds-rows | 📮 | There's no Sonu / in my list
@title 📞 📦 ❓
- A friendly man is on the telephone. He asks a small question. {hop 1}
@scene office | Pankaj, looks after two houses
- Good morning, my friend! A parcel for Sonu. Which room? {table 📞💻}
Pankaj: One moment. Neem House, room 3. {sign 🚪 Neem House, room 3}
- It took twenty seconds. The man never said his name. {dark}
@stall
j: But Sonu lives in another house. Not in one of Pankaj's!
r: So why could Pankaj see him at all? {sign 📋 All nine names}
p: In our hall, there are nine letter boxes. {table 📮✉️}
r: And your key opens all of them?
p: Only mine! I don't even know who got a letter today.
@map a 👤 Kavya > p 📜 Policy ; b 👤 Pankaj > p ; p > r 🗄️ Residents
- Now there's a rule at the table. It's called a policy. {hot p}
- For each row, it asks: is this your house? {p>r mine?}
@bars One question, two answers | Kavya = 4 = 4 rows | Pankaj = 5 = 5 rows | +The table = 9 = 9 rows
- Both type the same line. Kavya gets four, and Pankaj gets five. {hot 1} {hot 2}
- Nine people live there. No message says that some are missing. {show 3}
@decide The rent program suddenly finds 0 people | 🧾
- Now you. It says zero, and it says finished. What do you think?
A Everybody has moved out = Nine people, in one hour? Look at the rules first. B is better.
B* A policy is missing = Good choice! Closed rows bring no error. Only the number looks strange.
C The program is broken = It did its work. It just couldn't see anybody. B is better.
@place | 🔑 Closed table | 📮 Closed rows
- A closed table shouts. You get a red message. {no 1} {bubble 1 Denied!}
- Closed rows are silent. {still 2} {rule Write down the number, | and then count.}
@scene office | Kavya, looks after one house ; Pankaj, looks after two
Kavya: Good morning, my friend! A parcel for Sonu! {table 🍱💻}
Pankaj: I can't find a Sonu in my list. {sign 📋 0 rows} {hop pankaj}
- And that isn't even a lie.
@lesson 📮 | The rule stands at the table | It asks for each row | You can't tell what you can't see
r: Then nobody has to be suspicious on the telephone.
j: And if somebody asks your neighbour for your letters?
p: He'd have to say: which letters? {hop thing}
- On the page, somebody's mother stands at the gate, in the rain.
`);
