LabFilm.kit("dp-geode-stamps", `
# dp-geode-stamps | 🏦 | The best Monday, / the worst Monday
@title 🏦 🌱 🏪
- Spring is here! The biggest customer has a wonderful Monday. And that ruins everybody else's. {shake 3}
@place | 🏬 Mary's chain | +🗄️ One database | +🏪 Small shops
- At nine, Mary's 600 stores order plants. All at the same time. {hot 1}
- They all use one database. Mary's stores take 70 percent of it. {show 2} {1>2 orders} {hot 2}
- And the small shops? They stand behind her. {show 3} {shake 3}
@scene home | Geeta, paint supplier
Geeta: Fourteen seconds. I only want to see my orders! {sign ⏳ 14 seconds}
Geeta: And now it says: try again. {look geeta}
- She has done nothing wrong. {dark}
@scene control | Kiran, on call ; Divya, head of product
Divya: So Mary's stores take too much? Then slow them down! {sign 📈 09:20}
Kiran: They're inside the contract. Nothing is broken. {shake divya}
@stall
j: Then we build one bigger system for everybody!
p: And one bigger queue? When the bank in the next town is full, mine is quiet. {table 🏦🏦}
@map a 🏬 Mary's chain > b 🖥️ System 1 ; c 🏪 Small shops > b ; c > +d 🖥️ System 2
- So they make a full copy, with its own database. Such a copy is called a stamp. {show d} {cut c>b}
- The next rush stays where it is. {a>b orders} {c>d order} {ok d}
@decide Two regions change the same order | 📝
- Now you. Two copies can change the same order at the same moment. Forty pallets, or 400? What do you do?
A The latest change wins = Then the other change is gone, and nobody sees it. B is better: one writer.
B* One writer for each order = Good choice! Every copy works, but each order has only one home.
C Switch one copy off = Then its customers have nothing near them. B is better: one writer for each order.
@scene home | Geeta, paint supplier
Geeta: Monday, nine o'clock. My orders are here. {sign 📬 All here} {hop geeta}
- Is Mary having a good day? Geeta doesn't even notice. {rule Split what is theirs, | copy what is shared.}
@lesson 🏦 | A stamp for each group. | Leaflets everywhere, accounts once. | One order, one home
r: Give each group of customers its own copy.
j: Copy the leaflets everywhere, but each account has one home.
p: And when the other bank is full, I drink my tea in peace. {hop thing}
- 360 pallets disappeared, and no program reported an error. The page shows you how.
`);
