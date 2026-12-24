LabFilm.kit("azure-embeddings", `
# azure-embeddings | 🚁 | A helicopter / in the living room
@title 🚁 🛋️
- A helicopter in the living room? No. It's only a fan. {shake 1}
@scene office | Kavya, support lead ; Pankaj, support agent
- Monday, a quarter past eight. The director wants an answer by noon. {sign 📧 Top 5 complaints, please}
Kavya: It's all in here. In 40,000 old tickets. {num 40,000 | tickets that nobody has read}
Pankaj: Search for "rattle"!
Kavya: I did. But this one writes "buzzing". This one, "grinding". And here, a helicopter! {look kavya}
- One noise, and everybody has another word for it. {dark}
@map b 🐝 Buzzing > m 🧮 Model > n 📍 Numbers ; h 🚁 Helicopter > m
- An embedding model turns every text into a list of numbers. {b>m text} {m>n numbers}
- Think of it as a place on a big map. {hot n}
- The helicopter means nearly the same. So its place is nearby. {h>m text} {m>n nearby}
@stall
p: In my street, all the fruit shops stand together. I find them without a name! {table 🍎🍌🥭}
r: Yes. So we look where many tickets stand together.
@scene office | Kavya, support lead ; Arjun, builds the copilot
Arjun: Here's a big group. The computer can't say what it is. {sign ❓ Group 1}
Kavya: Show me ten of them. Oh! I know this one. {look kavya}
- It's the fan. {num 1,240 | tickets about one noise}
@place 1 | ✅ Refund: yes | +❌ Refund: no
- But be careful. These two stand close together, too. {show 2} {hot 1 2}
- Both are about a refund. {rule The map knows the topic, | not the answer.}
@decide A better model has arrived | 🆕
- Now you. The new model draws its own map. All your tickets are on the old one. What do you do?
A* Build a second index first = Good choice! All tickets get new places there. The old search works until you switch.
B Only new tickets use it = Then two maps are mixed, and no error tells you. A is better: a second index.
C Only the questions use it = Then they land in the wrong street. A is better: a second index.
@lesson 🚁 | Near on the map, near in meaning. | One model draws the whole map. | Fan or helicopter?
r: Texts with a similar meaning stand close together.
j: But only if the same model draws the whole map.
p: My fan sounds like a helicopter, too. It never flies! {hop thing}
- On the page, you throw away two thirds of the numbers. See what is lost.
`);
