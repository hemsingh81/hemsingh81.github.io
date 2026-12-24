LabFilm.kit("sec-zero-trust", `
# sec-zero-trust | 📸 | The stranger / in the wedding photo
@title 📸 🤵
- He's in every wedding photo. He ate two plates. But nobody knows him! {hop 2}
@stall
j: Next time, build a higher wall around the party!
p: He's already at the table. What does the wall do? {table 🍛🤵}
@scene office | Sanjay, head of security ; Arjun, architect
- It's Monday, 08:50. Sanjay still has his coat on. {sign 🧥 Monday, 08:50}
Sanjay: Our tester needed four hours. Read this. {num 4 | holes in 4 hours}
Arjun: A stranger could change a merchant's payout limit? What did our service ask?
Sanjay: Nothing. The call said that it comes from inside. {look sanjay}
- And everybody inside was a friend. {dark}
@map a 📨 Call > b 🚪 Edge > c 🛂 Gateway > d ⚙️ Service
- Now every door has its own question. The first one asks: are you too many? {a>b hello} {ok b}
- The second one asks for a pass. {b>c pass?} {ok c}
- And the service asks: is this your money? That's called Zero Trust. {c>d mine?} {hot d}
@decide A call comes from inside | 🏢
- Now you. A call comes from your own network. Do you let it in?
A Yes, it's from inside = One lost laptop, and a stranger is inside too. B is better: ask for a pass.
B* Only with a pass = Good choice! The pass says who it is, and what it may do.
C Yes, if the address is known = An address is a place, not a person. B is better: ask for a pass.
@bars Admin, day and night | Before = 14 = 14 | +Now = 2 = 2 for emergencies
- People have doors too. 14 of them could do everything, day and night. {hot 1}
- Now they ask first. Amit gets two hours, and then it ends. {show 2}
@scene office | Rajesh, CEO ; Sanjay, head of security
Rajesh: So many doors! Doesn't that make us slow? {table 🚪🚪🚪}
Sanjay: A little. And somebody must look after each one. {look sanjay}
Rajesh: And the call from inside?
Sanjay: It had no pass. So nothing opened. {rule Inside is a place. | It isn't a proof.}
@lesson 📸 | Ask for proof, every time. | Few rights, for a short time. | Who is this man?
r: Ask for proof, also from inside.
j: Give few rights, and only for a short time.
p: He says he's my wife's uncle. My wife says, he's mine! {hop thing}
- On the page, somebody wants a second lock on every inside door. The answer is a surprise.
`);
