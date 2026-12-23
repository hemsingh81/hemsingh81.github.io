LabFilm.kit("az-interview-tier1", `
# az-interview-tier1 | 🔑 | The spare key / inside the house
@title 🔑 🏠
- You have a spare key. It's inside the locked house. Is that a spare? {hop 1}
@stall
r: A favourite interview question: how many copies of your data, and where? {sign How many? Where?}
j: Many copies, and the cheapest kind. More is safer!
p: I had two spare keys. Both were on the kitchen table, inside. {table 🔑🔑}
r: So first ask: what may break? Then choose the place. {sign What may break?}
@map a 💾 Your data > b 🏢 One building ; a > +c 🏙️ Three zones ; a > +d 🌍 Far region
- The cheap choice keeps all copies in one building. A broken disk is no problem. {a>b copies} {ok b}
- But if the whole building fails, all copies are away. {no b}
- Zones are separate buildings in the same area. One may fail. {show c} {a>c copies}
- For a whole area, you need a second region, far away. {show d} {a>d copies}
@place | 💽 Disk | 🏢 Building | 🌍 Region
- So say the failure first. A disk, a building, or a whole region? {hot 1 2 3}
- Each step survives more. {cool 1 2 3} {big 3}
- And each step costs more. {rule Name the failure first, | then place the copies.}
@decide Orders must survive one building failing | 🧾
- Now you. A small shop's orders must survive when one building fails. The far region is not needed. What do you choose?
A More copies, same building = They'd all be away together, like my keys. C is better: copies in separate zones.
B Copies in every region = That's very safe, but the shop pays for much more than it needs. C is better: separate zones.
C* Copies in separate zones = Good choice! One building may fail, and the others still have the orders.
@compare 👍 Far copy | 🧾 Its price
- A far copy survives a very big failure. {left Survives a region}
- But it arrives a little late. The newest data may be missing. {right A little late}
- Say this in the interview. It shows that you know why. {left You know why} {hot right}
@lesson 🔑 | First name the failure. | Then choose the place. | Not in one house
r: First name the failure you must survive.
j: Then choose where the copies are, not only how many.
p: My spare key lives at my sister's house now! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
