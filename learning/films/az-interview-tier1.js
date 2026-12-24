LabFilm.kit("az-interview-tier1", `
# az-interview-tier1 | 🔑 | The spare key / inside the house
@title 🔑 🔑 🔑 🏠
- Rohan has three keys to his flat. So nothing can go wrong. {hop 1 2 3}
@scene home | Rohan, candidate ; Neha, colleague
Neha: Your interview is at ten. Do you have everything?
Rohan: Everything. And two spare keys at home! {table 🔑🔑🔑}
Neha: Where do you keep them?
Rohan: Here, in the bowl. All three together. {table 🥣🔑🔑🔑}
- They go out. Behind them, the door falls shut. {dark}
- The keys are very safe now. Inside. {sign 🔑🔑🔑 Very safe}
@scene desk | Manoj, cloud platform lead ; Rohan, candidate
Manoj: Our delivery papers have three copies. So they're safe? {table 📄📄📄}
Rohan: Three? Then of course they're... {look rohan}
- He thinks of a bowl in his kitchen. {sign 🔑🔑🔑 ?}
Rohan: Where are the three?
@map a 📄 Papers > b 🏢 One building ; a > +c 🏙️ Three zones ; a > +d 🌍 Far region
- They're all in one building. A broken disk is no problem. {a>b copies} {ok b}
- But if the building goes down, all three are away. {no b}
- Zones are separate buildings in one region. {show c} {a>c copies}
- And a far region survives even more. {show d} {a>d copies}
@decide One building may fail | 🏢
- Now you. The papers must survive one lost building. And they must stay in this region. What do you choose?
A More copies, same building = Then five keys lie in the bowl. C is better: copies in three zones.
B Copies in a far region = That survives a lot, but the papers must stay here. C is better: copies in three zones.
C* Copies in three zones = Good choice! One building may fail, and the papers are still in the region.
@scene home | Rohan, candidate ; Neha, colleague
Neha: So, did you get the job?
Rohan: I don't know yet. But I got into my flat! {hop rohan}
Rohan: Here. One key lives at your place now. {table 🔑}
- Now it's a spare. {rule First say what may fail. | Then choose the place.}
@lesson 🔑 | Say what may fail. | Ask where the copies are. | Three in one bowl are one
r: First say what may fail: a disk, a building, a region.
j: And then I ask where the copies are, not only how many.
p: Three keys in one bowl? That's one key! {hop thing}
- On the page, 18 safe things wait for your question: where does it stop?
`);
