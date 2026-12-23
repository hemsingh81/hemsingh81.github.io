LabFilm.kit("services-data", `
# services-data | 👗 | My sister sorted / our wardrobe
@title 👗 🤯
- Two sisters share one wardrobe. One of them sorts it by colour. The other one finds nothing. {shake 1}
@stall
r: At a food app, one team gave a column a nicer name. All its tests were fine. {sign ✏️ One nicer name}
r: One minute later, orders with a coupon failed. For 25 minutes. {sign ❌ 25 minutes without coupons}
j: But why? That was another service!
p: Two sisters, one wardrobe. Do I have to say more? {table 👗👭}
@map a 🏷️ Coupons > c 🗄️ Database ; b 🛒 Orders > c
- Both services read the same tables. Nobody had written that down. {b>c read}
- So the coupon team changed its table, and the orders broke. {a>c new name} {hot c} {no b}
- That's the trap. Two services, but really still one. {sign Two services, one knot}
@map a 🛒 Orders > b 🏷️ Coupons > c 🗄️ Own data
- Now give each service its own data. Only its owner may touch it. {hot c} {b>c read}
- The others ask at the door. That door is called an API. {a>b is it valid?} {ok b}
- Or they listen to messages, and keep a small copy. {b>a coupon changed} {sign A copy can be a little late}
@decide Another team needs your table, only once | 🗄️
- Now you. A team wants to read your table directly. Just this one time. What do you say?
A Yes, it's only reading = Then you can't change the table without breaking them. C is better: let them ask.
B Yes, but tell nobody = Then nobody knows why it breaks one day. C is better: let them ask.
C* No, please ask my service = Good choice! You can change your table, and the door stays the same.
@compare 👗 Own wardrobe | 🧾 It costs
- Each team can change its data without fear. {left Change without fear} {left One clear owner}
- But copies come late. So never charge money from a copy. {right Copies come late} {right Money needs fresh data}
- Remember this. {rule Each service owns its data. | The others ask.}
@lesson 👗 | One owner for each piece of data. | The others ask at the door. | Buy a second wardrobe
r: Each piece of data has one owner.
j: The others ask, and nobody opens my drawers.
p: And the sisters are friends again. Until one wants to borrow the red dress! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
