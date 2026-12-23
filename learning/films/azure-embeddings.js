LabFilm.kit("azure-embeddings", `
# azure-embeddings | 🗺️ | Two city maps, / one lost uncle
@title 🗺️ 🧓
- Two people look for the same house, with two different maps. Will they meet? {shake 2}
@stall
r: Nandini had 40,000 old tickets. What do people complain about most? {sign 🎫 40,000 tickets}
r: She searched for the word rattle. But others wrote buzzing, or grinding. {sign rattle? buzzing? grinding?}
j: Then we make a list of all possible words!
p: In my street, the shops with fruit stand together. You don't need their names. {table 🍎🍌}
@map a 💬 Rattling > m 🧮 Model > n 📍 Numbers ; b 💬 Buzzing > m
- An embedding turns a text into a list of numbers. {a>m text} {m>n numbers}
- Think of a place on a big map. {hot n}
- Buzzing means nearly the same, so it gets a place nearby. {b>m text} {m>n nearby}
- Now the computer finds texts with the same meaning. {ok n} {sign Same meaning = near}
@place 1 | 🗺️ Old map | +🗺️ New map
- Every model draws its own map. {hot 1}
- A new model puts the same text in another place. {show 2} {bubble 2 Not here!}
- So a place on one map means nothing on the other. {no 2}
- That's why documents and questions need the same model. {rule One model, one map, | for both sides.}
@decide A better model has arrived | 🆕
- Now you. You want to use a new model. All your old texts still have the old numbers. What do you do?
A* Build a new index beside it = Good choice! All texts get new numbers there. The old search works until you change over.
B New questions, old texts = Then the question is on another map, and finds nonsense. A is better: a new index.
C Never change the model = It's safe, but you never get better. A is better: a new index beside the old one.
@compare 👍 It can | 🧾 Take care
- It groups tickets, and finds two that are nearly the same. {left Groups} {left Doubles}
- But doing it again for all texts takes time and money. {right Do all texts again}
- And test it with your own tickets. {right Test on your own texts}
@lesson 🗺️ | Near on the map, near in meaning. | One model for both sides. | We need the same map, uncle
r: Texts with a similar meaning get similar numbers.
j: But only when the same model makes them.
p: My uncle had the old map. He's still looking for me! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
