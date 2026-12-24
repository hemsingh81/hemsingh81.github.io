LabFilm.kit("services-data", `
# services-data | 👗 | My sister sorted / our wardrobe
@title 👗 ✨
- One small, tidy change. Anybody would make it. {hop 1}
@scene office | Anita, Head of Engineering ; Amit, Ordering team
- A calm Thursday afternoon. The coupon team has cleaned up its table.
Anita: DiscountPercent. Now I can read it! {sign ✏️ DiscountPercent}
- All their tests are green. {sign 🟢🟢🟢 All green}
- Amit sits two desks away. Nobody asks him. Why should they? {look amit}
@scene home | Raju, customer
- One minute later, somewhere in the city.
Raju: SPICE30, not valid? But the offer is today! {sign ❌ SPICE30 not valid}
Raju: Is this sale fake? {look raju}
- Every order with a coupon fails. For almost half an hour. {num 25 | minutes without coupons}
@map a 🏷️ Promotions > c 🗄️ Database ; b 🛒 Ordering > c
- Then Amit finds it. Ordering reads the coupon table directly. {b>c DiscountPct?} {hot b}
- But that name is gone. And nobody knew that Ordering was a reader. {no b} {sign Two services, one table}
@stall
p: My sister sorted our wardrobe by colour. Very pretty. I never found my shirt. {table 👗👔}
j: So nobody may tidy up any more?
@decide Ordering still needs the coupons | 🏷️
- Now you. Ordering must check coupons, and Promotions wants to tidy up. What do you do?
A Never rename anything = Then a team can't improve its own work. B is better: one owner, and the others ask.
B* One owner, the others ask = Good choice! Behind its own door, the team can tidy up as it likes.
C Read it, but tell them = Then every small change needs a meeting. B is better: one owner, and the others ask.
@map a 🛒 Ordering > b 🚪 API > c 🏷️ Coupons
- Now Ordering asks at the door. That door is called an API. {a>b valid?} {ok b}
- But if nobody opens, checkout gets no answer. That's the price. {no b} {sign 🧾 Now you need each other}
@scene office | Anita, Head of Engineering ; Amit, Ordering team
Anita: Amit? The coupon team wants to rename something. {sign ✏️ One more new name}
- Amit stops typing. {look amit}
Amit: In their own tables?
Anita: Only in theirs.
Amit: Then why do you ask me? {rule Each service owns its data. | The others ask.}
@lesson 👗 | One owner for each table. | The others ask at the door. | Buy a second wardrobe
r: One owner for each table. The others ask.
p: My sister has her own wardrobe now. Mine is a mess, but it's my mess! {hop thing}
- And if nobody opens the door? On the page, you compare three answers.
`);
