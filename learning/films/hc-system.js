LabFilm.kit("hc-system", `
# hc-system | 🏝️ | Dad buys the honeymoon, / and packs his own bag
@title 🏝️ 🧳
- A father pays for the honeymoon. Then he packs his own bag, because he paid! {hop 2}
@scene office | Dr Sarah, medical information ; Rohan, junior developer
- A new app for a hospital. In the drawing stands one box: customer. {sign 📦 Customer}
Dr Sarah: Geeta had a scan of the knee. Tell the customer that the result is ready.
Rohan: Sent! {table 💻}
Dr Sarah: To whose mailbox? {look sarah}
Rohan: To Shyam. That's the husband! {sign 📬 It went to the husband}
- Nobody says a word. Good that it was only a test. {look rohan}
@stall
j: But Shyam has the insurance. So he's the customer!
p: Some guests pay for a friend's tea. Do they drink it too? {table 💰☕}
@place 👵 Geeta: patient | 👦 Raju: books | 🩺 Doctor: orders | 👴 Shyam: insured
- One scan, and four people. Geeta is the patient. The son, Raju, booked it. {hot 1} {hot 2}
- A doctor ordered it. And the insurance belongs to Shyam. {hot 3} {hot 4}
@bars 1,000 test messages: how many go wrong? | To the insured = 380 = 380 | +To who booked = 360 = 360
- The team sends 1,000 test messages. To the insured person? 380 miss the patient. {hot 1}
- To the person who booked? Still 360. {show 2} {hot 2}
@decide The result is ready. Who may know? | 📄
- Now you. For this patient, the app can't see who may know. What should it do?
A Tell the person who pays = Paying gives no right to read. B is better: a person asks first.
B* No message, a person calls = Good choice! A wrong message can't be called back.
C Tell the whole family = Then it isn't private any more. B is better: a person asks first.
@map a 📄 Result > b 🔎 Who may know > c 👵 Patient ; b > d 🤝 Helper ; b > +e ☎️ Front desk
- Now 932 messages go to the patient. And 46 go to a checked helper. {b>c 932} {b>d 46}
- 22 are unclear. There, the front desk calls. {show e} {b>e 22}
- So the app keeps two questions apart. {rule Who pays is one question. | Who may read is another.}
@scene home | Geeta, patient ; Shyam, husband
Geeta: Something new for me! I'll sign in. {sign 📱 Something new. Please sign in}
Shyam: And what do I get? {look shyam}
Geeta: The letters from the insurer, my dear! {table ✉️✉️✉️}
@lesson 🏝️ | One person can have many roles. | Paying gives no right to read. | Thanks, Dad! We'll send a card
r: One person can have many roles.
j: And paying gives no right to read.
p: Thank you for the honeymoon, Dad. We'll send you a postcard! {hop thing}
- On the page, the word customer disappears, and five better words take its place.
`);
