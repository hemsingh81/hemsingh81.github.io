LabFilm.kit("sec-zero-trust", `
# sec-zero-trust | 📸 | The stranger / in the wedding photo
@title 📸 🤵
- He's in every wedding photo. He ate two plates. But nobody knows him! {hop 2}
@stall
r: An outside tester checked our payment system. After four hours, he had four findings. {sign 🔎 4 hours, 4 findings}
r: Our inner services trusted everybody who was already inside. {sign 🏰 Inside means friend?}
j: Then build a higher wall!
p: The stranger is already at the table. What does the wall do? {table 🍛🤵}
@map a 📨 Request > b 🚪 Edge > c 🛂 Gateway > d ⚙️ Service
- Zero Trust says: your place proves nothing. Show who you are, every time. {hot a}
- The edge stops floods and bad traffic. The gateway asks for a valid login. {a>b request} {b>c request} {ok c}
- And the service asks: is this record yours? {c>d request} {hot d} {sign Each layer has its own job}
@place 1 | 🙋 Prove it | +🤏 Only a little | +🚧 Small rooms
- So check each request, also from inside. {ok 1}
- Give only the rights that are needed, and big rights only for a short time. {show 2} {bubble 2 For one hour}
- And split the network into small rooms. Then trouble stays in one room. {show 3} {hot 3}
@decide A call comes from inside | 🏢
- Now you. A call comes from your own network. Do you trust it?
A Yes, it's from inside = One lost laptop, and a stranger is inside too. B is better: ask for proof.
B* No, it must show a pass = Good choice! The pass says who it is, and what it may do.
C Yes, if the address is known = An address is only a place, not a person. B is better: ask for proof.
@compare 🛡️ Zero Trust | 🧾 It costs
- One mistake doesn't open the whole house. {left Damage stays small} {left Each call is checked}
- But there are more checks to build and to test. So go step by step. {right More to build} {right More to test}
- Remember this. {rule Inside is a place. | It isn't a proof.}
@lesson 📸 | Ask for proof, every time. | Give little, for a short time. | Who is this man?
r: Ask for proof, also from inside.
j: Give few rights, and keep the rooms small.
p: And the stranger? He says he's from the bride's side. Everybody says that! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
