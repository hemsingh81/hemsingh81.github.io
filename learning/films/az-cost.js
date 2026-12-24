LabFilm.kit("az-cost", `
# az-cost | 🚌 | The cheap flat, / and the bus every day
@title 🏠 🚌 🏢
- What a cheap flat! But the bus to work wants money, every single day. {hop 2}
@scene office | Seema, finance controller ; Manoj, cloud platform lead ; Kiran, operations lead
- Seema's email had one word, and three question marks. {sign ✉️ Azure ???}
Seema: 180 thousand pounds more than we planned. Who can explain this? {table 📄}
Manoj: It must be the extra zones. {look manoj}
Kiran: Or my debug logs. Maybe they're still on. {look kiran}
Seema: On Monday I close the books. What do I write? {look seema}
- Nobody answers. {dark}
@bars Too much, in thousand pounds | Logs = 24 = 24 | +Moving data = 135 = 135
- The logs cost 24 thousand. That's not it. {hot 1}
- Moving data: 135 thousand. {show 2} {hot 2}
@stall
p: My cousin found a very cheap flat. He forgot the bus. {table 🏠🚌}
@map a 🗄️ Data > b 📊 Reports
- The data lives in the south of the UK. Inside one region, moving it is mostly free. {ok a}
- The reports run in the west of Europe. Nobody chose that. It was the default. {hot b} {sign The default region}
- So every night, a full copy takes the bus. {a>b full copy} {a>b again}
@decide The reports are far from the data | 📊
- Now you. Every night costs a ticket. What do you do?
A Buy smaller servers = That saves a little, but the copy still travels. B is better: move the reports to the data.
B* Move the reports = Good choice! Now they work next to the data. No trip, no ticket.
C Set a budget = A budget only warns you, and the copy travels on. B is better: move the reports to the data.
@scene office | Seema, finance controller ; Manoj, cloud platform lead
- Seema comes in with a sheet of paper again. {table 📄}
Manoj: Oh no. How many question marks? {look manoj}
Seema: None. Every line has a team now. {sign ✅ Every line has a team} {hop seema}
- And the next bill starts with a drawing. {rule Every arrow can have a meter. | Ask before you build.}
@lesson 🚌 | Look at the arrows. | Keep data near its readers. | Count the bus, too
r: Don't only look at the boxes. Look at the arrows.
j: And keep the data near the people who read it.
p: A cheap flat? First, ask about the bus! {hop thing}
- On the page, you find the seven decisions behind this one bill.
`);
